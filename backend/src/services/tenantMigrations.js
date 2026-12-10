/**
 * tenantMigrations.js — sorgente UNICA delle migrazioni additive degli schemi tenant.
 *
 * Solo DDL ADDITIVO e IDEMPOTENTE (ADD COLUMN IF NOT EXISTS / CREATE ... IF NOT EXISTS):
 * sicuro da rieseguire ad ogni boot. Risolve il gap "rebuild immagine → client Prisma
 * aggiornato ma DB indietro" (vedi RUN_TENANT_MIGRATIONS in index.js). Per cambi DISTRUTTIVI
 * usare manualmente scripts/migrate-tenants.mjs (prisma db push).
 *
 * Un advisory lock globale serializza l'esecuzione concorrente fra ruoli (api/worker/...).
 */
import pg from 'pg';
import { getLogger } from '../config/logger.js';

const log = getLogger('tenantMigrations');
const ADVISORY_KEY = 778899; // chiave costante del lock globale migrazioni

/**
 * Migrazioni note. Ogni voce: nome, tabella di guardia, DDL idempotente per uno schema e,
 * opzionale, `backfill`: UPDATE di dati eseguiti DOPO la DDL, che devono toccare solo righe
 * non ancora valorizzate (WHERE ... IS NULL) per restare idempotenti.
 */
