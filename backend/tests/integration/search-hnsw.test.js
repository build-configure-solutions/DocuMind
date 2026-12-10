import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { v4 as uuidv4 } from 'uuid';
import pgvector from 'pgvector/pg';
import { dropSchema } from '../helpers/dropSchema.js';

/**
 * SCALE-0 (v1.1) — Integrazione: gli indici di scalabilità creati da
 * `createTenantSchema()` esistono e la ricerca vettoriale/keyword è corretta.
 *
 * I vettori sono iniettati deterministicamente (no chiamate all'API embeddings),
 * così il test è hermetico: verifica l'ordinamento coseno (recall/correttezza), non
 * la qualità di un modello. La verifica di recall/latency a volume realistico è un
 * load-test separato (vedi BACKLOG_SCALABILITY.md §C).
 *
 * Richiede un Postgres con pgvector >= 0.5 (HNSW). Gira nel project "integration"
 * (`npm run test:integration`), che carica il .env reale.
 */

const DIM = 1536;

/** Vettore DIM-dim con valori "caldi" in posizioni date (resto 0). */
function vec(hot) {
  const v = new Array(DIM).fill(0);
  for (const [i, val] of hot) v[i] = val;
  return v;
}

describe('SCALE-0 — HNSW + pg_trgm indexes (integration)', () => {
  let tenant;
  let client;
  let pool;
  let userId;

  beforeAll(async () => {
    const id = uuidv4().substring(0, 8);
    tenant = await systemPrisma.tenant.create({
      data: {
        slug: `test-hnsw-${id}`,
        nome: 'Test HNSW',
        dbSchema: `tenant_test_hnsw_${id}`,
      },
    });

    // createTenantSchema ora crea anche gli indici HNSW + trgm (SCALE-0)
    await tenantManager.createTenantSchema(tenant.slug, tenant.dbSchema);

    const res = await tenantManager.getTenantClient(tenant.slug);
    client = res.prisma;
    pool = res.pool;

    const user = await client.user.create({
      data: { username: `u-${id}`, displayName: 'Tester' },
    });
    userId = user.id;
  }, 120000);

  afterAll(async () => {
    if (tenant) {
      await dropSchema(systemPrisma, tenant.dbSchema);
      await systemPrisma.tenant.delete({ where: { id: tenant.id } }).catch(() => {});
    }
    if (client) await client.$disconnect().catch(() => {});
    if (pool) await pool.end().catch(() => {});
    await systemPrisma.$disconnect().catch(() => {});
  });

  /** Crea un Document e ne setta l'embedding via SQL raw (come embeddingService). */
  async function createDocWithEmbedding(name, embedding, rawText = null) {
    const doc = await client.document.create({
      data: {
        filename: name,
        originalName: name,
        mimeType: 'application/pdf',
        fileSize: 1,
        filePath: `/tmp/${name}`,
        uploadedById: userId,
        rawText,
      },
    });
    await pool.query('UPDATE "Document" SET embedding = $1 WHERE id = $2', [
      pgvector.toSql(embedding),
      doc.id,
    ]);
    return doc.id;
  }

  it('createTenantSchema ha creato gli indici HNSW e GIN trigram', async () => {
    const { rows } = await pool.query(
      `SELECT indexname FROM pg_indexes WHERE schemaname = $1`,
      [tenant.dbSchema]
    );
    const names = rows.map((r) => r.indexname);
    expect(names).toContain('Document_embedding_hnsw');
    expect(names).toContain('DocumentChunk_embedding_hnsw');
    expect(names).toContain('Document_rawText_trgm');
  });

  it('la ricerca coseno ordina correttamente i vicini (recall)', async () => {
    const exactId = await createDocWithEmbedding('exact.pdf', vec([[0, 1]]));        // sim 1.0
    const nearId = await createDocWithEmbedding('near.pdf', vec([[0, 1], [1, 0.15]])); // sim ~0.99
    const farId = await createDocWithEmbedding('far.pdf', vec([[5, 1]]));            // sim 0

    const query = pgvector.toSql(vec([[0, 1]]));
    const { rows } = await pool.query(
      `SELECT id, 1 - (embedding <=> $1) AS similarity
         FROM "Document"
        WHERE embedding IS NOT NULL
        ORDER BY embedding <=> $1
        LIMIT 3`,
      [query]
    );

    expect(rows).toHaveLength(3);
    // Il match esatto è primo, l'ortogonale è ultimo
    expect(rows[0].id).toBe(exactId);
    expect(rows[2].id).toBe(farId);
    // Ordine di similarità monotono decrescente
    const sims = rows.map((r) => Number(r.similarity));
    expect(sims[0]).toBeGreaterThan(sims[1]);
    expect(sims[1]).toBeGreaterThan(sims[2]);
    expect(sims[0]).toBeCloseTo(1, 5);
    // near prima di far
    expect(rows[1].id).toBe(nearId);
  });

  it('la keyword search ILIKE substring funziona con l\'indice trigram', async () => {
    await createDocWithEmbedding('kw.pdf', vec([[10, 1]]), 'Fattura elettronica numero 12345');

    // Stessa forma della query in embeddingService._searchKeyword (substring, case-insensitive)
    const { rows } = await pool.query(
      `SELECT id FROM "Document" WHERE "rawText" ILIKE $1`,
      ['%fattur%']
    );
    expect(rows.length).toBeGreaterThanOrEqual(1);
  });
});
