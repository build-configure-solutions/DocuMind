/**
 * Qualità del testo estratto da un PDF digitale (pdf-parse) — punteggio 0..1.
 *
 * Serve a decidere meglio la rotta OCR vs PDFParse PRIMA della pipeline: un PDF
 * "digitale" può avere un layer di testo parziale/sporco (es. scansione con OCR
 * incorporato di bassa qualità) che supera la soglia binaria di rilevamento ma
 * produce testo scadente → in quel caso conviene l'OCR (Azure DI) invece di
 * fidarsi del testo di pdf-parse.
 *
 * Combina tre segnali, tutti locali (nessun costo LLM/OCR):
 *  - densità: caratteri per pagina (poco testo per pagina = layer debole)
 *  - pulizia: rapporto di caratteri "spazzatura" (glitch tipici di OCR scadente)
 *  - significatività: quota di parole reali (≥3 lettere) sul totale
 */

const GOOD_CHARS_PER_PAGE = 1500;  // densità a cui si satura il punteggio
const GARBAGE_RATIO_MAX = 0.15;    // oltre questo rapporto di char strani → pulizia 0
const GOOD_SIGNIFICANT_RATIO = 0.5;

/**
 * @param {string} text - testo estratto
 * @param {number} [pageCount=1]
 * @returns {number} punteggio 0..1 (2 decimali)
 */
export function digitalTextQualityScore(text, pageCount = 1) {
  if (!text || typeof text !== 'string') return 0;
  const len = text.length;
  if (len === 0) return 0;
  const pages = Math.max(1, Number(pageCount) || 1);

  // 1) densità caratteri/pagina
  const densityScore = Math.min(1, (len / pages) / GOOD_CHARS_PER_PAGE);

  // 2) pulizia: caratteri fuori da alfanumerici/accenti/spazi/punteggiatura comune
  const special = (text.match(/[^a-zA-Z0-9À-ɏ\s.,;:'"()\-€%/&@°#]/g) || []).length;
  const garbageRatio = special / len;
  const cleanScore = Math.max(0, 1 - garbageRatio / GARBAGE_RATIO_MAX);

  // 3) significatività: parole con ≥3 lettere latine sul totale
  const words = text.split(/\s+/).filter(Boolean);
  const significant = words.filter((w) => /[a-zA-ZÀ-ɏ]{3,}/.test(w)).length;
  const significantRatio = words.length > 0 ? significant / words.length : 0;
  const significanceScore = Math.min(1, significantRatio / GOOD_SIGNIFICANT_RATIO);

  const score = 0.45 * densityScore + 0.35 * cleanScore + 0.20 * significanceScore;
  return Math.round(Math.min(1, Math.max(0, score)) * 100) / 100;
}

/** Soglia sotto la quale il testo digitale è considerato inaffidabile → meglio OCR. */
export const DIGITAL_TEXT_OCR_THRESHOLD = 0.5;
