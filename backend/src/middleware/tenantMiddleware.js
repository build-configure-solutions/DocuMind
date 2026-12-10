import { tenantManager } from '../services/tenantManager.js';
import { tenantContext } from '../context.js';

export async function resolveTenant(req, res, next) {
  const tenantSlug = req.headers['x-tenant-slug'] || req.params.tenantSlug;

  if (req.originalUrl.startsWith('/api/superadmin')) {
    return next();
  }

  // SuperAdmin login: /api/auth/login senza tenant slug → bypass con slug 'system'
  if (!tenantSlug && req.originalUrl === '/api/auth/login') {
    req.tenantSlug = 'system';
    return next();
  }

  if (!tenantSlug) {
    return res.status(400).json({ error: 'Tenant specification missing (header x-tenant-slug)' });
  }

  // System/SuperAdmin bypass for login
  if (tenantSlug === 'system') {
    req.tenantSlug = 'system';
    return next();
  }

  try {
    const { prisma, pool, readPrisma, readPool } = await tenantManager.getTenantClient(tenantSlug);

    // Inject into request for convenience in specific controllers
    req.prisma = prisma;
    req.pool = pool;
    // Fase 5: client/pool read-only (replica se attiva, altrimenti = primary).
    req.readPrisma = readPrisma;
    req.readPool = readPool;
    req.tenantSlug = tenantSlug;

    // Run all subsequent middleware and business logic inside the context
    tenantContext.run({ prisma, pool, readPrisma, readPool, tenantSlug }, () => {
      next();
    });
  } catch (err) {
    console.error(`Tenant connection error: ${err.message}`);
    return res.status(404).json({ error: 'Tenant not found or inactive' });
  }
}

/**
 * Ri-entra nel contesto tenant DOPO un body-parser che può spezzare la catena async.
 *
 * `resolveTenant` avvolge tutta la richiesta in `tenantContext.run()`, ma **multer** legge
 * il body dal socket `req` (creato da Node PRIMA di qualunque middleware, quindi fuori dal
 * contesto ALS): quando il body arriva in più letture asincrone il callback di completamento
 * di multer prosegue senza lo store, e il proxy `prisma` lancia "accessed outside of Tenant
 * Context" — in modo intermittente, a seconda del timing/dimensione del body.
 *
 * `req.prisma`/`req.pool`/… sono proprietà sull'oggetto `req` (impostate da resolveTenant) e
 * sopravvivono SEMPRE a multer → le usiamo per ricostruire lo stesso store. Va inserito subito
 * dopo `upload.*(...)` e prima dell'handler. No-op per system/superadmin.
 */
export function rebindTenantContext(req, res, next) {
  if (!req.prisma || !req.tenantSlug || req.tenantSlug === 'system') return next();
  tenantContext.run(
    { prisma: req.prisma, pool: req.pool, readPrisma: req.readPrisma, readPool: req.readPool, tenantSlug: req.tenantSlug },
    () => next(),
  );
}
