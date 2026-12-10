/**
 * Test della sorgente unica delle migrazioni tenant additive (no DB: si valida il DDL).
 */
import { TENANT_MIGRATIONS } from '../../src/services/tenantMigrations.js';

describe('tenantMigrations — DDL additivo e idempotente', () => {
  test('contiene le migrazioni note', () => {
    const names = TENANT_MIGRATIONS.map((m) => m.name);
    expect(names).toEqual(expect.arrayContaining(['audit-chain', 'document-signed']));
  });

  test('ogni DDL è idempotente (IF NOT EXISTS) e qualifica lo schema', () => {
    for (const m of TENANT_MIGRATIONS) {
      const stmts = m.ddl('tenant_demo');
      expect(stmts.length).toBeGreaterThan(0);
      for (const s of stmts) {
        expect(s).toMatch(/IF NOT EXISTS/i);
        expect(s).toContain('"tenant_demo"');
        // additivo: ADD COLUMN, CREATE INDEX/TABLE o ADD VALUE enum (mai DROP/ALTER COLUMN TYPE)
        expect(s).toMatch(/ADD COLUMN IF NOT EXISTS|CREATE (UNIQUE )?INDEX IF NOT EXISTS|CREATE TABLE IF NOT EXISTS|ADD VALUE IF NOT EXISTS/i);
        expect(s).not.toMatch(/\bDROP\b|ALTER COLUMN .* TYPE/i);
      }
    }
  });

  test('document-signed aggiunge le colonne firma; audit-chain le colonne catena', () => {
    const signed = TENANT_MIGRATIONS.find((m) => m.name === 'document-signed').ddl('s').join(' ');
    expect(signed).toContain('"signedBlobUrl"');
    expect(signed).toContain('"signedAt"');
    expect(signed).toContain('"signedById"');
    const audit = TENANT_MIGRATIONS.find((m) => m.name === 'audit-chain').ddl('s').join(' ');
    expect(audit).toMatch(/seq BIGSERIAL/);
    expect(audit).toContain('"prevHash"');
    expect(audit).toContain('"hash"');
  });
});

describe('tenantMigrations — document-processed-at', () => {
  test('DDL: colonna e indice; backfill idempotente solo sui documenti già elaborati', () => {
    const m = TENANT_MIGRATIONS.find((x) => x.name === 'document-processed-at');
    expect(m).toBeDefined();
    expect(m.table).toBe('Document');
    const ddl = m.ddl('tenant_x').join('\n');
    expect(ddl).toContain('ADD COLUMN IF NOT EXISTS "processedAt"');
    expect(ddl).toContain('CREATE INDEX IF NOT EXISTS "Document_processedAt_idx"');
    const bf = m.backfill('tenant_x').join('\n');
    expect(bf).toMatch(/WHERE d\."processedAt" IS NULL AND d\.status IN \('COMPLETED', 'FAILED'\)/);
    expect(bf).toContain('"tenant_x"."ProcessingLog"');
  });

  test('ogni backfill tocca solo righe non ancora valorizzate (idempotente)', () => {
    for (const m of TENANT_MIGRATIONS.filter((x) => x.backfill)) {
      for (const stmt of m.backfill('tenant_demo')) {
        expect(stmt).toMatch(/^\s*UPDATE/i);
        expect(stmt).toMatch(/IS NULL/i);
        expect(stmt).toContain('"tenant_demo"');
      }
    }
  });
});
