/**
 * Unit test dell'astrazione storage (Fase 4A): LocalProvider end-to-end + factory.
 * Non richiede pg/redis. La parità local↔s3 contro MinIO è in
 * tests/integration/storage-backend.test.js (Fase 4B).
 */
import os from 'os';
import fs from 'fs';
import path from 'path';

const TMP = path.join(os.tmpdir(), `documind-storage-unit-${Date.now()}`);
fs.mkdirSync(TMP, { recursive: true });
process.env.UPLOAD_DIR = TMP;
// Stato di partenza pulito per la risoluzione del backend di default.
delete process.env.STORAGE_BACKEND;
delete process.env.AZURE_STORAGE_CONNECTION_STRING;

const { LocalProvider } = await import('../../src/services/storage/localProvider.js');
const { getStorageProvider, activeBackendName, storageBackendLabel, reinitStorage } =
  await import('../../src/services/storage/index.js');

describe('LocalProvider', () => {
  const provider = new LocalProvider();

  test('name/isRemote/isConfigured coerenti', () => {
    expect(provider.name).toBe('local');
    expect(provider.isRemote).toBe(false);
    expect(provider.isConfigured).toBe(true);
  });

  test('uploadFile non produce ref (la verità resta filePath)', async () => {
    const src = path.join(TMP, 'src.pdf');
    fs.writeFileSync(src, 'PDFDATA');
    await expect(provider.uploadFile(src, 'src.pdf', 'input')).resolves.toBeNull();
  });

  test('uploadBuffer scrive e getStream rilegge identico', async () => {
    const ref = await provider.uploadBuffer('output/export_OK/doc_output.json', '{"a":1}');
    expect(fs.existsSync(ref)).toBe(true);

    const stream = await provider.getStream({ filePath: ref });
    const chunks = [];
    for await (const c of stream) chunks.push(c);
    expect(Buffer.concat(chunks).toString()).toBe('{"a":1}');
  });

  test('getStream risolve il basename dentro UPLOAD_DIR (candidate-path)', async () => {
    const name = 'abc123.pdf';
    fs.writeFileSync(path.join(TMP, name), 'XYZ');
    // filePath "sbagliato" (dir inesistente) ma stesso basename → risolto in UPLOAD_DIR
    const stream = await provider.getStream({ filePath: `/nonexistent/dir/${name}` });
    expect(stream).not.toBeNull();
    const chunks = [];
    for await (const c of stream) chunks.push(c);
    expect(Buffer.concat(chunks).toString()).toBe('XYZ');
  });

  test('ensureLocal fast-path: file presente → stesso path, cleanup no-op', async () => {
    const f = path.join(TMP, 'present.pdf');
    fs.writeFileSync(f, 'data');
    const { path: p, cleanup } = await provider.ensureLocal({ filePath: f });
    expect(p).toBe(f);
    expect(() => cleanup()).not.toThrow();
    expect(fs.existsSync(f)).toBe(true); // cleanup non cancella il file condiviso
  });

  test('ensureLocal: nessun file → throw', async () => {
    await expect(provider.ensureLocal({ filePath: '/no/such/file.pdf' })).rejects.toThrow();
  });

  test('getStream: documento senza file → null', async () => {
    await expect(provider.getStream({ filePath: '/no/such/file.pdf' })).resolves.toBeNull();
  });

  test('delete rimuove il file', async () => {
    const f = path.join(TMP, 'todelete.pdf');
    fs.writeFileSync(f, 'x');
    await provider.delete(f);
    expect(fs.existsSync(f)).toBe(false);
  });

  test('health: UPLOAD_DIR scrivibile → ok', async () => {
    const h = await provider.health();
    expect(h.ok).toBe(true);
  });
});

describe('factory storage', () => {
  // env.js (dotenv) può aver popolato AZURE_STORAGE_CONNECTION_STRING dal .env reale:
  // azzeriamo lo stato rilevante prima di ogni test e ricostruiamo i provider.
  const KEYS = ['STORAGE_BACKEND', 'AZURE_STORAGE_CONNECTION_STRING'];
  let saved;
  beforeEach(() => {
    saved = {};
    for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; }
    reinitStorage();
  });
  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    reinitStorage();
  });

  test('default è local senza STORAGE_BACKEND né Azure', () => {
    expect(activeBackendName()).toBe('local');
    expect(storageBackendLabel()).toBe('local');
    expect(getStorageProvider().name).toBe('local');
  });

  test('STORAGE_BACKEND esplicito vince (azure | s3)', () => {
    process.env.STORAGE_BACKEND = 'azure';
    expect(activeBackendName()).toBe('azure');
    process.env.STORAGE_BACKEND = 's3';
    expect(activeBackendName()).toBe('s3');
  });

  test('connection string presente → default azure', () => {
    process.env.AZURE_STORAGE_CONNECTION_STRING =
      'DefaultEndpointsProtocol=https;AccountName=x;AccountKey=eA==;EndpointSuffix=core.windows.net';
    expect(activeBackendName()).toBe('azure');
  });

  test('connection string malformata → fallback label local', () => {
    process.env.AZURE_STORAGE_CONNECTION_STRING = 'non-è-una-connection-string';
    reinitStorage();
    expect(activeBackendName()).toBe('azure');     // la scelta del backend è da env
    expect(storageBackendLabel()).toBe('local');   // ma il provider non si configura → local
  });

  test('override per-tenant "local" forza il LocalProvider', () => {
    expect(getStorageProvider({ tenantBackend: 'local' }).name).toBe('local');
  });
});
