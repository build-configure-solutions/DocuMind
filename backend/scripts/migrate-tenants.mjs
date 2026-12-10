/**
 * Migrate all active tenant schemas to the latest schema_tenant.prisma definition.
 * Run with: node scripts/migrate-tenants.mjs
 *
 * Requires DATABASE_URL in environment (or .env file at project root).
 */

import { PrismaClient } from '@prisma/client/system/index.js';
import { exec } from 'child_process';
import util from 'util';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import pg from 'pg';

const execAsync = util.promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from project root if present
const envPath = path.resolve(__dirname, '../../.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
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

const schemaPath = path.resolve(__dirname, '../prisma/schema_tenant.prisma');

async function main() {
  const systemPrisma = new PrismaClient();

  let tenants;
  try {
    tenants = await systemPrisma.tenant.findMany({ where: { isActive: true } });
  } finally {
    await systemPrisma.$disconnect();
  }

  console.log(`Found ${tenants.length} active tenant(s).`);

  for (const tenant of tenants) {
    const { slug, dbSchema } = tenant;
    const url = new URL(process.env.DATABASE_URL);
    url.searchParams.set('schema', dbSchema);
    const dbUrl = url.toString();

    console.log(`\n[${slug}] Pre-migrating ReviewStatus data in "${dbSchema}"...`);
    try {
      const client = new pg.Client({ connectionString: dbUrl });
      await client.connect();

      // Safe pre-migration: convert old enum values to new ones using TEXT cast
      // so that prisma db push can safely drop/recreate the enum.
      await client.query(`SET search_path TO "${dbSchema}"`);
      // Drop default first so PostgreSQL can convert the enum without casting issues
      await client.query(`
        ALTER TABLE "Document"
          ALTER COLUMN "reviewStatus" DROP DEFAULT;
      `);
      await client.query(`
        ALTER TABLE "Document"
          ALTER COLUMN "reviewStatus" TYPE TEXT USING "reviewStatus"::TEXT;
      `);
      await client.query(`
        UPDATE "Document" SET "reviewStatus" = 'UNDER_REVIEW'
          WHERE "reviewStatus" = 'NEEDS_REVIEW';
        UPDATE "Document" SET "reviewStatus" = 'APPROVED'
          WHERE "reviewStatus" IN ('REVIEWED', 'INDUSTRIALIZATION_READY');
        UPDATE "Document" SET "reviewStatus" = 'UNDER_EVALUATION'
          WHERE "reviewStatus" = 'NONE';
      `);
      await client.end();
      console.log(`[${slug}] ✓ ReviewStatus data migrated`);
    } catch (err) {
      // If column is already TEXT or enum already updated, this is safe to ignore
      if (!err.message.includes('does not exist') && !err.message.includes('already')) {
        console.warn(`[${slug}] Pre-migration warning: ${err.message}`);
      }
    }

    console.log(`[${slug}] Pushing schema to "${dbSchema}"...`);
    try {
      const { stdout, stderr } = await execAsync(
        `npx prisma db push --schema="${schemaPath}" --accept-data-loss`,
        { env: { ...process.env, DATABASE_URL: dbUrl } }
      );
      if (stdout) console.log(stdout.trim());
      if (stderr) console.error(stderr.trim());
      console.log(`[${slug}] ✓ Done`);
    } catch (err) {
      console.error(`[${slug}] ✗ Failed: ${err.message}`);
      process.exitCode = 1;
    }
  }
}

main().catch(err => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
