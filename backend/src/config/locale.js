/**
 * Profilo di lingua/paese dei documenti trattati.
 *
 * La lingua viene dal pack di skill incluso nell'immagine (`PACK_LOCALE`, campo `locale` del
 * pack: it-IT, ro-RO, es-ES) e si può forzare con DOCUMENT_LOCALE. Dal profilo dipendono:
 *   - le lingue OCR di Tesseract (OCR_LANGUAGES le sovrascrive, es. "ita+ron+spa+eng"
 *     per un ente che riceve documenti in più lingue);
 *   - il contesto della validazione AI (formati di data, identificativi fiscali, valuta).
 *
 * L'interfaccia e le risposte dei modelli restano in italiano: cambia il tipo di documento
 * atteso, non la lingua dell'operatore.
 */
import { PACK_LOCALE } from '../services/skills/pack/categories.generated.js';

const PROFILES = {
  'it-IT': {
    locale: 'it-IT',
    paDescription: 'della Pubblica Amministrazione italiana',
    country: 'Italia',
    documentLanguage: 'italiano',
    ocrLanguages: 'ita+eng',
    currency: 'EUR',
    validationContext: 'Considera il contesto italiano (formati data DD/MM/YYYY, P.IVA, codice fiscale, valuta EUR, ecc.)',
    validationRules: [
      '- Partita IVA italiana: 11 cifre numeriche, checksum algoritmo Luhn PA',
      '- Codice Fiscale persona fisica: 16 caratteri alfanumerici (formula ministeriale)',
      '- Codice Fiscale ente: 11 cifre numeriche (identico a P.IVA)',
      '- CIG: 10 caratteri alfanumerici (Codice Identificativo Gara — ANAC)',
      '- CUP: 15 caratteri alfanumerici (Codice Unico di Progetto — MEF)',
      '- IBAN italiano: IT + 2 cifre controllo + 23 caratteri (totale 27)',
      '- Date PA: formato gg/mm/aaaa nei documenti cartacei, YYYY-MM-DD nei sistemi digitali',
      '- IVA standard servizi: 22%; aliquote ridotte: 10%, 5%, 4%; esenzione: 0%',
      '- DURC valido: 120 giorni dalla data di emissione',
      '- Fattura: totale deve essere ≈ imponibile + importoIva (tolleranza € 0,01)',
    ].join('\n'),
    formatChecks: 'date, importi, CF, P.IVA, CIG, CUP, IBAN',
  },
  'ro-RO': {
    locale: 'ro-RO',
    paDescription: 'della pubblica amministrazione romena',
    country: 'Romania',
    documentLanguage: 'rumeno',
    ocrLanguages: 'ron+eng',
    currency: 'RON',
    validationContext: 'Considera il contesto rumeno: documenti in lingua rumena (diacritici ă, â, î, ș, ț), date nel formato ZZ.LL.AAAA, '
      + 'importi in lei (RON; separatore decimale virgola, migliaia punto), identificativi fiscali CUI/CIF e codice IVA "RO", CNP per le persone fisiche, '
      + 'numero di registro ONRC (J..), IBAN RO. I messaggi di validazione vanno scritti in italiano.',
    validationRules: [
      '- CUI/CIF (codice unico di registrazione): da 2 a 10 cifre, con cifra di controllo; con prefisso "RO" se l\'operatore è registrato ai fini IVA',
      '- CNP (codice numerico personale): 13 cifre, l\'ultima è la cifra di controllo',
      '- Numero di registro del commercio (ONRC): formato J<județ>/<numero>/<anno> (es. J40/1234/2015) o EUID ROONRC.J…',
      '- IBAN rumeno: RO + 2 cifre di controllo + 4 lettere banca + 16 caratteri (totale 24)',
      '- Date: formato zz.ll.aaaa nei documenti, YYYY-MM-DD nei dati estratti',
      '- Valuta: lei (RON/lei); importi in EUR solo se indicati esplicitamente',
      '- TVA standard: 21% (dal 1° agosto 2025, prima 19%); aliquote ridotte 11% (prima 9% e 5%); esenzione 0%',
      '- Fattura (factură): totale ≈ baza impozabilă + TVA (tolleranza 0,01); le fatture B2G passano dal sistema RO e-Factura (ANAF)',
      '- Codice CPV negli acquisti pubblici (SEAP/SICAP): 8 cifre + cifra di controllo (es. 45000000-7)',
    ].join('\n'),
    formatChecks: 'date, importi, CUI/CIF, CNP, numero ONRC, codice CPV, IBAN',
  },
  'es-ES': {
    locale: 'es-ES',
    paDescription: 'della pubblica amministrazione spagnola',
    country: 'Spagna',
    documentLanguage: 'spagnolo',
    ocrLanguages: 'spa+eng',
    currency: 'EUR',
    validationContext: 'Considera il contesto spagnolo: documenti in lingua spagnola (ñ, accenti), date nel formato DD/MM/AAAA, '
      + 'importi in EUR (separatore decimale virgola, migliaia punto), NIF/CIF delle società, DNI/NIE delle persone fisiche, '
      + 'codice IVA "ES", codici DIR3 della PA, IBAN ES. I messaggi di validazione vanno scritti in italiano.',
    validationRules: [
      '- NIF persona giuridica (ex CIF): lettera iniziale (A, B, …, P, Q, S…) + 7 cifre + carattere di controllo (cifra o lettera)',
      '- DNI: 8 cifre + lettera di controllo; NIE: X/Y/Z + 7 cifre + lettera di controllo',
      '- NIF-IVA intracomunitario: prefisso "ES" + NIF',
      '- IBAN spagnolo: ES + 2 cifre di controllo + 20 cifre (totale 24)',
      '- Date: formato dd/mm/aaaa nei documenti, YYYY-MM-DD nei dati estratti',
      '- IVA standard: 21%; aliquote ridotte: 10%, 4%; esenzione 0%. Nelle Canarie si applica l\'IGIC, a Ceuta e Melilla l\'IPSI',
      '- Fattura (factura): totale ≈ base imponible + cuota IVA − ritenuta IRPF (se presente; tolleranza 0,01)',
      '- Fatture elettroniche verso la PA: formato Facturae tramite FACe, con codici DIR3 (oficina contable, órgano gestor, unidad tramitadora)',
      '- Codice CPV negli appalti pubblici: 8 cifre + cifra di controllo (es. 45000000-7)',
    ].join('\n'),
    formatChecks: 'date, importi, NIF/CIF, DNI/NIE, codici DIR3, codice CPV, IBAN',
  },
};

