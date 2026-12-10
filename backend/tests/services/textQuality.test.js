import { describe, test, expect } from '@jest/globals';
import { digitalTextQualityScore, DIGITAL_TEXT_OCR_THRESHOLD } from '../../src/utils/textQuality.js';

/**
 * Qualità del testo estratto da PDF digitale (0..1). Funzione pura, nessuna dipendenza.
 */
describe('digitalTextQualityScore', () => {
  test('input vuoto/non valido → 0', () => {
    expect(digitalTextQualityScore('', 1)).toBe(0);
    expect(digitalTextQualityScore(null, 1)).toBe(0);
    expect(digitalTextQualityScore(undefined, 3)).toBe(0);
  });

  test('testo denso e pulito → punteggio alto (≥ 0.7)', () => {
    const line = 'fattura numero importo data fornitore partita iva imponibile totale documento ';
    const text = line.repeat(25); // ~2000 char, tutte parole significative
    const score = digitalTextQualityScore(text, 1);
    expect(score).toBeGreaterThanOrEqual(0.7);
    expect(score).toBeLessThanOrEqual(1);
  });

  test('testo cortissimo (layer debole) → punteggio basso', () => {
    const score = digitalTextQualityScore('12 ab', 1);
    expect(score).toBeLessThan(DIGITAL_TEXT_OCR_THRESHOLD);
  });

  test('testo pieno di caratteri spazzatura (glitch OCR) → penalizzato sotto soglia', () => {
    const garbage = '¶˜‹›ﬁ�™˚∆˙©√∫≈ç'.repeat(80); // ~1280 char quasi tutti "strani"
    const score = digitalTextQualityScore(garbage, 1);
    expect(score).toBeLessThan(DIGITAL_TEXT_OCR_THRESHOLD);
  });

  test('la densità scala col numero di pagine (stesso testo su più pagine → meno denso)', () => {
    const text = 'fattura numero importo data fornitore '.repeat(20);
    const onePage = digitalTextQualityScore(text, 1);
    const tenPages = digitalTextQualityScore(text, 10);
    expect(tenPages).toBeLessThan(onePage);
  });

  test('soglia OCR esportata coerente', () => {
    expect(DIGITAL_TEXT_OCR_THRESHOLD).toBe(0.5);
  });
});
