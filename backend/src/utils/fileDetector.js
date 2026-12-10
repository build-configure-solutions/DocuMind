import fs from 'fs';
import path from 'path';
import pdfParse from 'pdf-parse';
import { FILE_TYPES } from './constants.js';
import { isSpreadsheetFile, extractSpreadsheetText } from './spreadsheet.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('fileDetector');

// Warm-up: pdf-parse fa la require del bundle webpack di pdf.js LAZY alla prima
// chiamata. Quella prima require, se avviene in profondità nel grafo dell'app
// (job pipeline dentro AsyncLocalStorage, runtime Jest vm-modules), può fallire
// in modo spurio con "UnknownErrorException" a livello di module-definition,
// facendo classificare un PDF digitale come scansione (→ percorso OCR errato).
// Un parse "a vuoto" a load-time forza la require UNA VOLTA, in contesto pulito:
// il buffer è volutamente invalido (l'errore di parse è atteso e ignorato),
// conta solo che il bundle risulti caricato e cachato da Node.
pdfParse(Buffer.from('%PDF-warmup')).catch(() => {});

/**
 * Detect if a file is an image, digital PDF, or scanned PDF
 */
export async function detectFileType(filePath, mimeType) {
  const result = {
    mimeType,
    isImage: FILE_TYPES.IMAGE.includes(mimeType),
    isPdf: FILE_TYPES.PDF.includes(mimeType),
    isDocument: FILE_TYPES.DOCUMENT.includes(mimeType),
    isSpreadsheet: isSpreadsheetFile(filePath, mimeType),
    isDigital: true,
    hasText: false,
    pageCount: 1,
    textLength: 0,
  };

  if (result.isImage) {
    result.isDigital = false;
    return result;
  }

  // #6: foglio di calcolo → testo letto direttamente dalle celle, nessun OCR.
  // Lo trattiamo come "digitale con testo" così il routing va sul percorso LLM
  // (che usa il testo già estratto, senza invocare OCR né LLM).
  if (result.isSpreadsheet) {
    try {
      const { text, sheetCount } = await extractSpreadsheetText(filePath);
      result.extractedText = text;
      result.textLength = text.length;
      result.hasText = text.length > 0;
      result.isDigital = true;
      result.pageCount = sheetCount || 1;
    } catch (err) {
      log.error({ err: err.message, filePath }, 'Estrazione foglio di calcolo fallita');
      // Rilancia: la pipeline segnerà il documento FAILED con messaggio chiaro.
      throw err;
    }
    return result;
  }

  if (result.isPdf) {
    try {
      const dataBuffer = fs.readFileSync(filePath);
      const pdfData = await pdfParse(dataBuffer);
      result.pageCount = pdfData.numpages || 1;
      // U+0000 (presente in alcuni PDF) non è testo utile e Postgres lo rifiuta.
      const pdfText = (pdfData.text || '').replace(/\u0000/g, '');
      const rawText = pdfText.trim();
      result.textLength = rawText.length;

      // Un PDF scansionato può contenere decine di caratteri embedded (metadati,
      // nomi font, producer string, etichette pagina, layer OCR invisibili).
      // Soglia minima 150 caratteri per pagina per considerare il testo reale.
      const minCharsPerPage = 150;
      const minTotalChars   = minCharsPerPage * result.pageCount;

      // Contiamo solo parole "significative" (≥ 3 caratteri alfanumerici):
      // questo filtra noise come "a", "1", simboli isolati tipici di metadati.
      const significantWords = rawText
        .split(/\s+/)
        .filter(w => /[a-zA-ZÀ-ɏ]{3,}/.test(w)); // lettere latine, accenti compresi
      const minWordsPerPage = 20;
      const minTotalWords   = minWordsPerPage * result.pageCount;

      result.hasText = result.textLength >= minTotalChars && significantWords.length >= minTotalWords;
      result.isDigital = result.hasText;

      log.debug({
        filePath,
        textLength: result.textLength,
        significantWords: significantWords.length,
        pageCount: result.pageCount,
        minTotalChars,
        minTotalWords,
        isDigital: result.isDigital,
      }, 'PDF digital detection');

      if (result.hasText) {
        result.extractedText = pdfText;
      }
    } catch (err) {
      log.error({ err: err.message, stack: err.stack }, 'Error parsing PDF');
      result.isDigital = false;
    }
  }

  return result;
}

/**
 * Get file extension from path
 */
export function getExtension(filePath) {
  return path.extname(filePath).toLowerCase();
}

/**
 * Get file size in human readable format
 */
export function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
