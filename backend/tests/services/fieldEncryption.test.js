/**
 * Test della cifratura campi DB (estensione Prisma). Progetto "unit", no DB: si validano
 * le trasformazioni pure args→cifrato e risultato→decifrato.
 */
import crypto from 'crypto';
import {
  encField, decField, isFieldEncrypted, encryptArgs, decryptDeep,
} from '../../src/middleware/fieldEncryption.js';

beforeEach(() => {
  process.env.STORAGE_ENCRYPTION_ENABLED = 'true';
  process.env.STORAGE_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
});
afterAll(() => {
  delete process.env.STORAGE_ENCRYPTION_ENABLED;
  delete process.env.STORAGE_ENCRYPTION_KEY;
});

describe('fieldEncryption — encField/decField', () => {
  test('round-trip stringa', () => {
    const enc = encField('testo riservato àèì', 'string');
    expect(isFieldEncrypted(enc)).toBe(true);
    expect(enc.startsWith('DMENC1:')).toBe(true);
    expect(decField(enc, 'string')).toBe('testo riservato àèì');
  });

  test('round-trip json (oggetto)', () => {
    const obj = { rules: [{ ok: false }], score: 3 };
    const enc = encField(obj, 'json');
    expect(isFieldEncrypted(enc)).toBe(true);
    expect(decField(enc, 'json')).toEqual(obj);
  });

  test('decField passthrough su valore non cifrato (legacy)', () => {
    expect(decField('testo in chiaro', 'string')).toBe('testo in chiaro');
    expect(decField({ a: 1 }, 'json')).toEqual({ a: 1 });
  });
});

describe('fieldEncryption — encryptArgs (scrittura)', () => {
  test('create: cifra i campi sensibili, lascia gli altri', () => {
    const args = encryptArgs('create', { data: {
      rawText: 'contenuto integrale',
      validationResults: { passed: true },
      qualityDetails: { score: 9 },
      forensicReport: { findings: [] },
      extractedFields: { cf: 'RSSMRA80A01F205X' }, // NON cifrato
      status: 'UPLOADED',
    } });
    expect(isFieldEncrypted(args.data.rawText)).toBe(true);
    expect(isFieldEncrypted(args.data.validationResults)).toBe(true);
    expect(isFieldEncrypted(args.data.qualityDetails)).toBe(true);
    expect(isFieldEncrypted(args.data.forensicReport)).toBe(true);
    // extractedFields e status restano in chiaro
    expect(args.data.extractedFields).toEqual({ cf: 'RSSMRA80A01F205X' });
    expect(args.data.status).toBe('UPLOADED');
  });

  test('update con wrapper { set } per le stringhe', () => {
    const args = encryptArgs('update', { data: { rawText: { set: 'nuovo testo' } } });
    expect(args.data.rawText.set).toBeDefined();
    expect(isFieldEncrypted(args.data.rawText.set)).toBe(true);
    expect(decField(args.data.rawText.set, 'string')).toBe('nuovo testo');
  });

  test('createMany: cifra ogni elemento', () => {
    const args = encryptArgs('createMany', { data: [{ rawText: 'a' }, { rawText: 'b' }] });
    expect(args.data.every((d) => isFieldEncrypted(d.rawText))).toBe(true);
  });

  test('upsert: cifra create e update', () => {
    const args = encryptArgs('upsert', { create: { rawText: 'c' }, update: { rawText: 'u' } });
    expect(isFieldEncrypted(args.create.rawText)).toBe(true);
    expect(isFieldEncrypted(args.update.rawText)).toBe(true);
  });

  test('idempotente: un valore già cifrato non viene ri-cifrato', () => {
    const once = encryptArgs('create', { data: { rawText: 'x' } });
    const twice = encryptArgs('create', { data: { rawText: once.data.rawText } });
    expect(twice.data.rawText).toBe(once.data.rawText);
  });

  test('campi null/assenti non vengono toccati', () => {
    const args = encryptArgs('update', { data: { rawText: null, status: 'DONE' } });
    expect(args.data.rawText).toBeNull();
    expect(args.data.status).toBe('DONE');
  });
});

describe('fieldEncryption — decryptDeep (lettura)', () => {
  test('decifra una riga Document', () => {
    const row = {
      id: '1',
      rawText: encField('testo', 'string'),
      validationResults: encField({ ok: true }, 'json'),
      extractedFields: { cf: 'XXX' }, // in chiaro, resta
      status: 'DONE',
    };
    const out = decryptDeep(row);
    expect(out.rawText).toBe('testo');
    expect(out.validationResults).toEqual({ ok: true });
    expect(out.extractedFields).toEqual({ cf: 'XXX' });
  });

  test('decifra array e relazioni incluse annidate', () => {
    const result = [
      { id: 'a', document: { rawText: encField('annidato', 'string') } },
      { id: 'b', document: { rawText: encField('annidato2', 'string') } },
    ];
    const out = decryptDeep(result);
    expect(out[0].document.rawText).toBe('annidato');
    expect(out[1].document.rawText).toBe('annidato2');
  });

  test('passthrough su valori in chiaro (legacy) e null', () => {
    const row = { rawText: 'gia in chiaro', qualityDetails: { s: 1 } };
    const out = decryptDeep(row);
    expect(out.rawText).toBe('gia in chiaro');
    expect(out.qualityDetails).toEqual({ s: 1 });
    expect(decryptDeep(null)).toBeNull();
  });
});
