/**
 * Migrazione 2.1 — ComplianceControl.category (singola) → categories (lista).
 *
 * Per ogni schema tenant attivo:
 *   1. `prisma db push` (additivo: aggiunge la colonna `categories String[]`, default []).
 *   2. UPDATE: popola `categories` dal vecchio `category` (NULL → [] = tutte le tipologie).
 * Idempotente (l'UPDATE tocca solo i controlli con `categories` ancora vuoto).
 *
 * Uso:  node scripts/migrate-compliance-categories.mjs
 * Richiede DATABASE_URL (o .env nella root del progetto).
 */
import { PrismaClient } from '@prisma/client/system/index.js';
import { exec } from 'child_process';
import util from 'util';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import pg from 'pg';

const execAsync = util.promisify(exec);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Carica .env dalla root del progetto (come migrate-tenants.mjs)
const envPath = path.resolve(__dirname, '../../.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const t = line.trim();
    if (t && !t.startsWith('#')) {
      const i = t.indexOf('=');
      if (i > 0) {
        const k = t.slice(0, i).trim();
        const v = t.slice(i + 1).trim().replace(/^["']|["']$/g, '');
        if (!process.env[k]) process.env[k] = v;
      }
    }
  }
}

const schemaPath = path.resolve(__dirname, '../prisma/schema_tenant.prisma');

async function main() {
  const systemPrisma = new PrismaClient();
  let tenants;
  try {
    tenants = await systemPrisma.tenant.findMany({ where: { isActive: true } });
  } finally {
    await systemPrisma.$disconnect();
  }
  console.log(`Trovati ${tenants.length} tenant attivi.`);

  for (const { slug, dbSchema } of tenants) {
    if (!/^[a-zA-Z0-9_]+$/.test(dbSchema)) { console.warn(`[${slug}] schema non valido, skip`); continue; }
    const url = new URL(process.env.DATABASE_URL);
    url.searchParams.set('schema', dbSchema);
    const dbUrl = url.toString();

    console.log(`\n[${slug}] db push (additivo) su "${dbSchema}"...`);
    try {
      const { stderr } = await execAsync(
        `npx prisma db push --schema="${schemaPath}" --skip-generate`,
        { env: { ...process.env, DATABASE_URL: dbUrl } }
      );
      if (stderr && !/already in sync/i.test(stderr)) console.error(stderr.trim());
    } catch (err) {
      console.error(`[${slug}] ✗ db push fallito: ${err.message}`);
      process.exitCode = 1;
      continue;
    }

    console.log(`[${slug}] migro category → categories...`);
    const client = new pg.Client({ connectionString: dbUrl });
    try {
      await client.connect();
      await client.query(`SET search_path TO "${dbSchema}"`);
      const res = await client.query(`
        UPDATE "ComplianceControl"
        SET "categories" = CASE WHEN "category" IS NOT NULL THEN ARRAY["category"] ELSE '{}'::text[] END
        WHERE "categories" = '{}'::text[] AND "category" IS NOT NULL
      `);
      console.log(`[${slug}] ✓ ${res.rowCount} controlli migrati`);
    } catch (err) {
      // Tabella assente (tenant senza compliance) o già migrato → non bloccante
      if (!/does not exist/i.test(err.message)) console.warn(`[${slug}] warning: ${err.message}`);
    } finally {
      await client.end().catch(() => {});
    }
  }
  console.log('\nMigrazione compliance categories completata.');
}

main().catch((err) => { console.error('Fatal:', err.message); process.exit(1); });
