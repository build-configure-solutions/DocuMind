/**
 * fileCrypto — cifratura applicativa a riposo dei file (NIS2 art. 21, gap §9.1).
 *
 * Schema: envelope encryption con AES-256-GCM.
 *  - KEK (Key Encryption Key): master key da env STORAGE_ENCRYPTION_KEY (32 byte, base64).
 *  - DEK (Data Encryption Key): casuale per ogni file, wrappata (cifrata) dalla KEK.
 *
 * Container auto-descrittivo con magic header: un file "sa" se è cifrato, quindi i file
 * plaintext preesistenti restano leggibili (decryptBuffer fa passthrough) e la migrazione
 * può essere graduale. La feature è dietro il flag STORAGE_ENCRYPTION_ENABLED (default OFF).
 *
 * ⚠️ La KEK è l'unico segreto che protegge i dati: perderla = perdere i file. Va conservata
 * fuori banda (secret manager / backup offline), MAI nel repository.
 *
 * Layout container (header fisso 93 byte + ciphertext):
 *   [0:4]   MAGIC  "DMEC"
 *   [4]     version (0x01)
 *   [5:17]  ivKEK   (12)  IV per il wrap della DEK
 *   [17:49] wrappedDEK (32)  DEK cifrata con KEK (AES-256-GCM)
 *   [49:65] wrapTag (16)  auth tag del wrap
 *   [65:77] ivData  (12)  IV per la cifratura del contenuto
 *   [77:93] dataTag (16)  auth tag del contenuto
 *   [93:]   ciphertext
 */
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Readable } from 'stream';

const MAGIC = Buffer.from('DMEC', 'latin1');
const VERSION = 0x01;
const HEADER_LEN = 4 + 1 + 12 + 32 + 16 + 12 + 16; // 93

let _kekCache = { raw: null, key: null };

/** true se la cifratura a riposo è attiva (flag esplicito). */
export function isEncryptionEnabled() {
  return String(process.env.STORAGE_ENCRYPTION_ENABLED || '').toLowerCase() === 'true';
}

/** Restituisce la KEK (Buffer 32 byte) o lancia se mancante/invalida. */
export function getKEK() {
  const raw = process.env.STORAGE_ENCRYPTION_KEY || '';
  if (_kekCache.raw === raw && _kekCache.key) return _kekCache.key;
  if (!raw) {
    throw new Error('STORAGE_ENCRYPTION_KEY non impostata: cifratura a riposo richiesta ma nessuna chiave.');
  }
  let key;
  try {
    key = Buffer.from(raw, 'base64');
  } catch {
    throw new Error('STORAGE_ENCRYPTION_KEY non è base64 valida.');
  }
  if (key.length !== 32) {
    throw new Error(`STORAGE_ENCRYPTION_KEY deve essere 32 byte (256 bit) in base64, trovati ${key.length}.`);
  }
  _kekCache = { raw, key };
  return key;
}

/** true se il buffer inizia col magic header del container cifrato. */
export function isEncrypted(buf) {
  return Buffer.isBuffer(buf) && buf.length >= 5 && buf.subarray(0, 4).equals(MAGIC) && buf[4] === VERSION;
}

/** Cifra un Buffer in chiaro → container cifrato (envelope). */
export function encryptBuffer(plain) {
  const kek = getKEK();
  const dek = crypto.randomBytes(32);

  const ivData = crypto.randomBytes(12);
  const dataCipher = crypto.createCipheriv('aes-256-gcm', dek, ivData);
  const ciphertext = Buffer.concat([dataCipher.update(plain), dataCipher.final()]);
  const dataTag = dataCipher.getAuthTag();

  const ivKEK = crypto.randomBytes(12);
  const wrapCipher = crypto.createCipheriv('aes-256-gcm', kek, ivKEK);
  const wrappedDEK = Buffer.concat([wrapCipher.update(dek), wrapCipher.final()]);
  const wrapTag = wrapCipher.getAuthTag();

  return Buffer.concat([
    MAGIC, Buffer.from([VERSION]),
    ivKEK, wrappedDEK, wrapTag,
    ivData, dataTag, ciphertext,
  ]);
}

