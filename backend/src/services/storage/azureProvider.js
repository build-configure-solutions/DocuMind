import fs from 'fs';
import os from 'os';
import path from 'path';
import { pipeline } from 'stream/promises';
import '../../config/env.js';
import { BlobServiceClient } from '@azure/storage-blob';
import { StorageProvider } from './StorageProvider.js';
import { getLogger } from '../../config/logger.js';
import {
  maybeEncryptBuffer, decryptStream, streamToBuffer, isEncrypted, decryptBuffer, decryptToTemp,
} from './fileCrypto.js';

const log = getLogger('storage:azure');

/**
 * Backend Azure Blob Storage. Porta 1:1 la logica dello storico blobStorageService:
 * generazione blobName, estrazione del blobName dall'URL, MIME map. La ref è l'URL
 * completo del blob (compatibile con i valori già scritti in Document.blobUrl).
 */
export class AzureProvider extends StorageProvider {
  constructor() {
    super();
    this._init();
  }

  _init() {
    this.connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
    this._containerName = process.env.AZURE_STORAGE_CONTAINER_NAME || 'documind-uploads';
    this.blobServiceClient = null;
    this.containerClient = null;
    if (this.connectionString) {
      try {
        this.blobServiceClient = BlobServiceClient.fromConnectionString(this.connectionString);
        this.containerClient = this.blobServiceClient.getContainerClient(this._containerName);
      } catch (err) {
        log.warn({ err: err.message }, 'Inizializzazione Azure fallita');
      }
    }
  }

  get name() { return 'azure'; }
  get isRemote() { return true; }
  get isConfigured() { return !!this.containerClient; }
  get containerName() { return this._containerName; }

  reinit() { this._init(); }

  async initialize() {
    if (!this.isConfigured) return;
    try {
      if (!(await this.containerClient.exists())) {
        await this.containerClient.create();
        log.info({ containerName: this._containerName }, 'Container creato');
      }
    } catch (err) {
      log.error({ err: err.message }, 'Errore init container');
    }
  }

  async uploadFile(localFilePath, originalFilename, folder = 'input') {
    if (!this.isConfigured) {
      log.warn('Azure non configurato, ref nulla');
      return null;
    }
    const ext = path.extname(originalFilename);
    const baseName = path.basename(originalFilename, ext).replace(/[^a-zA-Z0-9-]/g, '_');
    const prefix = folder ? `${folder}/` : '';
    const blobName = `${prefix}${Date.now()}-${baseName}${ext}`;

    const blockBlobClient = this.containerClient.getBlockBlobClient(blobName);
    // Cifratura a riposo: carica un buffer (cifrato se attiva) invece dello stream grezzo.
    const buf = maybeEncryptBuffer(fs.readFileSync(localFilePath));
    log.info({ blobName }, 'Upload su Azure');
    await blockBlobClient.upload(buf, buf.length, {
      blobHTTPHeaders: { blobContentType: this._getMimeType(ext) },
    });
    return blockBlobClient.url;
  }

  async uploadBuffer(key, content, contentType = 'application/json') {
    if (!this.isConfigured) return null;
    const raw = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf-8');
    const buf = maybeEncryptBuffer(raw);
    const blockBlobClient = this.containerClient.getBlockBlobClient(key);
    await blockBlobClient.upload(buf, buf.length, {
      blobHTTPHeaders: { blobContentType: contentType },
    });
    return blockBlobClient.url;
  }

  /** blobName a partire dall'URL completo, rimuovendo il prefisso del container. */
  _blobNameFromUrl(blobUrl) {
    const containerUrl = new URL(this.containerClient.url);
    const blobPath = new URL(blobUrl).pathname;
    return decodeURIComponent(blobPath.substring(containerUrl.pathname.length + 1));
  }

  async getStream(doc) {
    if (!this.isConfigured || !doc?.blobUrl) return null;
    try {
      const blobName = this._blobNameFromUrl(doc.blobUrl);
      const resp = await this.containerClient.getBlockBlobClient(blobName).download(0);
      if (!resp.readableStreamBody) return null;
      // decryptStream fa passthrough se il contenuto è in chiaro.
      return decryptStream(resp.readableStreamBody);
    } catch (err) {
      log.warn({ err: err.message, blobUrl: doc.blobUrl }, 'getStream Azure fallito');
      return null;
    }
  }

  async ensureLocal(doc) {
    // Fast-path: file già su disco (single-host con volume condiviso) → decifra se cifrato.
    if (doc?.filePath && fs.existsSync(doc.filePath)) {
      return decryptToTemp(doc.filePath);
    }
    if (!this.isConfigured || !doc?.blobUrl) {
      throw new Error('AzureProvider.ensureLocal: né file locale né blobUrl');
    }
    const blobName = this._blobNameFromUrl(doc.blobUrl);
    const tmp = path.join(os.tmpdir(), `documind-${Date.now()}-${path.basename(blobName)}`);
    const stream = await this.getStream(doc); // già decifrato
    if (!stream) throw new Error('AzureProvider.ensureLocal: download fallito');
    await pipeline(stream, fs.createWriteStream(tmp));
    return { path: tmp, cleanup: () => { try { fs.unlinkSync(tmp); } catch { /* noop */ } } };
  }

  async downloadToFile(ref, destPath) {
    if (!this.isConfigured) throw new Error('Azure non configurato');
    const blobName = ref.includes('://') ? this._blobNameFromUrl(ref) : ref;
    const resp = await this.containerClient.getBlockBlobClient(blobName).download(0);
    const buf = await streamToBuffer(resp.readableStreamBody);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, isEncrypted(buf) ? decryptBuffer(buf) : buf);
  }

  async list(prefix = '') {
    if (!this.isConfigured) return [];
    const out = [];
    for await (const blob of this.containerClient.listBlobsFlat({ prefix })) {
      out.push(blob.name);
    }
    return out;
  }

  async delete(ref) {
    if (!this.isConfigured || !ref) return;
    try {
      const blobName = ref.includes('://') ? this._blobNameFromUrl(ref) : ref;
      await this.containerClient.getBlockBlobClient(blobName).deleteIfExists();
      log.info({ blobName }, 'Eliminato da Azure');
    } catch (err) {
      log.error({ err: err.message, ref }, 'Errore eliminazione Azure');
    }
  }

  async health() {
    if (!this.isConfigured) {
      return { ok: false, detail: 'Azure Blob non configurato (manca connection string)' };
    }
    try {
      const exists = await this.containerClient.exists();
      return {
        ok: true,
        detail: exists
          ? `Container "${this._containerName}" raggiungibile e pronto`
          : `Container "${this._containerName}" non esiste — verrà creato al primo upload`,
      };
    } catch (err) {
      return { ok: false, detail: `Errore connessione Azure: ${err.message}` };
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
