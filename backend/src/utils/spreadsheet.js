import path from 'path';
import { SPREADSHEET_EXTENSIONS, FILE_TYPES } from './constants.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('spreadsheet');

// Limiti prudenziali: evitano blob enormi che degraderebbero l'LLM a valle.
const MAX_ROWS_PER_SHEET = 2000;
const MAX_TEXT_CHARS = 200_000;

/** True se il file è un foglio di calcolo (per mimetype o estensione). */
export function isSpreadsheetFile(filePath, mimeType) {
  const ext = path.extname(filePath || '').toLowerCase();
  if (SPREADSHEET_EXTENSIONS.includes(ext)) return true;
  return FILE_TYPES.SPREADSHEET.includes(mimeType);
}

/** Rende una cella exceljs in stringa piatta (gestisce formule, date, rich text, hyperlink). */
function cellToString(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('text' in value) return String(value.text); // rich text / hyperlink
    if ('result' in value) return String(value.result ?? ''); // formula → risultato
    if ('formula' in value) return String(value.formula);
    if (Array.isArray(value.richText)) return value.richText.map(r => r.text).join('');
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * #6: estrae il testo dalle celle di un foglio di calcolo, SENZA OCR.
 * Ritorna { text, sheetCount, rowCount }. Il .xls binario legacy non è supportato
 * da exceljs → errore chiaro (chiedere conversione in .xlsx).
 */
export async function extractSpreadsheetText(filePath) {
  const ext = path.extname(filePath || '').toLowerCase();
  if (ext === '.xls') {
    const err = new Error('Formato .xls legacy non supportato: salvare il file come .xlsx e ricaricarlo.');
    err.code = 'XLS_LEGACY_UNSUPPORTED';
    throw err;
  }

  // Import lazy: exceljs è pesante, si carica solo quando serve davvero.
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.readFile(filePath);
  } catch (err) {
    log.warn({ err: err.message, filePath }, 'Lettura foglio di calcolo fallita');
    const e = new Error('Impossibile leggere il foglio di calcolo (file non valido o corrotto).');
    e.code = 'SPREADSHEET_READ_FAILED';
    throw e;
  }

  const parts = [];
  let sheetCount = 0;
  let rowCount = 0;

  workbook.eachSheet((sheet) => {
    sheetCount++;
    parts.push(`## Foglio: ${sheet.name}`);
    let sheetRows = 0;
    sheet.eachRow({ includeEmpty: false }, (row) => {
      if (sheetRows >= MAX_ROWS_PER_SHEET) return;
      // row.values è 1-indexed (indice 0 nullo): salto la prima cella fittizia.
      const cells = Array.isArray(row.values) ? row.values.slice(1) : [];
      const line = cells.map(cellToString).map(s => s.replace(/\t/g, ' ').trim()).join('\t');
      if (line.trim()) { parts.push(line); sheetRows++; rowCount++; }
    });
    if (sheetRows >= MAX_ROWS_PER_SHEET) parts.push(`… (foglio troncato a ${MAX_ROWS_PER_SHEET} righe)`);
    parts.push('');
  });

  let text = parts.join('\n').trim();
  if (text.length > MAX_TEXT_CHARS) text = text.slice(0, MAX_TEXT_CHARS) + '\n… (contenuto troncato)';

  return { text, sheetCount, rowCount };
}
