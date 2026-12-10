/**
 * Routing letture su read-replica (Fase 5R-A).
 *
 * Valida il MECCANISMO senza una replica fisica: si imposta REPLICA_DATABASE_URL = stesso
 * DB di test, così `readPrisma`/`readPool` sono client DISTINTI ma sullo stesso dato →
 * parità verificabile. Coperture:
 *  - con REPLICA attiva: getTenantClient espone readPrisma/readPool distinti dal primary;
 *  - readPrisma/readPool leggono i dati scritti dal primary (parità, stesso DB);
 *  - getCostSummary (instradato su readPrisma) vede una scrittura del primary;
 *  - senza REPLICA_DATABASE_URL: readPrisma === prisma, readPool === pool (fallback).
 *
 * Richiede: Postgres con pgvector (DATABASE_URL). Redis non serve.
 */
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

const { systemPrisma, prisma, readPrisma, readPool } = await import('../../src/config/database.js');
const { tenantManager } = await import('../../src/services/tenantManager.js');
const { tenantContext } = await import('../../src/context.js');
const { CostManager } = await import('../../src/services/costManager.js');
import { dropSchema } from '../helpers/dropSchema.js';

const PRIMARY_URL = process.env.DATABASE_URL;
let tReplica;   // tenant con REPLICA attiva
let tFallback;  // tenant senza REPLICA

beforeAll(async () => {
  const s1 = uuidv4().substring(0, 8);
  process.env.REPLICA_DATABASE_URL = PRIMARY_URL; // "replica" = stesso DB → parità
  tReplica = await systemPrisma.tenant.create({
    data: { slug: `rr-on-${s1}`, nome: 'RR On', dbSchema: `tenant_rr_on_${s1}` },
  });
  await tenantManager.createTenantSchema(tReplica.slug, tReplica.dbSchema);
  // Scalda la cache CON replica attiva: getTenantClient congela lo stato env al primo miss.
  await tenantManager.getTenantClient(tReplica.slug);

  const s2 = uuidv4().substring(0, 8);
  delete process.env.REPLICA_DATABASE_URL; // questo tenant nasce SENZA replica
  tFallback = await systemPrisma.tenant.create({
    data: { slug: `rr-off-${s2}`, nome: 'RR Off', dbSchema: `tenant_rr_off_${s2}` },
  });
  await tenantManager.createTenantSchema(tFallback.slug, tFallback.dbSchema);
  // Scalda la cache SENZA replica → readPrisma/readPool === primary.
  await tenantManager.getTenantClient(tFallback.slug);

  // ripristina per i test che (ri)accedono al tenant con replica via cache
  process.env.REPLICA_DATABASE_URL = PRIMARY_URL;
}, 120000);

afterAll(async () => {
  delete process.env.REPLICA_DATABASE_URL;
  for (const t of [tReplica, tFallback]) {
    if (!t) continue;
    await dropSchema(systemPrisma, t.dbSchema);
    await systemPrisma.tenant.delete({ where: { id: t.id } }).catch(() => {});
  }
  await systemPrisma.$disconnect();
});

test('REPLICA attiva: readPrisma/readPool sono client distinti dal primary', async () => {
  const c = await tenantManager.getTenantClient(tReplica.slug);
  expect(c.readPrisma).toBeDefined();
  expect(c.readPool).toBeDefined();
  expect(c.readPrisma).not.toBe(c.prisma);
  expect(c.readPool).not.toBe(c.pool);
});

test('readPrisma e readPool leggono i dati scritti dal primary (parità)', async () => {
  const c = await tenantManager.getTenantClient(tReplica.slug);
  await tenantContext.run({ ...c, tenantSlug: tReplica.slug }, async () => {
    const u = await prisma.user.create({
      data: { username: `u-${uuidv4().substring(0, 6)}`, displayName: 'Read Routing', role: 'ADMIN' },
    });
    // lettura via Prisma replica
    const viaReadPrisma = await readPrisma.user.findUnique({ where: { id: u.id } });
    expect(viaReadPrisma?.id).toBe(u.id);
    // lettura via pool raw replica (search_path corretto)
    const r = await readPool.query('SELECT count(*)::int AS n FROM "User" WHERE id = $1', [u.id]);
    expect(r.rows[0].n).toBe(1);
  });
});

test('getCostSummary (instradato su readPrisma) vede una scrittura del primary', async () => {
  const c = await tenantManager.getTenantClient(tReplica.slug);
  const cm = new CostManager();
  await tenantContext.run({ ...c, tenantSlug: tReplica.slug }, async () => {
    await prisma.costRecord.create({
      data: {
        provider: 'mock', operation: 'extract', model: 'm',
        inputTokens: 10, outputTokens: 5, totalCost: 0.42,
      },
    });
    const summary = await cm.getCostSummary('30d');
    expect(summary.totalCost).toBeGreaterThanOrEqual(0.42);
    expect(summary.byProvider.mock).toBeGreaterThanOrEqual(0.42);
  });
});

test('senza REPLICA_DATABASE_URL: readPrisma/readPool ricadono sul primary', async () => {
  const c = await tenantManager.getTenantClient(tFallback.slug);
  expect(c.readPrisma).toBe(c.prisma);
  expect(c.readPool).toBe(c.pool);
});
