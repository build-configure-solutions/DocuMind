import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import '../../config/env.js';
import { StorageProvider } from './StorageProvider.js';
import { getLogger } from '../../config/logger.js';
import {
  isEncryptionEnabled, encryptFileInPlace, decryptToTemp, maybeEncryptBuffer,
  isEncrypted, decryptBuffer,
} from './fileCrypto.js';

const log = getLogger('storage:local');

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || '/app/uploads');

/**
 * Backend filesystem locale (volume `uploads`). La ref è null: la verità resta
 * `document.filePath`, com'è sempre stato per i tenant 'local'.
 */
export class LocalProvider extends StorageProvider {
  get name() { return 'local'; }
  get isRemote() { return false; }
  get isConfigured() { return true; }
  get containerName() { return UPLOAD_DIR; }

  /**
   * I file caricati via multer sono GIÀ in UPLOAD_DIR (document.filePath li punta):
   * nessuna copia, nessuna ref blob → null (comportamento storico del backend 'local').
   * Se la cifratura a riposo è attiva, il file viene cifrato in-place: a riposo resta solo
   * il ciphertext, document.filePath continua a puntarlo.
   */
  async uploadFile(localFilePath, _originalFilename, _folder = 'input') {
    if (isEncryptionEnabled() && localFilePath) {
      try {
        encryptFileInPlace(localFilePath);
      } catch (err) {
        log.error({ err: err.message, localFilePath }, 'Cifratura a riposo fallita');
        throw err;
      }
    }
    return null;
  }

  /** Scrive il buffer sotto UPLOAD_DIR/<key> e ritorna il path assoluto come ref. */
  async uploadBuffer(key, content, _contentType = 'application/json') {
    const dest = path.join(UPLOAD_DIR, key);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const raw = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf-8');
    fs.writeFileSync(dest, maybeEncryptBuffer(raw));
    return dest;
  }

  /** Candidate-path identici allo storico GET /:id/file per robustezza fra ambienti. */
  _resolveLocal(doc) {
    if (!doc?.filePath) return null;
    const candidates = [
      doc.filePath,
      path.resolve('/app', doc.filePath),
      path.join(UPLOAD_DIR, path.basename(doc.filePath)),
      path.resolve(doc.filePath),
    ];
    return candidates.find((c) => c && fs.existsSync(c)) || null;
  }

  async getStream(doc) {
    const local = this._resolveLocal(doc);
    if (!local) return null;
    const buf = fs.readFileSync(local);
    // passthrough se in chiaro; decifra se è un container cifrato.
    return isEncrypted(buf) ? Readable.from(decryptBuffer(buf)) : fs.createReadStream(local);
  }

  async ensureLocal(doc) {
    const local = this._resolveLocal(doc);
    if (!local) throw new Error(`LocalProvider: file non trovato per ${doc?.filePath}`);
    // decryptToTemp restituisce il path originale (noop cleanup) se il file è in chiaro.
    return decryptToTemp(local);
  }

  async downloadToFile(ref, destPath) {
    // ref locale = path sorgente; scrive nel dest il contenuto IN CHIARO (decifra se serve).
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const buf = fs.readFileSync(ref);
    fs.writeFileSync(destPath, isEncrypted(buf) ? decryptBuffer(buf) : buf);
  }

  /** Elenca i file sotto UPLOAD_DIR con key relative (POSIX) che iniziano con prefix. */
  async list(prefix = '') {
    const out = [];
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) { walk(full); continue; }
        const rel = path.relative(UPLOAD_DIR, full).split(path.sep).join('/');
        if (rel.startsWith(prefix)) out.push(rel);
      }
    };
    if (fs.existsSync(UPLOAD_DIR)) walk(UPLOAD_DIR);
    return out;
  }

  async delete(ref) {
    const target = ref || null;
    if (!target) return;
    try {
      if (fs.existsSync(target)) fs.unlinkSync(target);
    } catch (err) {
      log.warn({ err: err.message, target }, 'delete locale fallita');
    }
  }

  async health() {
    try {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      fs.accessSync(UPLOAD_DIR, fs.constants.W_OK);
      return { ok: true, detail: `Filesystem locale "${UPLOAD_DIR}" scrivibile` };
    } catch (err) {
      return { ok: false, detail: `UPLOAD_DIR non scrivibile: ${err.message}` };
    }
  }
}
