/**
 * fieldEncryption.js — cifratura applicativa dei campi sensibili in DB (NIS2, slice 2).
 *
 * Estensione Prisma v6 ($extends) che cifra in scrittura e decifra in lettura, in modo
 * trasparente per i ~28 call-site che passano dal client. Riusa l'envelope di fileCrypto
 * (AES-256-GCM, KEK da STORAGE_ENCRYPTION_KEY) ed è gated dallo stesso flag
 * STORAGE_ENCRYPTION_ENABLED (default OFF).
 *
 * Campi cifrati (modello Document) — tutti ad accesso SOLO via client Prisma:
 *   rawText (string), validationResults / qualityDetails / forensicReport (json).
 *
 * ⚠️ extractedFields NON è cifrato: è letto anche via SQL grezzo (analytics,
 *    jsonb_extract_path_text). Cifrarlo romperebbe l'aggregazione-per-campo della dashboard.
 *
 * Formato a riposo: stringa "DMENC1:" + base64(container envelope). Auto-descrittivo:
 * i valori plaintext preesistenti (object/stringa) restano leggibili (decField passthrough).
 */
import { isEncryptionEnabled, encryptBuffer, decryptBuffer } from '../services/storage/fileCrypto.js';
import { stripNulArgs } from '../utils/stripNul.js';

const MARKER = 'DMENC1:';
const WRITE_OPS = new Set(['create', 'createMany', 'update', 'updateMany', 'upsert']);

/** model → { field: 'string' | 'json' } */
export const FIELD_SPECS = {
  Document: {
    rawText: 'string',
    validationResults: 'json',
    qualityDetails: 'json',
    forensicReport: 'json',
  },
};

/** Indice piatto field→kind per il decrypt ricorsivo (i nomi sono Document-specifici). */
const DOC_FIELDS = FIELD_SPECS.Document;

export function isFieldEncrypted(v) {
  return typeof v === 'string' && v.startsWith(MARKER);
}

/** Cifra un valore di campo → stringa marcata. */
export function encField(value, kind) {
  const str = kind === 'json' ? JSON.stringify(value) : String(value);
  return MARKER + encryptBuffer(Buffer.from(str, 'utf8')).toString('base64');
}

/** Decifra una stringa marcata → valore originale; passthrough se non marcata. */
export function decField(value, kind) {
  if (!isFieldEncrypted(value)) return value;
  const buf = Buffer.from(value.slice(MARKER.length), 'base64');
  const str = decryptBuffer(buf).toString('utf8');
  return kind === 'json' ? JSON.parse(str) : str;
}

/** Cifra in-place i campi sensibili di un oggetto `data` del modello Document. */
function encryptDocumentData(data) {
  if (!data || typeof data !== 'object') return data;
  const out = { ...data };
  for (const [field, kind] of Object.entries(FIELD_SPECS.Document)) {
    if (!(field in out)) continue;
    const v = out[field];
    if (v === null || v === undefined || isFieldEncrypted(v)) continue;
    // Prisma update con wrapper { set } per le stringhe.
    if (kind === 'string' && typeof v === 'object' && v !== null && 'set' in v) {
      if (typeof v.set === 'string' && !isFieldEncrypted(v.set)) out[field] = { set: encField(v.set, kind) };
      continue;
    }
    out[field] = encField(v, kind);
  }
  return out;
}

/** Restituisce nuovi `args` con i dati di scrittura cifrati (Document). */
export function encryptArgs(operation, args) {
  if (!args) return args;
  if (operation === 'createMany') {
    const data = Array.isArray(args.data) ? args.data.map(encryptDocumentData) : encryptDocumentData(args.data);
    return { ...args, data };
  }
  if (operation === 'upsert') {
    return { ...args, create: encryptDocumentData(args.create), update: encryptDocumentData(args.update) };
  }
  // create | update | updateMany
  return { ...args, data: encryptDocumentData(args.data) };
}

/**
 * Decifra ricorsivamente (bounded) i campi Document ovunque compaiano nel risultato —
 * anche dentro relazioni incluse (es. complianceResult.include.document). decField è un
 * no-op sui valori non cifrati, quindi è sicuro applicarlo in modo ampio.
 */
export function decryptDeep(value, depth = 0) {
  if (value == null || typeof value !== 'object' || depth > 6) return value;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) value[i] = decryptDeep(value[i], depth + 1);
    return value;
  }
  for (const key of Object.keys(value)) {
    const kind = DOC_FIELDS[key];
    const v = value[key];
    if (kind && isFieldEncrypted(v)) {
      value[key] = decField(v, kind);
    } else if (v && typeof v === 'object') {
      value[key] = decryptDeep(v, depth + 1);
    }
  }
  return value;
}

/**
 * Wrappa un TenantClient con la cifratura dei campi. $extends restituisce un NUOVO client.
 * Scrittura cifrata solo se il flag è attivo; lettura sempre decifrata (passthrough sui
 * valori in chiaro → file legacy e flag disattivato gestiti senza rompersi).
 */
export function withFieldEncryption(prismaClient) {
  return prismaClient.$extends({
    name: 'fieldEncryption',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          // Postgres rifiuta U+0000 in text/jsonb: lo togliamo da ogni scrittura (prima della
          // cifratura, così anche il testo cifrato non lo contiene). Vedi utils/stripNul.js.
          if (WRITE_OPS.has(operation)) args = stripNulArgs(operation, args);
          if (isEncryptionEnabled() && model === 'Document' && WRITE_OPS.has(operation)) {
            args = encryptArgs(operation, args);
          }
          const result = await query(args);
          return decryptDeep(result);
        },
      },
    },
  });
}
