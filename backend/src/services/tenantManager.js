import { systemPrisma } from '../config/database.js';
import { PrismaClient as TenantClient } from '@prisma/client/tenant/index.js';
import pg from 'pg';
import pgvector from 'pgvector/pg';
import { exec } from 'child_process';
import util from 'util';
import path from 'path';
import { fileURLToPath } from 'url';
import { withSoftDelete } from '../middleware/softDelete.js';
import { withFieldEncryption } from '../middleware/fieldEncryption.js';
import { getScalabilityIndexDDL } from '../utils/scalabilityIndexes.js';

const execAsync = util.promisify(exec);
let __dirname = process.cwd();
try {
  if (typeof import.meta !== 'undefined' && import.meta.url) {
    __dirname = path.dirname(fileURLToPath(import.meta.url));
  } else if (typeof __dirname !== 'undefined') {
    // Keep __dirname
  }
} catch (e) {}

class TenantManager {
  constructor() {
    this.systemPrisma = systemPrisma;
    this.tenantClients = new Map();
    this.tenantPools = new Map();
    // Fase 5: client/pool read-only sulla replica (popolati solo se REPLICA_DATABASE_URL).
    this.tenantReadClients = new Map();
    this.tenantReadPools = new Map();
    // SCALE-5a: timestamp ultimo accesso per slug → eviction LRU dei client tenant.
    this.tenantLastAccess = new Map();
  }

  /**
   * Costruisce un client Prisma + pool pg per uno schema tenant su una base URL
   * (primary DATABASE_URL o REPLICA_DATABASE_URL). Stesso pattern per entrambi:
   * `?schema`, connection_limit=5, search_path + pgvector in on('connect').
   */
  _buildClientPool(baseUrl, dbSchema) {
    const url = new URL(baseUrl);
    url.searchParams.set('schema', dbSchema);
    url.searchParams.set('connection_limit', '5');
    url.searchParams.set('pool_timeout', '20');
    const dbUrl = url.toString();

    // Cifratura campi sensibili (esterna) sopra soft-delete: cifra in scrittura / decifra
    // in lettura in modo trasparente. Vale sia per il client primary sia per la replica.
    const client = withFieldEncryption(withSoftDelete(new TenantClient({ datasources: { db: { url: dbUrl } } })));

    const pool = new pg.Pool({
      connectionString: dbUrl,
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 20000,
    });
    pool.dbSchema = dbSchema;
    pool.on('connect', async (c) => {
      await c.query(`SET search_path TO "${dbSchema}", public`);
      await pgvector.registerTypes(c);
    });
    return { client, pool };
  }

  getSystemClient() {
    return this.systemPrisma;
  }

  /**
   * Seleziona il client tenant LRU da evictare quando la cache raggiunge
   * MAX_TENANT_CLIENTS. Restituisce lo slug SOLO se inattivo da almeno
   * TENANT_CLIENT_MIN_IDLE_MS: così non si evict mai un client "caldo" che potrebbe
   * avere query in volo (es. un job batch lungo, che rinfresca lastAccess ad ogni doc).
   * Se nessuno è abbastanza inattivo ritorna null → la cache supera temporaneamente il
   * cap (comportamento corretto: in quel momento servono davvero tutti i client).
   */
  _selectEvictableLRU() {
    // NB: default applicato solo se NaN (non con `|| default`, che tratterebbe 0 come unset:
    // MAX_TENANT_CLIENTS deve essere > 0, TENANT_CLIENT_MIN_IDLE_MS può essere 0 = aggressivo).
    const maxRaw = Number.parseInt(process.env.MAX_TENANT_CLIENTS ?? '', 10);
    const max = Number.isFinite(maxRaw) && maxRaw > 0 ? maxRaw : 50;
    if (this.tenantClients.size < max) return null;
    const idleRaw = Number.parseInt(process.env.TENANT_CLIENT_MIN_IDLE_MS ?? '', 10);
    const minIdleMs = Number.isFinite(idleRaw) && idleRaw >= 0 ? idleRaw : 60000;
    // tenantLastAccess è mantenuta in ordine di recency (re-inserita ad ogni accesso da
    // _touch): la PRIMA entry è il LRU. Robusto a parità di timestamp (risoluzione ms).
    const oldest = this.tenantLastAccess.entries().next();
    if (oldest.done) return null;
    const [lruSlug, lruTs] = oldest.value;
    return Date.now() - lruTs >= minIdleMs ? lruSlug : null;
  }