export const TENANT_MIGRATIONS = [
  {
    name: 'audit-chain',
    table: 'AuditLog',
    ddl: (s) => [
      `ALTER TABLE "${s}"."AuditLog" ADD COLUMN IF NOT EXISTS seq BIGSERIAL`,
      `ALTER TABLE "${s}"."AuditLog" ADD COLUMN IF NOT EXISTS "prevHash" text`,
      `ALTER TABLE "${s}"."AuditLog" ADD COLUMN IF NOT EXISTS "hash" text`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "AuditLog_seq_key" ON "${s}"."AuditLog"(seq)`,
    ],
  },
  {
    name: 'document-signed',
    table: 'Document',
    ddl: (s) => [
      `ALTER TABLE "${s}"."Document" ADD COLUMN IF NOT EXISTS "signedBlobUrl" text`,
      `ALTER TABLE "${s}"."Document" ADD COLUMN IF NOT EXISTS "signedAt" timestamp(3)`,
      `ALTER TABLE "${s}"."Document" ADD COLUMN IF NOT EXISTS "signedById" text`,
    ],
  },
  {
    // Stop pipeline: stato CANCELLED nell'enum + flag di richiesta stop.
    // ALTER TYPE ADD VALUE è autocommit (gira fuori da transazione esplicita).
    name: 'document-cancellable',
    table: 'Document',
    ddl: (s) => [
      `ALTER TYPE "${s}"."DocumentStatus" ADD VALUE IF NOT EXISTS 'CANCELLED'`,
      `ALTER TABLE "${s}"."Document" ADD COLUMN IF NOT EXISTS "cancelRequestedAt" timestamp(3)`,
    ],
  },
  {
    // Tabella NUOVA (GRC-lite, N+3): table=null → si applica sempre (CREATE TABLE IF NOT
    // EXISTS). DDL verificato identico a quanto genera `prisma db push` per RiskEntry.
    name: 'risk-register',
    table: null,
    ddl: (s) => [
      `CREATE TABLE IF NOT EXISTS "${s}"."RiskEntry" (
        "id" TEXT NOT NULL,
        "code" TEXT,
        "title" TEXT NOT NULL,
        "description" TEXT,
        "area" TEXT,
        "probability" INTEGER NOT NULL DEFAULT 1,
        "impact" INTEGER NOT NULL DEFAULT 1,
        "resProbability" INTEGER,
        "resImpact" INTEGER,
        "controls" TEXT,
        "controlDocumentIds" TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
        "ownerId" TEXT,
        "status" TEXT NOT NULL DEFAULT 'OPEN',
        "reviewDate" TIMESTAMP(3),
        "createdById" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "RiskEntry_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE INDEX IF NOT EXISTS "RiskEntry_status_idx" ON "${s}"."RiskEntry"("status")`,
      `CREATE INDEX IF NOT EXISTS "RiskEntry_area_idx" ON "${s}"."RiskEntry"("area")`,
      `CREATE INDEX IF NOT EXISTS "RiskEntry_reviewDate_idx" ON "${s}"."RiskEntry"("reviewDate")`,
    ],
  },
  {
    // Documenti collegati come evidenza dei controlli (per RiskEntry già create da una
    // versione precedente; le nuove tabelle includono già la colonna).
    name: 'risk-control-docs',
    table: 'RiskEntry',
    ddl: (s) => [
      `ALTER TABLE "${s}"."RiskEntry" ADD COLUMN IF NOT EXISTS "controlDocumentIds" TEXT[] NOT NULL DEFAULT ARRAY[]::text[]`,
    ],
  },
  {
    // Open Space informale (Lotto B): tabella Area (auto-nidificabile) + Document.areaId.
    // Tabella NUOVA (table=null → si applica sempre, DDL IF NOT EXISTS). Integrità referenziale
    // gestita nel codice (nessuna FK, coerente col pattern additivo di RiskEntry).
    name: 'open-space-areas',
    table: null,
    ddl: (s) => [
      `CREATE TABLE IF NOT EXISTS "${s}"."Area" (
        "id" TEXT NOT NULL,
        "nome" TEXT NOT NULL,
        "descrizione" TEXT,
        "parentId" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL,
        CONSTRAINT "Area_pkey" PRIMARY KEY ("id")
      )`,
      `CREATE INDEX IF NOT EXISTS "Area_parentId_idx" ON "${s}"."Area"("parentId")`,
      `ALTER TABLE "${s}"."Document" ADD COLUMN IF NOT EXISTS "areaId" TEXT`,
      `CREATE INDEX IF NOT EXISTS "Document_areaId_idx" ON "${s}"."Document"("areaId")`,
    ],
  },
  {
    // Data di fine elaborazione (colonna "Elaborato il" del banco). Backfill idempotente dei
    // documenti già elaborati: ultimo ProcessingLog, altrimenti updatedAt.
    name: 'document-processed-at',
    table: 'Document',
    ddl: (s) => [
      `ALTER TABLE "${s}"."Document" ADD COLUMN IF NOT EXISTS "processedAt" timestamp(3)`,
      `CREATE INDEX IF NOT EXISTS "Document_processedAt_idx" ON "${s}"."Document"("processedAt")`,
    ],
    // Dati (non DDL): eseguito dopo la DDL, solo sulle righe ancora vuote → idempotente.
    backfill: (s) => [
      `UPDATE "${s}"."Document" d SET "processedAt" = COALESCE(
        (SELECT max(l."createdAt") FROM "${s}"."ProcessingLog" l WHERE l."documentId" = d.id), d."updatedAt")
       WHERE d."processedAt" IS NULL AND d.status IN ('COMPLETED', 'FAILED')`,
    ],
  },
];

/**
 * Applica le migrazioni additive a tutti gli schemi tenant_%.
 * @param {{dryRun?:boolean, only?:string, connectionString?:string}} [opts]
 * @returns {Promise<{schemas:number, schemasMigrated:number, statements:number, dryRun:boolean}>}
 */
export async function runTenantMigrations({ dryRun = false, only = null, connectionString = process.env.DATABASE_URL } = {}) {
  if (!connectionString) throw new Error('DATABASE_URL non impostata');
  const migrations = only ? TENANT_MIGRATIONS.filter((m) => m.name === only) : TENANT_MIGRATIONS;

  const c = new pg.Client({ connectionString });
  await c.connect();
  let locked = false;
  try {
    if (!dryRun) { await c.query('SELECT pg_advisory_lock($1)', [ADVISORY_KEY]); locked = true; }
    const { rows } = await c.query(
      "select schema_name from information_schema.schemata where schema_name like 'tenant_%' order by 1",
    );
    let schemasMigrated = 0;
    let statements = 0;
    for (const { schema_name } of rows) {
      let touched = false;
      for (const m of migrations) {
        // Guard solo per le migrazioni che ALTERano una tabella esistente; le migrazioni
        // "create table" (m.table null) si applicano sempre (la DDL è IF NOT EXISTS).
        if (m.table) {
          const has = await c.query(
            'select 1 from information_schema.tables where table_schema=$1 and table_name=$2',
            [schema_name, m.table],
          );
          if (!has.rowCount) continue;
        }
        for (const stmt of [...m.ddl(schema_name), ...(m.backfill ? m.backfill(schema_name) : [])]) {
          if (dryRun) log.info({ schema: schema_name, stmt }, 'dry-run'); else await c.query(stmt);
          statements++;
        }
        touched = true;
      }
      if (touched) schemasMigrated++;
    }
    const result = { schemas: rows.length, schemasMigrated, statements, dryRun };
    log.info(result, 'Migrazioni tenant additive applicate');
    return result;
  } finally {
    if (locked) { try { await c.query('SELECT pg_advisory_unlock($1)', [ADVISORY_KEY]); } catch { /* noop */ } }
    await c.end();
  }
}
