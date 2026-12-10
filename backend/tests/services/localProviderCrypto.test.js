/**
 * Integrazione LocalProvider + cifratura a riposo. Progetto "unit", no DB.
 * UPLOAD_DIR è letto al load del modulo → lo impostiamo PRIMA dell'import dinamico.
 */
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

const TMP_UPLOAD = path.join(os.tmpdir(), `dm-upload-${Date.now()}-${Math.random().toString(36).slice(2)}`);

let LocalProvider, isEncrypted;

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const c of stream) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  return Buffer.concat(chunks);
}

beforeAll(async () => {
  fs.mkdirSync(TMP_UPLOAD, { recursive: true });
  process.env.UPLOAD_DIR = TMP_UPLOAD;
  process.env.STORAGE_ENCRYPTION_ENABLED = 'true';
  process.env.STORAGE_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
  ({ LocalProvider } = await import('../../src/services/storage/localProvider.js'));
  ({ isEncrypted } = await import('../../src/services/storage/fileCrypto.js'));
});

afterAll(() => {
  try { fs.rmSync(TMP_UPLOAD, { recursive: true, force: true }); } catch { /* noop */ }
  delete process.env.UPLOAD_DIR;
  delete process.env.STORAGE_ENCRYPTION_ENABLED;
  delete process.env.STORAGE_ENCRYPTION_KEY;
});

describe('LocalProvider — cifratura a riposo', () => {
  const PLAIN = Buffer.from('%PDF-1.7 contenuto documento NIS2 riservato');

  test('uploadFile cifra il file in-place; a riposo resta solo ciphertext', async () => {
    const fp = path.join(TMP_UPLOAD, 'doc1.pdf');
    fs.writeFileSync(fp, PLAIN);
    const provider = new LocalProvider();

    const ref = await provider.uploadFile(fp, 'doc1.pdf', 'input');
    expect(ref).toBeNull(); // backend local: ref nulla (verità = filePath)
    expect(isEncrypted(fs.readFileSync(fp))).toBe(true);
    expect(fs.readFileSync(fp).includes('%PDF')).toBe(false);
  });

  test('getStream restituisce il contenuto in chiaro', async () => {
    const fp = path.join(TMP_UPLOAD, 'doc2.pdf');
    fs.writeFileSync(fp, PLAIN);
    const provider = new LocalProvider();
    await provider.uploadFile(fp, 'doc2.pdf');

    const stream = await provider.getStream({ filePath: fp });
    expect((await streamToBuffer(stream)).equals(PLAIN)).toBe(true);
  });

  test('ensureLocal decifra in un temp e cleanup lo rimuove', async () => {
    const fp = path.join(TMP_UPLOAD, 'doc3.pdf');
    fs.writeFileSync(fp, PLAIN);
    const provider = new LocalProvider();
    await provider.uploadFile(fp, 'doc3.pdf');

    const { path: decPath, cleanup } = await provider.ensureLocal({ filePath: fp });
    expect(decPath).not.toBe(fp);
    expect(fs.readFileSync(decPath).equals(PLAIN)).toBe(true);
    cleanup();
    expect(fs.existsSync(decPath)).toBe(false);
  });

  test('uploadBuffer cifra a riposo; il file su disco è un container', async () => {
    const provider = new LocalProvider();
    const dest = await provider.uploadBuffer('ocr/result.json', JSON.stringify({ text: 'estratto' }));
    expect(isEncrypted(fs.readFileSync(dest))).toBe(true);
  });

  test('file plaintext preesistente resta leggibile (passthrough)', async () => {
    const fp = path.join(TMP_UPLOAD, 'legacy.pdf');
    fs.writeFileSync(fp, PLAIN); // NON cifrato (simula archivio pre-feature)
    const provider = new LocalProvider();
    const stream = await provider.getStream({ filePath: fp });
    expect((await streamToBuffer(stream)).equals(PLAIN)).toBe(true);
  });
});
