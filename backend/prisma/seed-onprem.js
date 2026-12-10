/**
 * Seed dedicato all'ambiente On-Premise (senza dipendenze src/).
 * Eseguito automaticamente da migrate.sh quando ON_PREMISE_MODE=true.
 *
 * Responsabilità:
 *   1. Upsert dell'utenza SuperAdmin di sistema (systemadmin)
 *   2. Bootstrap del tenant "template_library" (donor di template starter)
 *      - crea il record Tenant nel system schema (se non esiste)
 *      - provisione lo schema fisico (CREATE SCHEMA + prisma db push)
 *      - inserisce/aggiorna i template starter bundlati
 *
 * Importante: in produzione questo file viene compilato in V8 bytecode
 * (dist/seed-onprem.jsc) tramite build-onprem.js. I template starter
 * vivono SOLO dentro il bytecode, mai in chiaro nell'immagine Docker.
 */
import { PrismaClient as SystemClient } from '@prisma/client/system/index.js';
import { PrismaClient as TenantClient } from '@prisma/client/tenant/index.js';
import bcrypt from 'bcryptjs';
import { exec } from 'child_process';
import util from 'util';
import path from 'path';
import { fileURLToPath } from 'url';

// Bundle dei template starter — popolato dal vendor via Step 0 del vendor tool.
// In dev/locale se l'export non è mai stato eseguito, fallback ad array vuoto.
// L'import viene risolto da esbuild a build time (file inline nel bytecode).
// Per evitare top-level await (incompatibile con format CJS), spostiamo il try
// dentro main() ma usiamo import STATICO con re-export trasparente.
let STARTER_TEMPLATES = [];
let STARTER_TEMPLATES_METADATA = { count: 0, sourceSlug: null, generatedAt: null };

const execAsync = util.promisify(exec);

// Costanti del tenant donor on-prem
const STARTER_TENANT_SLUG = 'template_library';
const STARTER_TENANT_NOME = 'Template Library';
const STARTER_TENANT_DB_SCHEMA = 'tenant_template_library';

const systemPrisma = new SystemClient();

/** Sanitizza il nome dello schema per evitare SQL injection (allowlist) */
function safeSchema(name) {
  if (!/^[a-zA-Z0-9_]+$/.test(name)) throw new Error(`Schema name non valido: "${name}"`);
  return name;
}

/**
 * Crea lo schema fisico per il tenant donor + applica la struttura Prisma.
 * Logica analoga a tenantManager.createTenantSchema(), ma standalone (no src/).
 */