/**
 * Decifra un container cifrato. Se il buffer NON è un container (plaintext preesistente),
 * lo restituisce invariato (passthrough). Lancia se i dati sono manomessi o la chiave è errata.
 */
export function decryptBuffer(buf) {
  if (!isEncrypted(buf)) return buf;
  if (buf.length < HEADER_LEN) throw new Error('Container cifrato troncato.');
  const kek = getKEK();

  let o = 5;
  const ivKEK = buf.subarray(o, (o += 12));
  const wrappedDEK = buf.subarray(o, (o += 32));
  const wrapTag = buf.subarray(o, (o += 16));
  const ivData = buf.subarray(o, (o += 12));
  const dataTag = buf.subarray(o, (o += 16));
  const ciphertext = buf.subarray(o);

  const unwrap = crypto.createDecipheriv('aes-256-gcm', kek, ivKEK);
  unwrap.setAuthTag(wrapTag);
  let dek;
  try {
    dek = Buffer.concat([unwrap.update(wrappedDEK), unwrap.final()]);
  } catch {
    throw new Error('Unwrap DEK fallito: chiave (KEK) errata o header manomesso.');
  }

  const dataDecipher = crypto.createDecipheriv('aes-256-gcm', dek, ivData);
  dataDecipher.setAuthTag(dataTag);
  try {
    return Buffer.concat([dataDecipher.update(ciphertext), dataDecipher.final()]);
  } catch {
    throw new Error('Decifratura contenuto fallita: file manomesso o corrotto.');
  }
}

/** Cifra un Buffer solo se la feature è attiva; altrimenti restituisce il plaintext. */
export function maybeEncryptBuffer(plain) {
  const buf = Buffer.isBuffer(plain) ? plain : Buffer.from(plain);
  return isEncryptionEnabled() ? encryptBuffer(buf) : buf;
}

/** Cifra un file su disco in-place (atomico via temp+rename). Idempotente. No-op se disattivata. */
export function encryptFileInPlace(filePath) {
  if (!isEncryptionEnabled()) return false;
  const buf = fs.readFileSync(filePath);
  if (isEncrypted(buf)) return false; // già cifrato
  const enc = encryptBuffer(buf);
  const tmp = `${filePath}.enc.tmp`;
  fs.writeFileSync(tmp, enc);
  fs.renameSync(tmp, filePath);
  return true;
}

/**
 * Garantisce un path su disco col contenuto IN CHIARO. Se il file è cifrato, lo decifra
 * in un file temporaneo (con cleanup); altrimenti restituisce il path originale (noop cleanup).
 */
export function decryptToTemp(srcPath) {
  const buf = fs.readFileSync(srcPath);
  if (!isEncrypted(buf)) return { path: srcPath, cleanup: () => {} };
  const plain = decryptBuffer(buf);
  const tmp = path.join(os.tmpdir(), `documind-dec-${Date.now()}-${path.basename(srcPath)}`);
  fs.writeFileSync(tmp, plain);
  return { path: tmp, cleanup: () => { try { fs.unlinkSync(tmp); } catch { /* noop */ } } };
}

/** Bufferizza uno stream Node in un Buffer. */
export async function streamToBuffer(stream) {
  const chunks = [];
  for await (const c of stream) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  return Buffer.concat(chunks);
}

/**
 * Restituisce uno stream leggibile col contenuto in chiaro a partire da uno stream che
 * può essere cifrato. Bufferizza (GCM richiede l'intero ciphertext per la verifica auth).
 */
export async function decryptStream(stream) {
  if (!stream) return null;
  const buf = await streamToBuffer(stream);
  return Readable.from(decryptBuffer(buf));
}

export const __test__ = { HEADER_LEN, MAGIC, VERSION };
