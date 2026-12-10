/**
 * Migrazione 3.1 — Analisi Forense Fase 1.
 *
 * Aggiunge a `Document` (per ogni schema tenant attivo) i campi:
 *   forensicStatus String?, forensicReport Json?, source String? (default 'manual').
 * Puramente additiva (nullable/default) → `prisma db push` per schema. Idempotente.
 *
 * Uso:  node scripts/migrate-forensic.mjs
 * Richiede DATABASE_URL (o .env nella root del progetto).
 */
import { PrismaClient } from '@prisma/client/system/index.js';
import { exec } from 'child_process';
import util from 'util';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const execAsync = util.promisify(exec);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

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

    console.log(`\n[${slug}] db push (additivo: campi forensi) su "${dbSchema}"...`);
    try {
      const { stderr } = await execAsync(
        `npx prisma db push --schema="${schemaPath}" --skip-generate`,
        { env: { ...process.env, DATABASE_URL: dbUrl } }
      );
      if (stderr && !/already in sync/i.test(stderr)) console.error(stderr.trim());
      console.log(`[${slug}] ✓`);
    } catch (err) {
      console.error(`[${slug}] ✗ db push fallito: ${err.message}`);
      process.exitCode = 1;
    }
  }
  console.log('\nMigrazione forense (Fase 1) completata.');
}

main().catch((err) => { console.error('Fatal:', err.message); process.exit(1); });
