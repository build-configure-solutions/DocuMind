/**
 * SCALE-0 (v1.1) — DDL degli indici di scalabilità applicati a OGNI schema tenant.
 *
 * Perché qui e non in una migrazione Prisma:
 *   - Gli schema tenant sono provisionati via `prisma db push` su `schema_tenant.prisma`,
 *     NON via `prisma migrate`. `db push` NON crea indici sulle colonne
 *     `Unsupported("public.vector(1536)")` → vanno creati con SQL raw, esattamente
 *     come il trigger di immutabilità su AuditLog.
 *   - Due punti di applicazione:
 *       • nuovi tenant     → `tenantManager.createTenantSchema()`     (tabelle vuote)
 *       • tenant esistenti → `scripts/backfill-indexes.mjs`           (CONCURRENTLY)
 *
 * Effetti:
 *   - HNSW su `Document.embedding` e `DocumentChunk.embedding` → la ricerca semantica
 *     passa da sequential-scan O(n) a ANN (operatore coseno `<=>`).
 *   - GIN trigram su `Document.rawText` → accelera `ILIKE '%term%'` (keyword search)
 *     SENZA modificare le query: la semantica substring resta identica (UX invariata).
 *
 * Requisiti runtime: pgvector >= 0.5.0 (HNSW) e estensione `pg_trgm`, entrambe in `public`.
 * Tutti gli statement sono idempotenti (`IF NOT EXISTS`).
 *
 * @param {string} dbSchema  nome schema tenant (es. `tenant_comune_milano`)
 * @param {{ concurrently?: boolean }} [opts]
 *        `true` per tenant già popolati (build non bloccante su scritture);
 *        `false` (default) per tenant nuovi (tabelle vuote → istantaneo).
 * @returns {string[]} statement DDL nell'ordine di esecuzione
 */
export function getScalabilityIndexDDL(dbSchema, { concurrently = false } = {}) {
  // Hardening: il nome schema viene interpolato → deve essere un identificatore semplice.
  if (!/^[a-zA-Z0-9_]+$/.test(dbSchema)) {
    throw new Error(`Invalid schema name: "${dbSchema}"`);
  }

  const C = concurrently ? 'CONCURRENTLY ' : '';
  const tbl = (name) => `"${dbSchema}"."${name}"`;

  return [
    // pg_trgm globale in public: abilita gli operatori trigram per gli ILIKE indicizzati.
    `CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA public;`,

    // HNSW (cosine) su embedding documento e chunk — opclass dall'estensione vector (public).
    `CREATE INDEX ${C}IF NOT EXISTS "Document_embedding_hnsw" ` +
      `ON ${tbl('Document')} USING hnsw (embedding public.vector_cosine_ops) ` +
      `WITH (m = 16, ef_construction = 64);`,

    `CREATE INDEX ${C}IF NOT EXISTS "DocumentChunk_embedding_hnsw" ` +
      `ON ${tbl('DocumentChunk')} USING hnsw (embedding public.vector_cosine_ops) ` +
      `WITH (m = 16, ef_construction = 64);`,

    // GIN trigram su rawText: rende indicizzato l'ILIKE '%x%' della keyword search.
    `CREATE INDEX ${C}IF NOT EXISTS "Document_rawText_trgm" ` +
      `ON ${tbl('Document')} USING gin ("rawText" public.gin_trgm_ops);`,
  ];
}
