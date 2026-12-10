/**
 * Test della tamper-evidence dell'Audit Log (catena di hash). Progetto "unit", no DB.
 */
import crypto from 'crypto';
import {
  GENESIS, stableStringify, canonicalEntry, computeHash, verifyChain, signHead,
} from '../../src/services/auditChain.js';

/** Costruisce una catena valida da una lista di voci business. */
function buildChain(entries) {
  let prev = GENESIS;
  return entries.map((e, i) => {
    const hash = computeHash(e, prev);
    const row = { ...e, seq: i + 1, prevHash: prev, hash };
    prev = hash;
    return row;
  });
}

const baseEntries = [
  { timestamp: new Date('2026-06-01T10:00:00Z'), actorId: 'u1', actorRole: 'ADMIN', action: 'UPLOAD_DOCUMENT', resourceType: 'Document', resourceId: 'd1', oldValue: null, newValue: { name: 'a.pdf' }, ipAddress: '10.0.0.1', userAgent: 'jest', tenantSlug: 't' },
  { timestamp: new Date('2026-06-01T10:01:00Z'), actorId: 'u1', actorRole: 'ADMIN', action: 'DELETE_DOCUMENT', resourceType: 'Document', resourceId: 'd1', oldValue: { name: 'a.pdf' }, newValue: null, ipAddress: '10.0.0.1', userAgent: 'jest', tenantSlug: 't' },
  { timestamp: new Date('2026-06-01T10:02:00Z'), actorId: 'u2', actorRole: 'AUDITOR', action: 'VIEW_AUDIT_LOG', resourceType: 'AuditLog', resourceId: 'export', oldValue: null, newValue: { count: 5 }, ipAddress: '10.0.0.2', userAgent: 'jest', tenantSlug: 't' },
];

describe('auditChain — canonicalizzazione', () => {
  test('stableStringify ordina le chiavi (indipendente dall’ordine di inserimento)', () => {
    expect(stableStringify({ b: 1, a: 2 })).toBe(stableStringify({ a: 2, b: 1 }));
    expect(stableStringify(null)).toBe('');
    expect(stableStringify([{ y: 1, x: 2 }])).toBe('[{"x":2,"y":1}]');
  });

  test('canonicalEntry è deterministica e include prevHash', () => {
    const e = baseEntries[0];
    expect(canonicalEntry(e, 'PREV')).toBe(canonicalEntry({ ...e }, 'PREV'));
    expect(canonicalEntry(e, 'A')).not.toBe(canonicalEntry(e, 'B'));
  });
});

describe('auditChain — verifyChain', () => {
  test('catena valida → ok, count e head corretti', () => {
    const chain = buildChain(baseEntries);
    const r = verifyChain(chain);
    expect(r.ok).toBe(true);
    expect(r.count).toBe(3);
    expect(r.firstSeq).toBe(1);
    expect(r.lastSeq).toBe(3);
    expect(r.head).toBe(chain[2].hash);
  });

  test('ordine di input mescolato non importa (riordina per seq)', () => {
    const chain = buildChain(baseEntries);
    const shuffled = [chain[2], chain[0], chain[1]];
    expect(verifyChain(shuffled).ok).toBe(true);
  });

  test('manomissione di una voce → rilevata al suo seq', () => {
    const chain = buildChain(baseEntries);
    chain[1] = { ...chain[1], action: 'ALTERED' }; // hash non ricalcolato
    const r = verifyChain(chain);
    expect(r.ok).toBe(false);
    expect(r.brokenAtSeq).toBe(2);
    expect(r.reason).toMatch(/hash non corrisponde/);
  });

  test('linkage spezzato (prevHash errato) → rilevato', () => {
    const chain = buildChain(baseEntries);
    chain[2] = { ...chain[2], prevHash: GENESIS };
    const r = verifyChain(chain);
    expect(r.ok).toBe(false);
    expect(r.brokenAtSeq).toBe(3);
    expect(r.reason).toMatch(/prevHash/);
  });

  test('cancellazione di una voce centrale → rilevata', () => {
    const chain = buildChain(baseEntries);
    const r = verifyChain([chain[0], chain[2]]); // manca seq 2
    expect(r.ok).toBe(false);
  });

  test('righe pre-feature (hash null) ignorate; la catena parte dopo', () => {
    const chain = buildChain(baseEntries);
    const withLegacy = [
      { seq: 0, hash: null, prevHash: null, action: 'LEGACY' },
      ...chain.map((r) => ({ ...r, seq: r.seq + 10 })),
    ];
    const r = verifyChain(withLegacy);
    expect(r.ok).toBe(true);
    expect(r.count).toBe(3);
  });

  test('catena vuota → ok con count 0', () => {
    expect(verifyChain([])).toEqual(expect.objectContaining({ ok: true, count: 0, head: null }));
  });
});

describe('auditChain — signHead', () => {
  test('con KEK presente firma HMAC-SHA256 e verifica', () => {
    process.env.STORAGE_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
    const s = signHead('abc123', 5);
    expect(s.algo).toBe('HMAC-SHA256');
    const key = Buffer.from(process.env.STORAGE_ENCRYPTION_KEY, 'base64');
    const expected = crypto.createHmac('sha256', key).update('abc123:5').digest('hex');
    expect(s.signature).toBe(expected);
    delete process.env.STORAGE_ENCRYPTION_KEY;
  });

  test('senza KEK → solo head, nessuna firma', () => {
    delete process.env.STORAGE_ENCRYPTION_KEY;
    const s = signHead('abc123', 5);
    expect(s.algo).toBe('none');
    expect(s.signature).toBeNull();
  });
});