  /** Marca un tenant come usato adesso, spostandolo in coda all'ordine LRU. */
  _touch(tenantSlug) {
    this.tenantLastAccess.delete(tenantSlug);
    this.tenantLastAccess.set(tenantSlug, Date.now());
  }

  /**
   * Rimuove dalla cache e dismette client Prisma + pool pg di un tenant.
   * Cancella PRIMA dalle mappe (richieste nuove ricostruiscono un client fresco),
   * poi chiude le connessioni. Idempotente e best-effort.
   */
  async _evictTenantClient(tenantSlug) {
    const client = this.tenantClients.get(tenantSlug);
    const pool = this.tenantPools.get(tenantSlug);
    const readClient = this.tenantReadClients.get(tenantSlug);
    const readPool = this.tenantReadPools.get(tenantSlug);
    this.tenantClients.delete(tenantSlug);
    this.tenantPools.delete(tenantSlug);
    this.tenantReadClients.delete(tenantSlug);
    this.tenantReadPools.delete(tenantSlug);
    this.tenantLastAccess.delete(tenantSlug);
    if (client) await client.$disconnect().catch(() => {});
    if (pool) await pool.end().catch(() => {});
    // Chiude i client/pool replica (distinti dal primary solo se REPLICA_DATABASE_URL attiva).
    if (readClient && readClient !== client) await readClient.$disconnect().catch(() => {});
    if (readPool && readPool !== pool) await readPool.end().catch(() => {});
  }

  async getTenantClient(tenantSlug) {
    if (this.tenantClients.has(tenantSlug)) {
      this._touch(tenantSlug);
      const prisma = this.tenantClients.get(tenantSlug);
      const pool = this.tenantPools.get(tenantSlug);
      return {
        prisma,
        pool,
        readPrisma: this.tenantReadClients.get(tenantSlug) || prisma,
        readPool: this.tenantReadPools.get(tenantSlug) || pool,
      };
    }

    const tenant = await this.systemPrisma.tenant.findUnique({
      where: { slug: tenantSlug, isActive: true },
    });

    if (!tenant) {
      throw new Error(`Tenant '${tenantSlug}' not found or inactive.`);
    }

    // SCALE-5a: prima di aggiungere un nuovo client, se la cache è piena evict il LRU
    // inattivo (no-op se tutti caldi → la cache eccede temporaneamente il cap).
    const evictable = this._selectEvictableLRU();
    if (evictable) await this._evictTenantClient(evictable);

    const { dbSchema } = tenant;
    // Primary (DATABASE_URL). NB: il pool espone `dbSchema` ai consumatori raw
    // (embeddingService) che fanno `SET LOCAL search_path` PER-TRANSAZIONE — sicuro col
    // transaction pooling (PgBouncer). Vedi _buildClientPool.
    const { client, pool } = this._buildClientPool(process.env.DATABASE_URL, dbSchema);

    // Fase 5: client/pool read-only sulla REPLICA (se REPLICA_DATABASE_URL è impostata).
    // Assente → readPrisma/readPool ricadono sul primary → comportamento invariato.
    let readClient = client;
    let readPool = pool;
    if (process.env.REPLICA_DATABASE_URL) {
      const r = this._buildClientPool(process.env.REPLICA_DATABASE_URL, dbSchema);
      readClient = r.client;
      readPool = r.pool;
      this.tenantReadClients.set(tenantSlug, readClient);
      this.tenantReadPools.set(tenantSlug, readPool);
    }

    this.tenantClients.set(tenantSlug, client);
    this.tenantPools.set(tenantSlug, pool);
    this._touch(tenantSlug);

    return { prisma: client, pool, readPrisma: readClient, readPool };
  }
  
