/**
 * Etichette leggibili per i codici interni (tipologie/categorie documentali).
 * Es. "certificazione_iso" → "Certificazione ISO", "durc" → "DURC", "f24_quietanza" → "F24 quietanza".
 * Il valore originale resta la chiave usata per filtri e API: questa è solo presentazione.
 */
const ACRONYMS = new Set([
  'durc', 'dgue', 'soa', 'iso', 'dpia', 'gdpr', 'cig', 'cup', 'iva', 'f24', 'dpa', 'psc', 'duvri',
  'nis2', 'pec', 'spid', 'cie', 'isee', 'imu', 'tari', 'pa', 'ue', 'ict', 'it', 'acn', 'sla', 'ape',
]);

export function formatCategory(code) {
  if (!code || typeof code !== 'string') return code || '';
  const words = code.replace(/[_-]+/g, ' ').trim().split(/\s+/);
  return words
    .map((w, i) => {
      const lw = w.toLowerCase();
      if (ACRONYMS.has(lw)) return lw.toUpperCase();
      return i === 0 ? lw.charAt(0).toUpperCase() + lw.slice(1) : lw;
    })
    .join(' ');
}
