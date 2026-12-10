import { getScalabilityIndexDDL } from '../../src/utils/scalabilityIndexes.js';

/**
 * SCALE-0 (v1.1) — regression del generatore DDL degli indici di scalabilità.
 * Pura, deterministica, nessuna dipendenza da DB.
 */
describe('getScalabilityIndexDDL', () => {
  const SCHEMA = 'tenant_demo';

  test('genera 4 statement: pg_trgm + 2 HNSW + 1 GIN trigram', () => {
    const ddl = getScalabilityIndexDDL(SCHEMA);
    expect(ddl).toHaveLength(4);
    expect(ddl.some((s) => /CREATE EXTENSION IF NOT EXISTS pg_trgm/.test(s))).toBe(true);
    expect(ddl.filter((s) => /USING hnsw/.test(s))).toHaveLength(2);
    expect(ddl.some((s) => /USING gin .*gin_trgm_ops/.test(s))).toBe(true);
  });

  test('default = non concurrent (build istantaneo su tabelle vuote)', () => {
    const ddl = getScalabilityIndexDDL(SCHEMA);
    expect(ddl.some((s) => s.includes('CONCURRENTLY'))).toBe(false);
  });

  test('concurrently:true → tutti i CREATE INDEX sono CONCURRENTLY (non l\'EXTENSION)', () => {
    const ddl = getScalabilityIndexDDL(SCHEMA, { concurrently: true });
    const createIndexes = ddl.filter((s) => s.startsWith('CREATE INDEX'));
    expect(createIndexes).toHaveLength(3);
    expect(createIndexes.every((s) => s.includes('CONCURRENTLY'))).toBe(true);
    // L'estensione non supporta CONCURRENTLY
    expect(ddl.find((s) => s.includes('EXTENSION'))).not.toContain('CONCURRENTLY');
  });

  test('tabelle schema-qualified sullo schema tenant', () => {
    const ddl = getScalabilityIndexDDL(SCHEMA);
    expect(ddl.some((s) => s.includes('"tenant_demo"."Document"'))).toBe(true);
    expect(ddl.some((s) => s.includes('"tenant_demo"."DocumentChunk"'))).toBe(true);
  });

  test('usa gli opclass qualificati in public (vector + trgm)', () => {
    const ddl = getScalabilityIndexDDL(SCHEMA);
    expect(ddl.some((s) => s.includes('public.vector_cosine_ops'))).toBe(true);
    expect(ddl.some((s) => s.includes('public.gin_trgm_ops'))).toBe(true);
  });

  test('idempotenza: ogni statement ha IF NOT EXISTS', () => {
    for (const stmt of getScalabilityIndexDDL(SCHEMA, { concurrently: true })) {
      expect(stmt).toMatch(/IF NOT EXISTS/);
    }
  });

  // Hardening: il nome schema viene interpolato → niente injection.
  test.each([
    'bad; DROP TABLE "Document"',
    'a-b',
    'tenant demo',
    '"; SELECT 1; --',
    '',
  ])('rifiuta nome schema non valido: %p', (bad) => {
    expect(() => getScalabilityIndexDDL(bad)).toThrow(/Invalid schema name/);
  });

  test('accetta nomi schema validi (alfanumerici + underscore)', () => {
    expect(() => getScalabilityIndexDDL('tenant_comune_milano_01')).not.toThrow();
  });
});