  async createTenantSchema(tenantSlug, dbSchema) {
    if (!/^[a-zA-Z0-9_]+$/.test(dbSchema)) {
      throw new Error("Invalid schema name");
    }

    // Assicura che l'estensione pgvector esista nello schema public PRIMA del db push
    // (il type "public.vector" è richiesto dallo schema tenant)
    // IF NOT EXISTS non protegge da due CREATE concorrenti (es. due tenant creati insieme):
    // il secondo fallisce con 23505 anche se l'estensione ora esiste → lo ignoriamo.
    try {
      await this.systemPrisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector SCHEMA public;`);
    } catch (e) {
      if (!String(e?.message || '').includes('23505')) throw e;
    }

    await this.systemPrisma.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${dbSchema}";`);
    
    const url = new URL(process.env.DATABASE_URL);
    url.searchParams.set('schema', dbSchema);
    const dbUrl = url.toString();
    
    // Costruisce la directory assoluta
    const schemaPath = process.env.ON_PREMISE_MODE === 'true'
      ? path.resolve(process.cwd(), 'prisma/schema_tenant.prisma')
      : path.resolve(__dirname, '../../prisma/schema_tenant.prisma');
    
    try {
      // db push senza --accept-data-loss: sicuro per nuovi schema (solo additive).
      // Per aggiornamenti distruttivi usare una migrazione esplicita.
      await execAsync(`npx prisma db push --schema="${schemaPath}"`, {
        env: { ...process.env, DATABASE_URL: dbUrl }
      });
    } catch (err) {
      console.error(`Failed to push schema for ${tenantSlug}: ${err.message}`);
      throw new Error(`DB Provisioning failed: ${err.message}`);
    }

    // SCALE-0 (v1.1): indici di scalabilità (HNSW + pg_trgm). `prisma db push` non li
    // crea (colonne Unsupported(vector)) → applicati via SQL raw come il trigger AuditLog.
    // Tabelle nuove (vuote) → build istantaneo, niente CONCURRENTLY.
    for (const stmt of getScalabilityIndexDDL(dbSchema, { concurrently: false })) {
      await this.systemPrisma.$executeRawUnsafe(stmt);
    }

    // Sprint 2.2: applica il trigger di immutabilità su AuditLog
    // (non esprimibile in Prisma schema — va creato esplicitamente dopo ogni db push)
    await this.systemPrisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION "${dbSchema}".audit_log_immutable()
      RETURNS TRIGGER LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'AuditLog è immutabile: UPDATE e DELETE non sono permessi (riga id: %)', OLD.id;
      END;
      $$;
    `);
    await this.systemPrisma.$executeRawUnsafe(`
      DROP TRIGGER IF EXISTS trg_auditlog_immutable ON "${dbSchema}"."AuditLog";
    `);
    await this.systemPrisma.$executeRawUnsafe(`
      CREATE TRIGGER trg_auditlog_immutable
        BEFORE UPDATE OR DELETE ON "${dbSchema}"."AuditLog"
        FOR EACH ROW EXECUTE FUNCTION "${dbSchema}".audit_log_immutable();
    `);
  }

  /**
   * Rename a tenant's PostgreSQL schema (e.g. when normalizing to tenant_<slug>).
   * Updates the cached client so subsequent requests use the new schema.
   */
  async renameTenantSchema(tenantSlug, oldSchema, newSchema) {
    if (oldSchema === newSchema) return;
    if (!/^[a-zA-Z0-9_]+$/.test(newSchema)) throw new Error(`Invalid target schema name: "${newSchema}"`);
    console.log(`[TenantManager] Renaming schema "${oldSchema}" → "${newSchema}" for tenant "${tenantSlug}"…`);
    await this.systemPrisma.$executeRawUnsafe(`ALTER SCHEMA "${oldSchema}" RENAME TO "${newSchema}"`);
    // Evict cached client — it embeds the old schema in its connection URL
    // (_evictTenantClient chiude anche il pool pg, non solo il client Prisma)
    if (this.tenantClients.has(tenantSlug)) {
      await this._evictTenantClient(tenantSlug);
    }
    console.log(`[TenantManager] Schema renamed successfully.`);
  }

  /**
   * Drop a tenant's physical DB schema (irreversible).
   * Called on hard-delete of a tenant from the SuperAdmin console.
   * @param {string} tenantSlug - used only for logging
   * @param {string} dbSchema   - the postgres schema name to drop
   */
  async dropTenantSchema(tenantSlug, dbSchema) {
    if (!dbSchema || !/^[a-zA-Z0-9_]+$/.test(dbSchema)) {
      throw new Error(`Invalid or missing schema name for tenant '${tenantSlug}'`);
    }
    console.log(`[TenantManager] Dropping schema "${dbSchema}" for tenant "${tenantSlug}"…`);
    await this.systemPrisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${dbSchema}" CASCADE;`);
    console.log(`[TenantManager] Schema "${dbSchema}" dropped successfully.`);
  }
}

export const tenantManager = new TenantManager();
