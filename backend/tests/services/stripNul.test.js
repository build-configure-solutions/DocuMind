/**
 * Test di stripNul: Postgres rifiuta U+0000 in text/jsonb (errore 22021 su upload di
 * alcuni PDF). Progetto "unit", no DB.
 */
import { stripNul, stripNulArgs } from '../../src/utils/stripNul.js';
import { withFieldEncryption } from '../../src/middleware/fieldEncryption.js';

describe('stripNul', () => {
  test('rimuove NUL da una stringa', () => {
    expect(stripNul('ab\u0000c\u0000')).toBe('abc');
  });

  test('stessa referenza se non c\'è nulla da pulire', () => {
    const data = { a: 'x', b: [1, 'y'], c: { d: 'z' } };
    expect(stripNul(data)).toBe(data);
  });

  test('pulisce in profondità oggetti e array senza mutare l\'originale', () => {
    const data = { rawText: 'te\u0000sto', forensicReport: { producer: 'Acme\u0000', list: ['a\u0000', 2] } };
    const out = stripNul(data);
    expect(out).toEqual({ rawText: 'testo', forensicReport: { producer: 'Acme', list: ['a', 2] } });
    expect(data.rawText).toBe('te\u0000sto');
  });

  test('lascia invariati Date, Buffer, null e numeri', () => {
    const d = new Date();
    const b = Buffer.from([0, 1]);
    const out = stripNul({ d, b, n: null, k: 3 });
    expect(out.d).toBe(d);
    expect(out.b).toBe(b);
    expect(out.n).toBeNull();
    expect(out.k).toBe(3);
  });
});

describe('stripNulArgs', () => {
  test('create/update → data', () => {
    expect(stripNulArgs('create', { data: { rawText: 'a\u0000b' } }).data.rawText).toBe('ab');
    expect(stripNulArgs('update', { where: { id: '1' }, data: { rawText: { set: 'x\u0000' } } }).data.rawText.set).toBe('x');
  });

  test('createMany con array', () => {
    const out = stripNulArgs('createMany', { data: [{ message: 'm\u0000' }, { message: 'ok' }] });
    expect(out.data.map(r => r.message)).toEqual(['m', 'ok']);
  });

  test('upsert → create e update', () => {
    const out = stripNulArgs('upsert', { where: { id: '1' }, create: { a: '\u0000x' }, update: { a: 'y\u0000' } });
    expect(out.create.a).toBe('x');
    expect(out.update.a).toBe('y');
  });
});

describe('estensione Prisma', () => {
  test('pulisce i dati prima della query su qualsiasi modello', async () => {
    let hook;
    const fakeClient = { $extends: (ext) => { hook = ext.query.$allModels.$allOperations; return {}; } };
    withFieldEncryption(fakeClient);
    let seen;
    await hook({
      model: 'ProcessingLog', operation: 'create',
      args: { data: { message: 'errore\u0000' } },
      query: async (a) => { seen = a; return {}; },
    });
    expect(seen.data.message).toBe('errore');
  });
});
