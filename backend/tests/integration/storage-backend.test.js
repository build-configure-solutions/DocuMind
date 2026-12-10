/**
 * Parità di comportamento fra i backend di storage (Fase 4B): local ↔ s3 (MinIO).
 *
 * Per ogni backend disponibile esegue lo stesso ciclo put → getStream → ensureLocal →
 * delete e verifica che i byte restituiti siano identici a quelli scritti. Il ramo s3
 * gira solo se l'ambiente espone un endpoint S3/MinIO (S3_ENDPOINT + credenziali);
 * altrimenti viene saltato con un avviso (il runner e2e avvia un MinIO effimero).
 *
 * Non richiede pg/redis.
 */
import os from 'os';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const TMP = path.join(os.tmpdir(), `documind-storage-be-${Date.now()}`);
fs.mkdirSync(TMP, { recursive: true });
process.env.UPLOAD_DIR = TMP;

const { LocalProvider } = await import('../../src/services/storage/localProvider.js');
const { S3Provider } = await import('../../src/services/storage/s3Provider.js');

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const PAYLOAD = Buffer.concat([Buffer.from('DOCUMIND-FASE4 '), crypto.randomBytes(2048)]);

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const c of stream) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  return Buffer.concat(chunks);
}

// Provider sotto test: local sempre; s3 solo se configurato.
const s3 = new S3Provider();
const backends = [['local', new LocalProvider(), (ref) => ({ filePath: ref })]];
if (s3.isConfigured) {
  backends.push(['s3', s3, (ref) => ({ blobUrl: ref })]);
} else {
  // eslint-disable-next-line no-console
  console.warn('[storage-backend] S3/MinIO non configurato → ramo s3 saltato');
}

beforeAll(async () => {
  if (s3.isConfigured) await s3.initialize();
});

describe.each(backends)('backend %s', (name, provider, docFor) => {
  const key = `input/parity-${name}-${Date.now()}.bin`;
  let ref;

  test('put: uploadBuffer restituisce una ref', async () => {
    ref = await provider.uploadBuffer(key, PAYLOAD, 'application/octet-stream');
    expect(ref).toBeTruthy();
  });

  test('getStream restituisce gli stessi byte scritti', async () => {
    const stream = await provider.getStream(docFor(ref));
    expect(stream).not.toBeNull();
    const got = await streamToBuffer(stream);
    expect(sha(got)).toBe(sha(PAYLOAD));
  });

  test('ensureLocal produce un file locale con lo stesso hash', async () => {
    const { path: local, cleanup } = await provider.ensureLocal(docFor(ref));
    expect(fs.existsSync(local)).toBe(true);
    expect(sha(fs.readFileSync(local))).toBe(sha(PAYLOAD));
    cleanup();
  });

  test('list include la key caricata', async () => {
    const items = await provider.list('input/');
    // local: ref è un path assoluto; s3: lista di key relative → confronto sul basename
    const found = items.some((k) => k.includes(path.basename(key)));
    expect(found).toBe(true);
  });

  test('delete rimuove l\'oggetto', async () => {
    await provider.delete(ref);
    const stream = await provider.getStream(docFor(ref));
    if (stream) {
      // local: dopo la delete il file non esiste → getStream null; se per caso non-null, deve essere vuoto/mancante
      const got = await streamToBuffer(stream).catch(() => Buffer.alloc(0));
      expect(got.length).toBe(0);
    } else {
      expect(stream).toBeNull();
    }
  });
});
