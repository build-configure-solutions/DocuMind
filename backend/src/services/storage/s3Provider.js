import fs from 'fs';
import os from 'os';
import path from 'path';
import { pipeline } from 'stream/promises';
import '../../config/env.js';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import { StorageProvider } from './StorageProvider.js';
import { getLogger } from '../../config/logger.js';
import {
  maybeEncryptBuffer, decryptStream, streamToBuffer, isEncrypted, decryptBuffer, decryptToTemp,
} from './fileCrypto.js';

const log = getLogger('storage:s3');

/**
 * Backend S3-compatibile (MinIO self-hosted o AWS S3). La ref è "s3://<bucket>/<key>",
 * salvata in Document.blobUrl. forcePathStyle=true di default per compatibilità MinIO.
 *
 * Env: S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY, S3_REGION (def us-east-1),
 * S3_FORCE_PATH_STYLE (def true).
 */
export class S3Provider extends StorageProvider {
  constructor() {
    super();
    this._init();
  }

  _init() {
    this.endpoint = process.env.S3_ENDPOINT || '';
    this.bucket = process.env.S3_BUCKET || 'documind';
    this.region = process.env.S3_REGION || 'us-east-1';
    this.accessKeyId = process.env.S3_ACCESS_KEY || '';
    this.secretAccessKey = process.env.S3_SECRET_KEY || '';
    this.forcePathStyle = (process.env.S3_FORCE_PATH_STYLE ?? 'true') !== 'false';
    this.client = null;

    if (this.endpoint && this.accessKeyId && this.secretAccessKey && this.bucket) {
      try {
        this.client = new S3Client({
          endpoint: this.endpoint,
          region: this.region,
          forcePathStyle: this.forcePathStyle,
          credentials: { accessKeyId: this.accessKeyId, secretAccessKey: this.secretAccessKey },
        });
      } catch (err) {
        log.warn({ err: err.message }, 'Inizializzazione S3 fallita');
      }
    }
  }

  get name() { return 's3'; }
  get isRemote() { return true; }
  get isConfigured() { return !!this.client; }
  get containerName() { return this.bucket; }

  reinit() { this._init(); }

  async initialize() {
    if (!this.isConfigured) return;
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
        log.info({ bucket: this.bucket }, 'Bucket creato');
      } catch (err) {
        log.error({ err: err.message, bucket: this.bucket }, 'Creazione bucket fallita');
      }
    }
  }

  _ref(key) { return `s3://${this.bucket}/${key}`; }

  /** Estrae la key da una ref "s3://bucket/key" (o restituisce la stringa se è già una key). */
  _keyFromRef(ref) {
    if (!ref) return null;
    if (ref.startsWith('s3://')) {
      const rest = ref.slice('s3://'.length);
      const slash = rest.indexOf('/');
      return slash >= 0 ? rest.slice(slash + 1) : rest;
    }
    return ref;
  }

  async uploadFile(localFilePath, originalFilename, folder = 'input') {
    if (!this.isConfigured) {
      log.warn('S3 non configurato, ref nulla');
      return null;
    }
    const ext = path.extname(originalFilename);
    const baseName = path.basename(originalFilename, ext).replace(/[^a-zA-Z0-9-]/g, '_');
    const prefix = folder ? `${folder}/` : '';
    const key = `${prefix}${Date.now()}-${baseName}${ext}`;
    const body = maybeEncryptBuffer(fs.readFileSync(localFilePath));
    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket, Key: key, Body: body, ContentType: this._getMimeType(ext),
    }));
    log.info({ key }, 'Upload su S3');
    return this._ref(key);
  }

  async uploadBuffer(key, content, contentType = 'application/json') {
    if (!this.isConfigured) return null;
    const raw = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf-8');
    const buf = maybeEncryptBuffer(raw);
    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket, Key: key, Body: buf, ContentType: contentType,
    }));
    return this._ref(key);
  }

  async getStream(doc) {
    if (!this.isConfigured || !doc?.blobUrl) return null;
    try {
      const key = this._keyFromRef(doc.blobUrl);
      const resp = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      if (!resp.Body) return null;
      // decryptStream fa passthrough se il contenuto è in chiaro.
      return decryptStream(resp.Body);
    } catch (err) {
      log.warn({ err: err.message, blobUrl: doc.blobUrl }, 'getStream S3 fallito');
      return null;
    }
  }

  async ensureLocal(doc) {
    // Fast-path: file già su disco locale (single-host con volume condiviso) → decifra se cifrato.
    if (doc?.filePath && fs.existsSync(doc.filePath)) {
      return decryptToTemp(doc.filePath);
    }
    if (!this.isConfigured || !doc?.blobUrl) {
      throw new Error('S3Provider.ensureLocal: né file locale né blobUrl');
    }
    const tmp = path.join(os.tmpdir(), `documind-${Date.now()}-${path.basename(this._keyFromRef(doc.blobUrl))}`);
    const stream = await this.getStream(doc); // già decifrato
    if (!stream) throw new Error('S3Provider.ensureLocal: download fallito');
    await pipeline(stream, fs.createWriteStream(tmp));
    return { path: tmp, cleanup: () => { try { fs.unlinkSync(tmp); } catch { /* noop */ } } };
  }

  async downloadToFile(ref, destPath) {
    if (!this.isConfigured) throw new Error('S3 non configurato');
    const key = this._keyFromRef(ref);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const resp = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    const buf = await streamToBuffer(resp.Body);
    fs.writeFileSync(destPath, isEncrypted(buf) ? decryptBuffer(buf) : buf);
  }

  async list(prefix = '') {
    if (!this.isConfigured) return [];
    const out = [];
    let ContinuationToken;
    do {
      const resp = await this.client.send(new ListObjectsV2Command({
        Bucket: this.bucket, Prefix: prefix, ContinuationToken,
      }));
      for (const o of resp.Contents || []) out.push(o.Key);
      ContinuationToken = resp.IsTruncated ? resp.NextContinuationToken : undefined;
    } while (ContinuationToken);
    return out;
  }

  async delete(ref) {
    if (!this.isConfigured || !ref) return;
    try {
      const key = this._keyFromRef(ref);
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
      log.info({ key }, 'Eliminato da S3');
    } catch (err) {
      log.error({ err: err.message, ref }, 'Errore eliminazione S3');
    }
  }

  async health() {
    if (!this.isConfigured) {
      return { ok: false, detail: 'S3 non configurato (mancano endpoint/credenziali/bucket)' };
    }
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return { ok: true, detail: `Bucket "${this.bucket}" raggiungibile su ${this.endpoint}` };
    } catch (err) {
      const code = err?.$metadata?.httpStatusCode;
      if (code === 404) {
        return { ok: true, detail: `Bucket "${this.bucket}" non esiste — verrà creato al primo upload` };
      }
      return { ok: false, detail: `Errore connessione S3: ${err.message}` };
    }
  }

  _getMimeType(ext) {
    const types = {
      '.pdf': 'application/pdf',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.tiff': 'image/tiff',
      '.tif': 'image/tiff',
    };
    return types[ext.toLowerCase()] || 'application/octet-stream';
  }
}
