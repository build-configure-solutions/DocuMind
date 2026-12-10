/**
 * Test del modulo di cifratura a riposo (envelope AES-256-GCM). Progetto "unit", no DB.
 */
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  isEncryptionEnabled, getKEK, isEncrypted, encryptBuffer, decryptBuffer,
  maybeEncryptBuffer, encryptFileInPlace, decryptToTemp, __test__,
} from '../../src/services/storage/fileCrypto.js';

const KEY_A = crypto.randomBytes(32).toString('base64');
const KEY_B = crypto.randomBytes(32).toString('base64');

beforeEach(() => {
  process.env.STORAGE_ENCRYPTION_KEY = KEY_A;
  process.env.STORAGE_ENCRYPTION_ENABLED = 'true';
});

afterAll(() => {
  delete process.env.STORAGE_ENCRYPTION_KEY;
  delete process.env.STORAGE_ENCRYPTION_ENABLED;
});

describe('fileCrypto — envelope encryption', () => {
  test('round-trip: decrypt(encrypt(x)) === x', () => {
    const plain = Buffer.from('Documento NIS2 riservato — àèìòù €');
    const enc = encryptBuffer(plain);
    expect(isEncrypted(enc)).toBe(true);
    expect(enc.equals(plain)).toBe(false);
    expect(decryptBuffer(enc).equals(plain)).toBe(true);
  });

  test('container ha magic header e header di lunghezza attesa', () => {
    const enc = encryptBuffer(Buffer.from('x'));
    expect(enc.subarray(0, 4).toString('latin1')).toBe('DMEC');
    expect(enc[4]).toBe(__test__.VERSION);
    expect(enc.length).toBe(__test__.HEADER_LEN + 1); // header + 1 byte ciphertext
  });

  test('ogni cifratura usa DEK/IV diversi (ciphertext non deterministico)', () => {
    const p = Buffer.from('stesso contenuto');
    expect(encryptBuffer(p).equals(encryptBuffer(p))).toBe(false);
  });

  test('isEncrypted: false su plaintext, decryptBuffer fa passthrough', () => {
    const plain = Buffer.from('%PDF-1.7 contenuto in chiaro');
    expect(isEncrypted(plain)).toBe(false);
    expect(decryptBuffer(plain).equals(plain)).toBe(true);
  });

  test('tamper detection: ciphertext modificato → decrypt lancia', () => {
    const enc = encryptBuffer(Buffer.from('dati integri'));
    enc[enc.length - 1] ^= 0xff; // altera l'ultimo byte di ciphertext
    expect(() => decryptBuffer(enc)).toThrow();
  });

  test('header manomesso (wrappedDEK) → unwrap fallisce', () => {
    const enc = encryptBuffer(Buffer.from('dati'));
    enc[20] ^= 0xff; // byte dentro wrappedDEK
    expect(() => decryptBuffer(enc)).toThrow();
  });

  test('chiave errata → decrypt lancia', () => {
    const enc = encryptBuffer(Buffer.from('segreto'));
    process.env.STORAGE_ENCRYPTION_KEY = KEY_B;
    expect(() => decryptBuffer(enc)).toThrow();
  });

  test('getKEK: chiave mancante o non a 32 byte → lancia', () => {
    process.env.STORAGE_ENCRYPTION_KEY = '';
    expect(() => getKEK()).toThrow();
    process.env.STORAGE_ENCRYPTION_KEY = Buffer.from('corta').toString('base64');
    expect(() => getKEK()).toThrow(/32 byte/);
  });

  test('maybeEncryptBuffer rispetta il flag', () => {
    const p = Buffer.from('contenuto');
    process.env.STORAGE_ENCRYPTION_ENABLED = 'true';
    expect(isEncrypted(maybeEncryptBuffer(p))).toBe(true);
    process.env.STORAGE_ENCRYPTION_ENABLED = 'false';
    expect(isEncryptionEnabled()).toBe(false);
    expect(maybeEncryptBuffer(p).equals(p)).toBe(true);
  });
});

describe('fileCrypto — helper su file', () => {
  let tmpFile;
  beforeEach(() => {
    tmpFile = path.join(os.tmpdir(), `fc-test-${Date.now()}-${Math.random().toString(36).slice(2)}.bin`);
  });
  afterEach(() => { try { fs.unlinkSync(tmpFile); } catch { /* noop */ } });

  test('encryptFileInPlace cifra e decryptToTemp recupera il plaintext', () => {
    const plain = Buffer.from('contenuto file su disco');
    fs.writeFileSync(tmpFile, plain);

    expect(encryptFileInPlace(tmpFile)).toBe(true);
    expect(isEncrypted(fs.readFileSync(tmpFile))).toBe(true);

    const { path: decPath, cleanup } = decryptToTemp(tmpFile);
    expect(decPath).not.toBe(tmpFile);
    expect(fs.readFileSync(decPath).equals(plain)).toBe(true);
    cleanup();
    expect(fs.existsSync(decPath)).toBe(false);
  });

  test('encryptFileInPlace è idempotente (non ri-cifra)', () => {
    fs.writeFileSync(tmpFile, Buffer.from('x'));
    expect(encryptFileInPlace(tmpFile)).toBe(true);
    expect(encryptFileInPlace(tmpFile)).toBe(false);
  });

  test('encryptFileInPlace è no-op se la feature è disattivata', () => {
    process.env.STORAGE_ENCRYPTION_ENABLED = 'false';
    fs.writeFileSync(tmpFile, Buffer.from('in chiaro'));
    expect(encryptFileInPlace(tmpFile)).toBe(false);
    expect(isEncrypted(fs.readFileSync(tmpFile))).toBe(false);
  });

  test('decryptToTemp su file in chiaro restituisce il path originale', () => {
    fs.writeFileSync(tmpFile, Buffer.from('plaintext'));
    const { path: p, cleanup } = decryptToTemp(tmpFile);
    expect(p).toBe(tmpFile);
    cleanup(); // noop
    expect(fs.existsSync(tmpFile)).toBe(true);
  });
});