async function provisionStarterSchema() {
  const schema = safeSchema(STARTER_TENANT_DB_SCHEMA);

  // 1. Estensione pgvector nel public schema (richiesta dal type "public.vector")
  await systemPrisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector SCHEMA public;`);
  // 2. CREATE SCHEMA idempotente
  await systemPrisma.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${schema}";`);

  // 3. prisma db push per creare le tabelle (additive, sicuro)
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set('schema', schema);
  const dbUrl = url.toString();

  // Risoluzione path schema_tenant.prisma compatibile sia con dev (file system) sia con bytecode (cwd=/app)
  let schemaPath;
  try {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    schemaPath = path.resolve(__dirname, 'schema_tenant.prisma');
  } catch (_) {
    schemaPath = path.resolve(process.cwd(), 'prisma/schema_tenant.prisma');
  }

  console.log(`[seed-onprem] Eseguo prisma db push su schema "${schema}"...`);
  await execAsync(`npx prisma db push --schema="${schemaPath}" --skip-generate`, {
    env: { ...process.env, DATABASE_URL: dbUrl },
  });

  // 4. Trigger di immutabilità su AuditLog (allineato a tenantManager)
  await systemPrisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION "${schema}".audit_log_immutable()
    RETURNS TRIGGER LANGUAGE plpgsql AS $$
    BEGIN
      RAISE EXCEPTION 'AuditLog è immutabile (riga id: %)', OLD.id;
    END;
    $$;
  `);
  await systemPrisma.$executeRawUnsafe(`
    DROP TRIGGER IF EXISTS trg_auditlog_immutable ON "${schema}"."AuditLog";
  `);
  await systemPrisma.$executeRawUnsafe(`
    CREATE TRIGGER trg_auditlog_immutable
      BEFORE UPDATE OR DELETE ON "${schema}"."AuditLog"
      FOR EACH ROW EXECUTE FUNCTION "${schema}".audit_log_immutable();
  `);
}

/**
 * Inserisce/aggiorna i template starter nel tenant template_library.
 * Upsert by (name, category): se esiste già un template con stesso nome+categoria,
 * viene AGGIORNATO (allinea il donor a una nuova release vendor). Altrimenti viene CREATO.
 */
async function seedStarterTemplates() {
  if (STARTER_TEMPLATES.length === 0) {
    console.log('[seed-onprem] Nessun template starter da inserire (bundle vuoto).');
    return;
  }

  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set('schema', STARTER_TENANT_DB_SCHEMA);
  const tenantPrisma = new TenantClient({ datasources: { db: { url: url.toString() } } });

  try {
    let created = 0;
    let updated = 0;
    for (const tpl of STARTER_TEMPLATES) {
      // Cerca un template esistente con stesso name + category (donor è single-set)
      const existing = await tenantPrisma.documentTemplate.findFirst({
        where: { name: tpl.name, category: tpl.category },
      });
      if (existing) {
        await tenantPrisma.documentTemplate.update({
          where: { id: existing.id },
          data: {
            description:        tpl.description ?? null,
            extractionSchema:   tpl.extractionSchema,
            validationRules:    tpl.validationRules,
            promptTemplate:     tpl.promptTemplate ?? '',
            businessRules:      tpl.businessRules ?? null,
            isAutoGenerated:    tpl.isAutoGenerated ?? false,
            isActive:           tpl.isActive ?? true,
            extractionStrategy: tpl.extractionStrategy ?? 'AUTO',
            // NB: NON tocchiamo deletedAt / deletedById per preservare eventuali soft-delete
          },
        });
        updated++;
      } else {
        await tenantPrisma.documentTemplate.create({
          data: {
            name:               tpl.name,
            category:           tpl.category,
            description:        tpl.description ?? null,
            extractionSchema:   tpl.extractionSchema,
            validationRules:    tpl.validationRules,
            promptTemplate:     tpl.promptTemplate ?? '',
            businessRules:      tpl.businessRules ?? null,
            isAutoGenerated:    tpl.isAutoGenerated ?? false,
            isActive:           tpl.isActive ?? true,
            extractionStrategy: tpl.extractionStrategy ?? 'AUTO',
          },
        });
        created++;
      }
    }
    console.log(`[seed-onprem] Template starter applicati: ${created} creati, ${updated} aggiornati (totale bundle: ${STARTER_TEMPLATES.length})`);
  } finally {
    await tenantPrisma.$disconnect();
  }
}

/**
 * Applica il brand di default del pacchetto (generato dal vendor-tool) al primo avvio.
 * Upsert in systemSettings (BRANDING_CONFIG) SOLO se assente: un override runtime
 * impostato dal cliente dal pannello SuperAdmin NON viene mai sovrascritto.
 */
async function seedDefaultBranding() {
  let BRANDING_DEFAULT = null;
  try {
    const mod = await import('../seed/branding.default.js');
    BRANDING_DEFAULT = mod.BRANDING_DEFAULT || null;
  } catch (_) {
    return; // nessun bundle di branding
  }
  if (!BRANDING_DEFAULT) return;

  const existing = await systemPrisma.systemSettings.findUnique({ where: { key: 'BRANDING_CONFIG' } });
  if (existing) {
    console.log('[seed-onprem] BRANDING_CONFIG già presente — brand di pacchetto non riapplicato (override preservato).');
    return;
  }
  await systemPrisma.systemSettings.create({
    data: { key: 'BRANDING_CONFIG', value: { ...BRANDING_DEFAULT, updatedAt: new Date().toISOString() } },
  });
  console.log('[seed-onprem] Brand di default del pacchetto applicato.');
}

async function main() {
  console.log('[seed-onprem] Avvio seed On-Premise...');

  // ── 0. Carica il bundle dei template starter (async, no top-level await) ─
  try {
    const mod = await import('../seed/starter-templates.data.js');
    STARTER_TEMPLATES = mod.STARTER_TEMPLATES || [];
    STARTER_TEMPLATES_METADATA = mod.STARTER_TEMPLATES_METADATA || STARTER_TEMPLATES_METADATA;
  } catch (_) {
    console.warn('[seed-onprem] Bundle starter-templates.data.js non trovato — il tenant template_library verrà creato vuoto.');
  }

  // ── 1. SuperAdmin systemadmin ─────────────────────────────────────────────
  const hashed = await bcrypt.hash('admin_documind_2026!', 10);
  await systemPrisma.superAdmin.upsert({
    where: { username: 'systemadmin' },
    // update: {} → non sovrascrive se già esiste (preserva password cambiata)
    update: {},
    create: {
      username: 'systemadmin',
      passwordHash: hashed,
      mustChangePassword: true,
    },
  });
  console.log('[seed-onprem] SuperAdmin "systemadmin" pronto (password change obbligatorio al primo login)');

  // ── 2. Tenant donor "template_library" ────────────────────────────────────
  if (STARTER_TEMPLATES_METADATA.count > 0) {
    console.log(`[seed-onprem] Bundle starter caricato: ${STARTER_TEMPLATES_METADATA.count} template (generato il ${STARTER_TEMPLATES_METADATA.generatedAt})`);
  }

  const existingTenant = await systemPrisma.tenant.findUnique({
    where: { slug: STARTER_TENANT_SLUG },
  });

  if (!existingTenant) {
    console.log(`[seed-onprem] Provisioning tenant donor "${STARTER_TENANT_SLUG}"...`);
    await systemPrisma.tenant.create({
      data: {
        slug:     STARTER_TENANT_SLUG,
        nome:     STARTER_TENANT_NOME,
        tipo:     'sistema',
        dbSchema: STARTER_TENANT_DB_SCHEMA,
        isActive: true,
        metadata: { reservedSystemTenant: true },
      },
    });
    await provisionStarterSchema();
    console.log(`[seed-onprem] Tenant "${STARTER_TENANT_SLUG}" creato e schema provisionato.`);
  } else {
    console.log(`[seed-onprem] Tenant "${STARTER_TENANT_SLUG}" già esistente — aggiornamento template starter in corso.`);
    // Anche su tenant esistente, ci assicuriamo che lo schema sia allineato all'ultima
    // versione di schema_tenant.prisma (caso di upgrade di release con nuove colonne).
    await provisionStarterSchema();
  }

  // ── 3. Seed dei template starter nel tenant donor ─────────────────────────
  await seedStarterTemplates();

  // ── 4. Brand di default del pacchetto (se impostato dal vendor-tool) ───────
  await seedDefaultBranding();

  console.log('[seed-onprem] Seed completato.');
}

main()
  .catch((e) => {
    console.error('[seed-onprem] ERRORE:', e);
    process.exit(1);
  })
  .finally(async () => {
    await systemPrisma.$disconnect();
  });
