/**
 * Genera la fixture PDF deterministica per il golden-master della pipeline:
 *   node tests/helpers/makeGoldenPdf.mjs
 * → scrive tests/fixtures/golden-fattura.pdf (committata nel repo).
 *
 * Usa pdfkit (devDependency) per produrre un PDF digitale a norma: il testo
 * supera le soglie di fileDetector per "PDF digitale" (≥150 caratteri e ≥20
 * parole significative per pagina) così la pipeline instrada su LLM senza OCR.
 *
 * NB: il file generato è committato; questo script serve solo a rigenerarlo se
 * cambia il contenuto (l'output pdfkit non è byte-identico tra run — data di
 * creazione, ecc. — ma il TESTO estratto da pdf-parse resta deterministico).
 * Se lo rigeneri, rigenera anche il golden (UPDATE_GOLDEN=1).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'fixtures', 'golden-fattura.pdf');

export const GOLDEN_PDF_LINES = [
  'FATTURA ELETTRONICA N. 2026/0042',
  'Data emissione: 15/05/2026',
  'Fornitore: ACME Forniture S.r.l.',
  'Partita IVA: 01234567890',
  'Indirizzo: Via Roma 10, 73100 Lecce (LE)',
  'Cliente: Comune di Lecce',
  'Codice Univoco Ufficio: UF9XK3',
  'Oggetto: Fornitura materiale di cancelleria per uffici comunali',
  'Voci di spesa:',
  '1. Carta A4 risma 500 fogli - quantita 100 - prezzo unitario 4,50 EUR - totale 450,00 EUR',
  '2. Toner stampante laser nero - quantita 20 - prezzo unitario 62,00 EUR - totale 1.240,00 EUR',
  'Imponibile: 1.690,00 EUR',
  'IVA 22 percento: 371,80 EUR',
  'Totale documento: 2.061,80 EUR',
  'Modalita di pagamento: bonifico bancario 30 giorni data fattura',
  'IBAN: IT60X0542811101000000123456',
];

const doc = new PDFDocument({ size: 'A4', margin: 50, compress: false });
const stream = fs.createWriteStream(OUT);
doc.pipe(stream);
doc.font('Helvetica').fontSize(11);
for (const line of GOLDEN_PDF_LINES) {
  doc.text(line);
}
doc.end();

stream.on('finish', () => {
  const size = fs.statSync(OUT).size;
  console.log(`Fixture scritta: ${OUT} (${size} byte, ${GOLDEN_PDF_LINES.length} righe)`);
});