export const SUPPORTED_LOCALES = Object.keys(PROFILES);

/** Profilo della lingua dei documenti (DOCUMENT_LOCALE → pack → it-IT). */
export function getLocaleProfile(env = process.env) {
  const wanted = (env.DOCUMENT_LOCALE || '').trim() || PACK_LOCALE || 'it-IT';
  if (PROFILES[wanted]) return PROFILES[wanted];
  // "ro" o "ro_RO" → ro-RO
  const lang = wanted.toLowerCase().split(/[-_]/)[0];
  const byLang = SUPPORTED_LOCALES.find((l) => l.startsWith(`${lang}-`));
  return PROFILES[byLang] || PROFILES['it-IT'];
}

/**
 * I template starter (tenant donor `template_library`) sono scritti per la PA italiana
 * (P.IVA, CIG/CUP, DURC): la copia nel nuovo ente è proposta di default solo se i documenti
 * sono in italiano.
 */
export function starterTemplatesRecommended(env = process.env) {
  return getLocaleProfile(env).locale === 'it-IT';
}

/**
 * Lingue Tesseract ("ita+eng"). OCR_LANGUAGES ha la precedenza; accetta "+" o "," come
 * separatore e scarta i codici non validi.
 */
export function getOcrLanguages(env = process.env) {
  const raw = (env.OCR_LANGUAGES || '').trim();
  if (raw) {
    const langs = raw.split(/[+,\s]+/).map((s) => s.trim()).filter((s) => /^[a-z_]{3,10}$/i.test(s));
    if (langs.length) return langs.join('+');
  }
  return getLocaleProfile(env).ocrLanguages;
}
