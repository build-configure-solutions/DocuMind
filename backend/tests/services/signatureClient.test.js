/**
 * Test del client di firma (chiamata al microservizio /sign, /sign-config). Unit, no DB/rete:
 * fetch mockato. La correttezza della firma PAdES vera è validata col roundtrip pyHanko.
 */
import { jest, describe, test, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { signPdf, signConfig } from '../../src/services/forensic/signatureClient.js';

let tmp;
beforeAll(() => {
  tmp = path.join(os.tmpdir(), `sigtest-${Date.now()}.pdf`);
  fs.writeFileSync(tmp, Buffer.from('%PDF-1.4 test'));
});
afterAll(() => { try { fs.unlinkSync(tmp); } catch { /* noop */ } });
afterEach(() => { jest.restoreAllMocks(); delete global.fetch; });

describe('signatureClient.signPdf', () => {
  test('url mancante → ok:false', async () => {
    const r = await signPdf(tmp, {});
    expect(r.ok).toBe(false);
  });

  test('successo → ok:true + buffer del PDF firmato, chiama /sign', async () => {
    const signed = Buffer.from('%PDF-signed-bytes');
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => signed });
    const r = await signPdf(tmp, { url: 'http://verifier:8080', filename: 'doc.pdf', reason: 'Firma' });
    expect(r.ok).toBe(true);
    expect(Buffer.isBuffer(r.buffer)).toBe(true);
    expect(r.buffer.toString()).toBe('%PDF-signed-bytes');
    expect(global.fetch.mock.calls[0][0]).toMatch(/\/sign$/);
  });

  test('errore (503 cert mancante) → ok:false con messaggio', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({ error: 'cert mancante' }) });
    const r = await signPdf(tmp, { url: 'http://verifier:8080' });
    expect(r.ok).toBe(false);
    expect(r.status).toBe(503);
    expect(r.error).toMatch(/cert mancante/);
  });
});

describe('signatureClient.signConfig', () => {
  test('url mancante → configured:false', async () => {
    expect(await signConfig({})).toEqual({ configured: false });
  });

  test('ritorna lo stato dal microservizio', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ configured: true, tsa: false }) });
    expect(await signConfig({ url: 'http://verifier:8080' })).toEqual({ configured: true, tsa: false });
  });
});
