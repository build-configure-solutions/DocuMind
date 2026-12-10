/**
 * Migration firma digitale (signedBlobUrl/signedAt/signedById) sugli schemi tenant esistenti.
 * Wrapper di src/services/tenantMigrations.js (sorgente unica del DDL). Idempotente.
 *
 * Uso:  node scripts/migrate-document-signed.mjs [--dry-run]
 * (richiede DATABASE_URL nell'ambiente; es. node --env-file=../.env ...)
 */
import { runTenantMigrations } from '../src/services/tenantMigrations.js';

runTenantMigrations({ only: 'document-signed', dryRun: process.argv.includes('--dry-run') })
  .then((r) => console.log('Fatto:', JSON.stringify(r)))
  .catch((e) => { console.error(e.message); process.exit(1); });
