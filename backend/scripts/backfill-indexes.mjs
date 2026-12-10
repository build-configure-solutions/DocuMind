/**
 * SCALE-0 (v1.1) — Backfill degli indici di scalabilità su TUTTI gli schema tenant esistenti.
 *
 *   node scripts/backfill-indexes.mjs
 *
 * - Idempotente: `IF NOT EXISTS` su ogni statement → ri-eseguibile senza effetti.
 * - Non bloccante: `CREATE INDEX CONCURRENTLY` → non locka le scritture sui tenant grandi.
 * - Best-effort: un errore su un tenant non interrompe gli altri (exit code 1 se almeno uno fallisce).
 *
 * Eseguito automaticamente all'avvio in ON_PREMISE_MODE (vedi scripts/migrate.sh),
 * oppure manualmente con `npm run db:backfill-indexes`.
 *
 * Richiede DATABASE_URL nell'ambiente (o un .env alla root del progetto).
 */

import { PrismaClient } from '@prisma/client/system/index.js';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Carica .env dalla root del progetto se presente (stesso pattern di migrate-tenants.mjs).
const envPath = path.resolve(__dirname, '../../.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const idx = trimmed.indexOf('=');
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
        if (!process.env[key]) process.env[key] = val;
      }
    }
  }
}

/**
 * DDL degli indici di scalabilità per uno schema tenant.
 *
 * IMPORTANTE — copia AUTOCONTENUTA di `src/utils/scalabilityIndexes.js`: NON importare da
 * `src/` qui. Nell'immagine on-prem (bytenode) `src/` è bundlato in `dist/` e NON è
 * presente a runtime, mentre questo script gira as-is da `scripts/`. Tenere in sync.
 */
function getScalabilityIndexDDL(dbSchema, { concurrently = false } = {}) {
  if (!/^[a-zA-Z0-9_]+$/.test(dbSchema)) {
    throw new Error(`Invalid schema name: "${dbSchema}"`);
  }
  const C = concurrently ? 'CONCURRENTLY ' : '';
  const tbl = (name) => `"${dbSchema}"."${name}"`;
  return [
    `CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA public;`,
    `CREATE INDEX ${C}IF NOT EXISTS "Document_embedding_hnsw" ` +
      `ON ${tbl('Document')} USING hnsw (embedding public.vector_cosine_ops) ` +
      `WITH (m = 16, ef_construction = 64);`,
    `CREATE INDEX ${C}IF NOT EXISTS "DocumentChunk_embedding_hnsw" ` +
      `ON ${tbl('DocumentChunk')} USING hnsw (embedding public.vector_cosine_ops) ` +
      `WITH (m = 16, ef_construction = 64);`,
    `CREATE INDEX ${C}IF NOT EXISTS "Document_rawText_trgm" ` +
      `ON ${tbl('Document')} USING gin ("rawText" public.gin_trgm_ops);`,
  ];
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('[backfill-indexes] DATABASE_URL mancante. Abort.');
    process.exit(1);
  }

  const systemPrisma = new PrismaClient();
  let tenants;
  try {
    tenants = await systemPrisma.tenant.findMany({ where: { isActive: true } });
  } finally {
    await systemPrisma.$disconnect();
  }

  console.log(`[backfill-indexes] ${tenants.length} tenant attivi da processare.`);

  for (const tenant of tenants) {
    const { slug, dbSchema } = tenant;
    const url = new URL(process.env.DATABASE_URL);
    url.searchParams.set('schema', dbSchema);

    const client = new pg.Client({ connectionString: url.toString() });
    try {
      await client.connect();
      // search_path con public: gli opclass (vector_cosine_ops, gin_trgm_ops) vivono in public.
      await client.query(`SET search_path TO "${dbSchema}", public`);
      console.log(`\n[${slug}] schema "${dbSchema}" — creazione indici…`);

      // CONCURRENTLY non può girare dentro una transazione: pg.Client è autocommit
      // finché non si apre un BEGIN esplicito, quindi ogni query() è sicura.
      for (const stmt of getScalabilityIndexDDL(dbSchema, { concurrently: true })) {
        const label = stmt.replace(/\s+/g, ' ').slice(0, 72);
        try {
          await client.query(stmt);
          console.log(`[${slug}]   ✓ ${label}`);
        } catch (err) {
          // Nota: un CONCURRENTLY interrotto può lasciare un indice INVALID con lo stesso
          // nome → la riesecuzione lo salta (IF NOT EXISTS). In tal caso fare DROP e ritentare.
          console.warn(`[${slug}]   ⚠ ${label} → ${err.message}`);
          process.exitCode = 1;
        }
      }
      console.log(`[${slug}] ✓ Completato`);
    } catch (err) {
      console.error(`[${slug}] ✗ Fallito: ${err.message}`);
      process.exitCode = 1;
    } finally {
      await client.end().catch(() => {});
    }
  }

  console.log('\n[backfill-indexes] Fine.');
}

main().catch((err) => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
