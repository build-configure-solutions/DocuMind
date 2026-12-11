import { Router } from 'express';
import { systemPrisma } from '../config/database.js';
import { tenantManager } from '../services/tenantManager.js';
import { authenticate } from '../middleware/auth.js';
import { getBranding, saveBranding, resetBranding } from '../services/brandingService.js';
import { assertTenantQuota } from '../services/licenseQuota.js';
import { getDomainConfig, saveDomainConfig } from '../services/systemConfig.js';
import { getModelCatalog, saveModelCatalog } from '../services/modelCatalog.js';
import { getGlobalStepDefaults, saveGlobalStepDefaults } from '../services/stepDefaults.js';
import { getCurrencySettings, setUsdEurRate, convertCosts, currencyInfo } from '../services/currencySettings.js';
import { getLocaleProfile, starterTemplatesRecommended } from '../config/locale.js';
import {
  simulateCosts, queryBaselineAggregates, mergeAggregates, emptyAggregates, buildBaseline,
  LLM_PHASES, pricingInCurrency, ocrEnginesInCurrency,
} from '../services/costSimulator.js';
import bcrypt from 'bcryptjs';

const router = Router();

// ── Auth guard ────────────────────────────────────────────────────────────────
// Tutti gli endpoint superadmin richiedono almeno SUPER_ADMIN o SUPER_AUDITOR.
// Le route di sola lettura sono accessibili ad entrambi i ruoli.
// Le route di modifica usano il middleware `requireFullAdmin` definito sotto.
router.use(authenticate);
router.use((req, res, next) => {
  const role = req.user?.role;
  if (role !== 'SUPER_ADMIN' && role !== 'SUPER_AUDITOR') {
    return res.status(403).json({ error: 'Super Admin privileges required' });
  }
  next();
});

// Middleware per le route che richiedono SUPER_ADMIN completo (niente SUPER_AUDITOR)
function requireFullAdmin(req, res, next) {
  if (req.user?.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Full Super Admin role required for this operation' });
  }
  next();
}

// ── Tenant donor (template_library) ──────────────────────────────────────────
// Slug riservato del tenant che contiene i template starter bundlati dal vendor.
// Protetto da delete/rename/disattivazione e nascosto dalla lista di default.
const STARTER_TENANT_SLUG = 'template_library';

/** Restituisce 403 se l'operazione tenta di modificare il tenant donor. */
async function guardStarterTenant(tenantId, action = 'modificare') {
  const tenant = await systemPrisma.tenant.findUnique({
    where: { id: tenantId },
    select: { slug: true, nome: true },
  });
  if (!tenant) return { ok: false, status: 404, error: 'Tenant non trovato' };
  if (tenant.slug === STARTER_TENANT_SLUG) {
    return {
      ok: false,
      status: 403,
      error: `Il tenant di sistema "${STARTER_TENANT_SLUG}" è riservato: non è possibile ${action}.`,
    };
  }
  return { ok: true, tenant };
}
// ─────────────────────────────────────────────────────────────────────────────

// POST /api/superadmin/change-password
// Cambio password obbligatorio al primo login (mustChangePassword=true) o volontario.
// Richiede: currentPassword, newPassword (min 12 chars).
router.post('/change-password', requireFullAdmin, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'currentPassword e newPassword sono obbligatori' });
    }
    if (newPassword.length < 12) {
      return res.status(400).json({ error: 'La nuova password deve essere di almeno 12 caratteri' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ error: 'La nuova password non può essere uguale a quella attuale' });
    }

    // NB: il JWT payload usa la chiave `userId` (mapping fatto da generateToken in auth.js),
    // non `id`. Altri endpoint del progetto usano lo stesso pattern.
    const admin = await systemPrisma.superAdmin.findUnique({ where: { id: req.user.userId } });
    if (!admin) return res.status(404).json({ error: 'Utente non trovato' });

    const valid = await bcrypt.compare(currentPassword, admin.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Password attuale non corretta' });

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await systemPrisma.superAdmin.update({
      where: { id: admin.id },
      data: { passwordHash, mustChangePassword: false },
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// GET /api/superadmin/tenants
// Query params:
//   ?includeSystem=true  → include il tenant donor "template_library" (default: nascosto)
router.get('/tenants', async (req, res, next) => {
  try {
    const includeSystem = req.query.includeSystem === 'true';
    const where = includeSystem ? {} : { slug: { not: STARTER_TENANT_SLUG } };
    const tenants = await systemPrisma.tenant.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });
    res.json(tenants);
  } catch (err) {
    next(err);
  }
});

// POST /api/superadmin/tenants
// Body: { slug, nome, tipo, codiceFiscale?, dbSchema, includeStarterTemplates? }
//   includeStarterTemplates: se true (opt-in dall'UI), dopo il provisioning
//     copia automaticamente tutti i template dal donor "template_library"
//     usando mode='skip' (safe default).
router.post('/tenants', requireFullAdmin, async (req, res, next) => {
  let createdTenant = null;
  try {
    const { slug, nome, tipo, codiceFiscale, dbSchema, includeStarterTemplates = false } = req.body;

    // Rifiuta esplicitamente la creazione manuale del donor
    if (slug === STARTER_TENANT_SLUG) {
      return res.status(403).json({
        error: `Lo slug "${STARTER_TENANT_SLUG}" è riservato al tenant di sistema creato dal seed iniziale.`,
      });
    }

    // Create logical tenant first.
    // BL-005: enforcement del limite `maxTenants` della licenza on-prem. Conteggio + create
    // in transazione Serializable per evitare la race a cavallo del limite (due create
    // concorrenti che lo superano insieme → una delle due fallisce in serializzazione).
    createdTenant = await systemPrisma.$transaction(async (tx) => {
      await assertTenantQuota(tx);
      return tx.tenant.create({
        data: { slug, nome, tipo, codiceFiscale: codiceFiscale || null, dbSchema }
      });
    }, { isolationLevel: 'Serializable' });

    // Provision physical schema
    console.log(`[SuperAdmin] Provisioning schema "${dbSchema}" for tenant "${slug}"…`);
    await tenantManager.createTenantSchema(slug, dbSchema);

    // Opt-in: copia template starter dal donor (mode=skip per sicurezza)
    let starterTemplatesResult = null;
    if (includeStarterTemplates === true) {
      try {
        const donor = await systemPrisma.tenant.findUnique({ where: { slug: STARTER_TENANT_SLUG } });
        if (!donor) {
          console.warn(`[SuperAdmin] includeStarterTemplates=true ma tenant donor "${STARTER_TENANT_SLUG}" non trovato — skip.`);
          starterTemplatesResult = { applied: false, reason: 'donor non trovato' };
        } else {
          const { prisma: donorPrisma } = await tenantManager.getTenantClient(STARTER_TENANT_SLUG);
          const sourceTemplates = await donorPrisma.documentTemplate.findMany({
            where: { deletedAt: null, isActive: true },
          });
          const sanitized = sourceTemplates.map(sanitizeTemplateForCopy);
          let created = 0, errors = 0;
          for (const tpl of sanitized) {
            const r = await applyTemplateToTenant(slug, tpl, 'skip');
            if (r.status === 'created') created++;
            else if (r.status === 'error') errors++;
          }
          starterTemplatesResult = { applied: true, totalSource: sanitized.length, created, errors };
          console.log(`[SuperAdmin] Starter templates applicati a "${slug}": ${created} creati, ${errors} errori (totale donor: ${sanitized.length})`);
        }
      } catch (e) {
        console.error(`[SuperAdmin] Errore applicazione starter templates a "${slug}":`, e.message);
        starterTemplatesResult = { applied: false, error: e.message };
      }
    }

    res.json({ ...createdTenant, starterTemplatesResult });
  } catch (err) {
    // BL-005: limite licenza raggiunto → 403 esplicito (la tx non ha creato alcun record)
    if (err.code === 'LICENSE_LIMIT_REACHED') {
      return res.status(403).json({
        error: 'LICENSE_LIMIT_REACHED',
        detail: 'maxTenants',
        current: err.current,
        limit: err.limit,
        message: err.message,
      });
    }
    // Cleanup if schema provisioning failed but logical record was created
    if (createdTenant) {
      console.error(`[SuperAdmin] Provisioning failed for ${createdTenant.slug}, rolling back logical record…`);
      await systemPrisma.tenant.delete({ where: { id: createdTenant.id } }).catch(() => {});
    }
    next(err);
  }
});

// PATCH /api/superadmin/tenants/:id — update tenant metadata + auto-rename schema from slug
router.patch('/tenants/:id', requireFullAdmin, async (req, res, next) => {
  try {
    const { nome, tipo, codiceFiscale } = req.body;
    if (!nome || !nome.trim()) return res.status(400).json({ error: 'Il nome è obbligatorio' });

    const guard = await guardStarterTenant(req.params.id, 'rinominare o modificare');
    if (!guard.ok) return res.status(guard.status).json({ error: guard.error });

    const tenant = await systemPrisma.tenant.findUnique({ where: { id: req.params.id } });
    if (!tenant) return res.status(404).json({ error: 'Tenant non trovato' });

    // Derive canonical schema name from slug (immutable identifier)
    const newSchema = 'tenant_' + tenant.slug.replace(/-/g, '_').replace(/[^a-z0-9_]/gi, '');
    const schemaChanged = tenant.dbSchema !== newSchema;

    if (schemaChanged) {
      await tenantManager.renameTenantSchema(tenant.slug, tenant.dbSchema, newSchema);
    }

    const updated = await systemPrisma.tenant.update({
      where: { id: req.params.id },
      data: {
        nome: nome.trim(),
        ...(tipo !== undefined && { tipo }),
        ...(codiceFiscale !== undefined && { codiceFiscale: codiceFiscale || null }),
        ...(schemaChanged && { dbSchema: newSchema }),
      },
    });
    res.json({ ...updated, schemaRenamed: schemaChanged, newSchema: schemaChanged ? newSchema : undefined });
  } catch (err) { next(err); }
});

// PATCH /api/superadmin/tenants/:id/toggle — activate/deactivate tenant
router.patch('/tenants/:id/toggle', requireFullAdmin, async (req, res, next) => {
  try {
    const guard = await guardStarterTenant(req.params.id, 'attivare/disattivare');
    if (!guard.ok) return res.status(guard.status).json({ error: guard.error });

    const tenant = await systemPrisma.tenant.findUnique({ where: { id: req.params.id } });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });
    
    const updated = await systemPrisma.tenant.update({
      where: { id: req.params.id },
      data: { isActive: !tenant.isActive }
    });

    // If deactivating, evict cached client to force re-check on next request
    if (!updated.isActive && tenantManager.tenantClients.has(tenant.slug)) {
      const client = tenantManager.tenantClients.get(tenant.slug);
      await client.$disconnect().catch(() => {});
      tenantManager.tenantClients.delete(tenant.slug);
      tenantManager.tenantPools.delete(tenant.slug);
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// GET /api/superadmin/tenants/:slug/users — list users for a tenant
router.get('/tenants/:slug/users', async (req, res, next) => {
  try {
    const { prisma } = await tenantManager.getTenantClient(req.params.slug);
    const users = await prisma.user.findMany({
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        role: true,
        lastLogin: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(users);
  } catch (err) {
    next(err);
  }
});

// POST /api/superadmin/tenants/:slug/users — create user for a tenant
router.post('/tenants/:slug/users', requireFullAdmin, async (req, res, next) => {
  try {
    const { username, password, displayName, email, role } = req.body;

    if (!username || !password || !displayName) {
      return res.status(400).json({ error: 'username, password, and displayName are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const validRoles = ['ADMIN', 'AUDITOR', 'REVIEWER', 'USER'];
    if (role && !validRoles.includes(role)) {
      return res.status(400).json({ error: `Invalid role. Must be one of: ${validRoles.join(', ')}` });
    }

    const { prisma } = await tenantManager.getTenantClient(req.params.slug);

    // Check if user already exists
    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
      return res.status(409).json({ error: `User '${username}' already exists in this tenant` });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        username,
        displayName,
        email: email || null,
        passwordHash,
        role: role || 'USER',
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        role: true,
        createdAt: true,
      }
    });

    res.status(201).json(user);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/superadmin/tenants/:slug/users/:userId — delete user from a tenant
router.delete('/tenants/:slug/users/:userId', requireFullAdmin, async (req, res, next) => {
  try {
    const { prisma } = await tenantManager.getTenantClient(req.params.slug);
    await prisma.user.delete({ where: { id: req.params.userId } });
    res.json({ success: true });
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'User not found' });
    }
    next(err);
  }
});
// PATCH /api/superadmin/tenants/:slug/users/:userId/password — reset user password
router.patch('/tenants/:slug/users/:userId/password', requireFullAdmin, async (req, res, next) => {
  try {
    const { password } = req.body;
    if (!password || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const { prisma } = await tenantManager.getTenantClient(req.params.slug);
    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.update({
      where: { id: req.params.userId },
      data: { passwordHash },
    });
    res.json({ success: true });
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'User not found' });
    }
    next(err);
  }
});

// PATCH /api/superadmin/tenants/:slug/users/:userId — update user metadata (role, department, etc.)
router.patch('/tenants/:slug/users/:userId', requireFullAdmin, async (req, res, next) => {
  try {
    const { role, displayName, email, canViewAllDocuments, dipartimentoId, progettoId } = req.body;
    const validRoles = ['ADMIN', 'AUDITOR', 'REVIEWER', 'USER'];
    if (role && !validRoles.includes(role)) {
      return res.status(400).json({ error: `Invalid role. Must be one of: ${validRoles.join(', ')}` });
    }
    if (['USER', 'REVIEWER'].includes(role) && dipartimentoId === null) {
      return res.status(400).json({ error: 'USER and REVIEWER roles require a Dipartimento assignment' });
    }

    const { prisma } = await tenantManager.getTenantClient(req.params.slug);
    const updated = await prisma.user.update({
      where: { id: req.params.userId },
      data: {
        ...(role && { role }),
        ...(displayName && { displayName }),
        ...(email !== undefined && { email }),
        ...(canViewAllDocuments !== undefined && { canViewAllDocuments }),
        ...(dipartimentoId !== undefined && { dipartimentoId: dipartimentoId || null }),
        ...(progettoId !== undefined && { progettoId: progettoId || null }),
      },
      select: { id: true, username: true, displayName: true, email: true, role: true, canViewAllDocuments: true, dipartimentoId: true, progettoId: true },
    });
    res.json(updated);
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'User not found' });
    }
    next(err);
  }
});

// PATCH /api/superadmin/tenants/:id/archive — soft-archive a tenant
router.patch('/tenants/:id/archive', requireFullAdmin, async (req, res, next) => {
  try {
    const guard = await guardStarterTenant(req.params.id, 'archiviare');
    if (!guard.ok) return res.status(guard.status).json({ error: guard.error });

    const tenant = await systemPrisma.tenant.findUnique({ where: { id: req.params.id } });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const updated = await systemPrisma.tenant.update({
      where: { id: req.params.id },
      data: { 
        isActive: false, 
        metadata: { 
          ...(typeof tenant.metadata === 'object' ? tenant.metadata : {}), 
          archivedAt: new Date().toISOString() 
        } 
      },
    });

    // Evict cached client
    if (tenantManager.tenantClients.has(tenant.slug)) {
      const client = tenantManager.tenantClients.get(tenant.slug);
      await client.$disconnect().catch(() => {});
      tenantManager.tenantClients.delete(tenant.slug);
      tenantManager.tenantPools?.delete(tenant.slug);
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/superadmin/tenants/:id/restore — restore an archived tenant
router.patch('/tenants/:id/restore', requireFullAdmin, async (req, res, next) => {
  try {
    const tenant = await systemPrisma.tenant.findUnique({ where: { id: req.params.id } });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const meta = (typeof tenant.metadata === 'object' && tenant.metadata) ? { ...tenant.metadata } : {};
    delete meta.archivedAt;

    const updated = await systemPrisma.tenant.update({
      where: { id: req.params.id },
      data: { isActive: true, metadata: meta },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/superadmin/tenants/:id — hard delete tenant (drops schema)
router.delete('/tenants/:id', requireFullAdmin, async (req, res, next) => {
  try {
    const guard = await guardStarterTenant(req.params.id, 'eliminare');
    if (!guard.ok) return res.status(guard.status).json({ error: guard.error });

    const tenant = await systemPrisma.tenant.findUnique({ where: { id: req.params.id } });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    // Evict cached client first
    if (tenantManager.tenantClients.has(tenant.slug)) {
      const client = tenantManager.tenantClients.get(tenant.slug);
      await client.$disconnect().catch(() => {});
      tenantManager.tenantClients.delete(tenant.slug);
      tenantManager.tenantPools?.delete(tenant.slug);
    }

    // Drop the physical DB schema
    try {
      await tenantManager.dropTenantSchema(tenant.slug, tenant.dbSchema);
    } catch (e) {
      console.warn(`[SuperAdmin] Could not drop schema for ${tenant.slug}:`, e.message);
    }

    // Delete logical tenant record
    await systemPrisma.tenant.delete({ where: { id: req.params.id } });

    res.json({ success: true, message: `Tenant "${tenant.nome}" eliminato definitivamente` });
  } catch (err) {
    next(err);
  }
});

// ─── Sprint 3.2: Quota Management ────────────────────────────────────────────

/**
 * PATCH /api/superadmin/tenants/:id/quota
 * Configura le quote mensili di un tenant (solo SUPER_ADMIN).
 * Body: { monthlyTokenQuota, monthlyPageQuota, quotaAlertThreshold }
 */
router.patch('/tenants/:id/quota', requireFullAdmin, async (req, res, next) => {
  try {
    const guard = await guardStarterTenant(req.params.id, 'impostare quote su');
    if (!guard.ok) return res.status(guard.status).json({ error: guard.error });

    const { monthlyTokenQuota, monthlyPageQuota, quotaAlertThreshold } = req.body;
    const data = {};

    if (monthlyTokenQuota !== undefined)  data.monthlyTokenQuota   = monthlyTokenQuota === null ? null : parseInt(monthlyTokenQuota, 10);
    if (monthlyPageQuota  !== undefined)  data.monthlyPageQuota    = monthlyPageQuota  === null ? null : parseInt(monthlyPageQuota, 10);
    if (quotaAlertThreshold !== undefined) data.quotaAlertThreshold = parseFloat(quotaAlertThreshold);

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: 'Nessun campo quota fornito' });
    }

    const tenant = await systemPrisma.tenant.update({
      where: { id: req.params.id },
      data,
      select: {
        id: true, slug: true, nome: true,
        monthlyTokenQuota: true, monthlyPageQuota: true,
        currentMonthTokens: true, currentMonthPages: true,
        quotaResetAt: true, quotaAlertThreshold: true,
      },
    });

    res.json({ success: true, tenant });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/superadmin/tenants/:id/quota
 * Stato quota corrente di un tenant.
 */
router.get('/tenants/:id/quota', async (req, res, next) => {
  try {
    const tenant = await systemPrisma.tenant.findUnique({
      where: { id: req.params.id },
      select: {
        id: true, slug: true, nome: true,
        monthlyTokenQuota: true, monthlyPageQuota: true,
        currentMonthTokens: true, currentMonthPages: true,
        quotaResetAt: true, quotaAlertThreshold: true,
      },
    });
    if (!tenant) return res.status(404).json({ error: 'Tenant non trovato' });

    const tokenRatio = tenant.monthlyTokenQuota
      ? tenant.currentMonthTokens / tenant.monthlyTokenQuota
      : null;
    const pageRatio = tenant.monthlyPageQuota
      ? tenant.currentMonthPages / tenant.monthlyPageQuota
      : null;

    res.json({
      ...tenant,
      tokenUsageRatio: tokenRatio !== null ? Math.round(tokenRatio * 1000) / 1000 : null,
      pageUsageRatio:  pageRatio  !== null ? Math.round(pageRatio  * 1000) / 1000 : null,
    });
  } catch (err) {
    next(err);
  }
});

// ─── Platform Cost Analytics ─────────────────────────────────────────────────

// GET /api/superadmin/costs?period=30d
// Aggrega i costi LLM/OCR di tutti i tenant per la dashboard SuperAdmin.
router.get('/costs', async (req, res, next) => {
  try {
    const { period = '30d' } = req.query;
    const daysMap = { '7d': 7, '30d': 30, '90d': 90, '365d': 365 };
    const days = daysMap[period] || 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    // Esclude il tenant donor dalle analytics di costo (non rappresenta uso reale)
    const tenants = await systemPrisma.tenant.findMany({
      where: { slug: { not: STARTER_TENANT_SLUG } },
      orderBy: { nome: 'asc' },
    });

    let platformTotal  = 0;
    let platformTokens = 0;
    const tenantStats  = [];

    for (const tenant of tenants) {
      try {
        const { prisma: tPrisma } = await tenantManager.getTenantClient(tenant.slug);
        const records = await tPrisma.costRecord.findMany({
          where: { createdAt: { gte: since } },
        });

        const totalCost   = records.reduce((s, r) => s + (r.totalCost     || 0), 0);
        const totalTokens = records.reduce((s, r) => s + (r.inputTokens   || 0) + (r.outputTokens || 0), 0);
        const byProvider  = {};
        const byOperation = {};

        for (const r of records) {
          byProvider[r.provider]   = (byProvider[r.provider]   || 0) + (r.totalCost || 0);
          byOperation[r.operation] = (byOperation[r.operation] || 0) + (r.totalCost || 0);
        }

        // Daily breakdown (last N days)
        const dailyCosts = {};
        for (const r of records) {
          const day = r.createdAt.toISOString().split('T')[0];
          dailyCosts[day] = (dailyCosts[day] || 0) + (r.totalCost || 0);
        }

        platformTotal  += totalCost;
        platformTokens += totalTokens;

        tenantStats.push({
          slug: tenant.slug,
          nome: tenant.nome,
          isActive: tenant.isActive,
          totalCost,
          totalTokens,
          operationCount: records.length,
          byProvider,
          byOperation,
          dailyCosts: Object.entries(dailyCosts)
            .map(([date, cost]) => ({ date, cost }))
            .sort((a, b) => a.date.localeCompare(b.date)),
        });
      } catch (err) {
        console.warn(`[SuperAdmin/costs] Skipping tenant "${tenant.slug}": ${err.message}`);
        tenantStats.push({
          slug: tenant.slug,
          nome: tenant.nome,
          isActive: tenant.isActive,
          totalCost: 0, totalTokens: 0, operationCount: 0,
          byProvider: {}, byOperation: {}, dailyCosts: [],
          error: err.message,
        });
      }
    }

    // Sort by cost descending
    tenantStats.sort((a, b) => b.totalCost - a.totalCost);

    const { rate } = await getCurrencySettings();
    res.json({
      ...convertCosts({ period, platformTotal, platformTokens, tenantCount: tenants.length, tenants: tenantStats }, rate),
      currency: currencyInfo(rate),
    });
  } catch (err) {
    next(err);
  }
});

// ─── Valuta dei costi (cambio USD → EUR) ──────────────────────────────────────
// I listini dei fornitori e i CostRecord sono in USD; le API mostrano EUR a questo cambio.

router.get('/currency', async (req, res, next) => {
  try {
    const c = await getCurrencySettings({ fresh: true });
    res.json({ usdEurRate: c.rate, updatedAt: c.updatedAt, source: c.source });
  } catch (err) { next(err); }
});

router.put('/currency', requireFullAdmin, async (req, res, next) => {
  try {
    const c = await setUsdEurRate(req.body?.usdEurRate);
    res.json({ usdEurRate: c.rate, updatedAt: c.updatedAt, source: c.source });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

// ─── Simulazione costi per i preventivi (ente nuovo, senza storico) ───────────
/**
 * GET /api/superadmin/cost-simulation/baseline?source=typical|platform&days=90
 *   typical  → consumi tipici della pipeline;
 *   platform → medie per documento di tutti gli enti (escluso il donor dei template).
 */
router.get('/cost-simulation/baseline', async (req, res, next) => {
  try {
    const source = req.query.source === 'platform' ? 'platform' : 'typical';
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 90, 1), 365);
    let agg = emptyAggregates();
    let tenantsCounted = 0;
    const skipped = [];
    if (source === 'platform') {
      const tenants = await systemPrisma.tenant.findMany({ where: { slug: { not: STARTER_TENANT_SLUG } } });
      const parts = [];
      for (const t of tenants) {
        try {
          const { prisma: tPrisma } = await tenantManager.getTenantClient(t.slug);
          const a = await queryBaselineAggregates(tPrisma, t.dbSchema, days);
          parts.push(a);
          if (a.documents > 0) tenantsCounted++;
        } catch (err) {
          skipped.push(t.slug);
          console.warn(`[SuperAdmin/cost-simulation] Skipping tenant "${t.slug}": ${err.message}`);
        }
      }
      agg = mergeAggregates(parts);
    }
    const { rate } = await getCurrencySettings();
    res.json({
      ...buildBaseline(agg, { days }),
      source, tenantsCounted, skipped,
      ocrEngines: ocrEnginesInCurrency(rate),
      defaultPhases: LLM_PHASES,
      pricing: pricingInCurrency(rate),
      currency: currencyInfo(rate),
    });
  } catch (err) { next(err); }
});

router.post('/cost-simulation', async (req, res, next) => {
  try {
    const { rate } = await getCurrencySettings();
    res.json({ ...simulateCosts(req.body || {}, undefined, { rate }), currency: currencyInfo(rate) });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

// ─── SuperAuditor — Cross-tenant Audit Log ───────────────────────────────────
// Accessibile sia a SUPER_ADMIN che SUPER_AUDITOR (nessun requireFullAdmin)

/**
 * GET /api/superadmin/audit
 * Aggrega gli AuditLog di tutti i tenant attivi con filtri e paginazione.
 *
 * Query params:
 *   tenant      — filtra per slug specifico
 *   action      — filtra per azione (es. DELETE_USER)
 *   resourceType — filtra per tipo risorsa
 *   actorId     — filtra per attore
 *   dateFrom    — ISO date
 *   dateTo      — ISO date
 *   page        — default 1
 *   limit       — default 50, max 200
 */
router.get('/audit', async (req, res, next) => {
  try {
    const {
      tenant: tenantFilter,
      action: actionFilter,
      resourceType,
      actorId,
      dateFrom,
      dateTo,
      page = '1',
      limit = '50',
    } = req.query;

    const pageNum  = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const skip     = (pageNum - 1) * limitNum;

    // Costruisce il filtro where per AuditLog
    const where = {};
    if (actionFilter)  where.action       = actionFilter;
    if (resourceType)  where.resourceType = resourceType;
    if (actorId)       where.actorId      = actorId;
    if (dateFrom || dateTo) {
      where.timestamp = {};
      if (dateFrom) where.timestamp.gte = new Date(dateFrom);
      if (dateTo)   where.timestamp.lte = new Date(dateTo);
    }

    // Determina i tenant da interrogare (esclude il donor di sistema dall'audit cross-tenant)
    const allTenants = await systemPrisma.tenant.findMany({
      where: {
        isActive: true,
        slug: { not: STARTER_TENANT_SLUG },
        ...(tenantFilter && { slug: tenantFilter }),
      },
      select: { slug: true, nome: true },
      orderBy: { slug: 'asc' },
    });

    // Raccoglie audit log da ogni tenant
    const allEntries = [];
    let totalCount = 0;

    for (const t of allTenants) {
      try {
        const { prisma } = await tenantManager.getTenantClient(t.slug);
        const [entries, count] = await Promise.all([
          prisma.auditLog.findMany({
            where,
            orderBy: { timestamp: 'desc' },
            take: limitNum,
            skip,
            select: {
              id: true,
              timestamp: true,
              actorId: true,
              actorRole: true,
              action: true,
              resourceType: true,
              resourceId: true,
              oldValue: true,
              newValue: true,
              ipAddress: true,
              userAgent: true,
              tenantSlug: true,
            },
          }),
          prisma.auditLog.count({ where }),
        ]);

        for (const entry of entries) {
          allEntries.push({ ...entry, _tenant: { slug: t.slug, nome: t.nome } });
        }
        totalCount += count;
      } catch (err) {
        // Tenant non raggiungibile — skippa silenziosamente
      }
    }

    // Se multi-tenant: ri-ordina e taglia al limite (gli stream per-tenant sono già ordinati)
    if (!tenantFilter) {
      allEntries.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      allEntries.splice(limitNum);
    }

    // Log evento di accesso al log (SUPER_AUDITOR) — usa systemPrisma non tenantPrisma
    // (nessun auditLog cross-tenant in schema_system, solo log applicativo)
    const log = (await import('../config/logger.js')).getLogger('superadmin');
    log.info({
      actor: req.user?.userId,
      role:  req.user?.role,
      filters: { tenantFilter, actionFilter, resourceType, actorId, dateFrom, dateTo },
    }, 'VIEW_AUDIT_LOG cross-tenant');

    res.json({
      data:       allEntries,
      pagination: {
        page:       pageNum,
        limit:      limitNum,
        totalCount,
        totalPages: Math.ceil(totalCount / limitNum),
      },
      tenantCount: allTenants.length,
    });
  } catch (err) {
    next(err);
  }
});

// ─── Cross-tenant Template Library ───────────────────────────────────────────

// GET /api/superadmin/templates — aggregate templates from all active tenants
router.get('/templates', async (req, res, next) => {
  try {
    const tenants = await systemPrisma.tenant.findMany({
      where: { isActive: true },
      select: { slug: true, nome: true },
      orderBy: { nome: 'asc' },
    });

    const allTemplates = [];
    for (const tenant of tenants) {
      try {
        const { prisma } = await tenantManager.getTenantClient(tenant.slug);
        const templates = await prisma.documentTemplate.findMany({
          where: { isActive: true, deletedAt: null },
          orderBy: [{ category: 'asc' }, { name: 'asc' }],
        });
        for (const t of templates) {
          allTemplates.push({ ...t, tenantSlug: tenant.slug, tenantNome: tenant.nome });
        }
      } catch (err) {
        console.warn(`[SuperAdmin/templates] Skipping tenant "${tenant.slug}": ${err.message}`);
      }
    }

    res.json({ templates: allTemplates, total: allTemplates.length });
  } catch (err) { next(err); }
});

// DELETE /api/superadmin/templates/:tenantSlug/:templateId — hard delete a template from a specific tenant
router.delete('/templates/:tenantSlug/:templateId', requireFullAdmin, async (req, res, next) => {
  try {
    const { tenantSlug, templateId } = req.params;
    const { prisma } = await tenantManager.getTenantClient(tenantSlug);
    await prisma.documentTemplate.delete({ where: { id: templateId } });
    res.json({ success: true });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Template non trovato' });
    next(err);
  }
});

// ── Helper riutilizzabili per la copia template ──────────────────────────────
const COPY_MODES = ['skip', 'overwrite', 'add-suffix'];

/**
 * Applica un singolo template a un tenant target secondo la modalità scelta.
 * Ritorna l'esito ({ status: 'created' | 'updated' | 'skipped' | 'error', ... }).
 */
async function applyTemplateToTenant(targetSlug, templateData, mode) {
  try {
    const { prisma: targetPrisma } = await tenantManager.getTenantClient(targetSlug);
    const existing = await targetPrisma.documentTemplate.findFirst({
      where: { name: templateData.name, category: templateData.category, deletedAt: null },
    });

    if (!existing) {
      const created = await targetPrisma.documentTemplate.create({ data: templateData });
      return { tenantSlug: targetSlug, status: 'created', templateId: created.id };
    }

    // Esiste già: scegli strategia
    if (mode === 'skip') {
      return { tenantSlug: targetSlug, status: 'skipped', reason: 'esiste già (mode=skip)', templateId: existing.id };
    }
    if (mode === 'overwrite') {
      await targetPrisma.documentTemplate.update({ where: { id: existing.id }, data: templateData });
      return { tenantSlug: targetSlug, status: 'updated', templateId: existing.id };
    }
    if (mode === 'add-suffix') {
      // Cerca il primo suffisso libero: "Nome (v2)", "Nome (v3)", ...
      let suffix = 2;
      let candidateName;
      // eslint-disable-next-line no-constant-condition
      while (true) {
        candidateName = `${templateData.name} (v${suffix})`;
        const taken = await targetPrisma.documentTemplate.findFirst({
          where: { name: candidateName, category: templateData.category, deletedAt: null },
        });
        if (!taken) break;
        suffix++;
        if (suffix > 99) return { tenantSlug: targetSlug, status: 'error', message: 'Troppi duplicati (v99 superato)' };
      }
      const created = await targetPrisma.documentTemplate.create({ data: { ...templateData, name: candidateName } });
      return { tenantSlug: targetSlug, status: 'created', templateId: created.id, renamedTo: candidateName };
    }

    return { tenantSlug: targetSlug, status: 'error', message: `mode non valido: "${mode}"` };
  } catch (err) {
    return { tenantSlug: targetSlug, status: 'error', message: err.message };
  }
}

/** Estrae il payload "pulito" di un DocumentTemplate (no id/timestamp/soft-delete). */
function sanitizeTemplateForCopy(template) {
  const { id: _id, createdAt: _c, updatedAt: _u, deletedAt: _d, deletedById: _db, ...rest } = template;
  rest.deletedAt = null;
  rest.deletedById = null;
  return rest;
}

// POST /api/superadmin/templates/copy
// Body: { sourceSlug, templateId, targetSlugs[], mode? }
//   mode: 'skip' (default) | 'overwrite' | 'add-suffix'
router.post('/templates/copy', requireFullAdmin, async (req, res, next) => {
  try {
    const { sourceSlug, templateId, targetSlugs, mode = 'skip' } = req.body;
    if (!sourceSlug || !templateId || !Array.isArray(targetSlugs) || targetSlugs.length === 0)
      return res.status(400).json({ error: 'sourceSlug, templateId e targetSlugs[] sono obbligatori' });
    if (!COPY_MODES.includes(mode))
      return res.status(400).json({ error: `mode deve essere uno di: ${COPY_MODES.join(', ')}` });

    const { prisma: sourcePrisma } = await tenantManager.getTenantClient(sourceSlug);
    const template = await sourcePrisma.documentTemplate.findUnique({ where: { id: templateId } });
    if (!template) return res.status(404).json({ error: 'Template non trovato nel tenant sorgente' });
    if (template.deletedAt) return res.status(410).json({ error: 'Template sorgente eliminato: ripristinarlo prima di copiarlo.' });

    const templateData = sanitizeTemplateForCopy(template);

    const results = [];
    for (const targetSlug of targetSlugs) {
      if (targetSlug === sourceSlug) {
        results.push({ tenantSlug: targetSlug, status: 'skipped', reason: 'tenant sorgente' });
        continue;
      }
      results.push(await applyTemplateToTenant(targetSlug, templateData, mode));
    }

    const copied = results.filter(r => r.status === 'created' || r.status === 'updated').length;
    res.json({ results, copied, template: { name: template.name, category: template.category }, mode });
  } catch (err) { next(err); }
});

// POST /api/superadmin/templates/apply-library
// Copia TUTTI i template del tenant donor "template_library" su uno o più tenant target.
// Body: { targetSlugs[], mode? }
//   mode: 'skip' (default) | 'overwrite' | 'add-suffix'
// GET /api/superadmin/templates/starter-info
// Stato della libreria di template starter per il modulo "nuovo ente": se il donor esiste,
// quanti template contiene e se proporre la copia di default (solo con documenti in italiano).
router.get('/templates/starter-info', async (req, res, next) => {
  try {
    const locale = getLocaleProfile().locale;
    const donor = await systemPrisma.tenant.findUnique({ where: { slug: STARTER_TENANT_SLUG } });
    let templateCount = 0;
    if (donor) {
      try {
        const { prisma } = await tenantManager.getTenantClient(STARTER_TENANT_SLUG);
        templateCount = await prisma.documentTemplate.count({ where: { isActive: true, deletedAt: null } });
      } catch (err) {
        console.warn(`[SuperAdmin/starter-info] Donor non leggibile: ${err.message}`);
      }
    }
    res.json({
      locale,
      donorAvailable: !!donor && templateCount > 0,
      templateCount,
      recommended: starterTemplatesRecommended(),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/templates/apply-library', requireFullAdmin, async (req, res, next) => {
  try {
    const { targetSlugs, mode = 'skip' } = req.body;
    if (!Array.isArray(targetSlugs) || targetSlugs.length === 0)
      return res.status(400).json({ error: 'targetSlugs[] è obbligatorio' });
    if (!COPY_MODES.includes(mode))
      return res.status(400).json({ error: `mode deve essere uno di: ${COPY_MODES.join(', ')}` });

    // Verifica che il tenant donor esista
    const donor = await systemPrisma.tenant.findUnique({ where: { slug: STARTER_TENANT_SLUG } });
    if (!donor) {
      return res.status(404).json({
        error: `Tenant donor "${STARTER_TENANT_SLUG}" non trovato. Verifica che il seed iniziale sia stato eseguito.`,
      });
    }

    const { prisma: donorPrisma } = await tenantManager.getTenantClient(STARTER_TENANT_SLUG);
    const sourceTemplates = await donorPrisma.documentTemplate.findMany({
      where: { deletedAt: null, isActive: true },
    });

    if (sourceTemplates.length === 0) {
      return res.json({ results: [], totalSourceTemplates: 0, message: 'Nessun template starter da applicare' });
    }

    const sanitized = sourceTemplates.map(sanitizeTemplateForCopy);

    const perTenantResults = [];
    for (const targetSlug of targetSlugs) {
      if (targetSlug === STARTER_TENANT_SLUG) {
        perTenantResults.push({ tenantSlug: targetSlug, status: 'skipped', reason: 'è il tenant donor' });
        continue;
      }
      const templateResults = [];
      for (const tpl of sanitized) {
        templateResults.push(await applyTemplateToTenant(targetSlug, tpl, mode));
      }
      const created  = templateResults.filter(r => r.status === 'created').length;
      const updated  = templateResults.filter(r => r.status === 'updated').length;
      const skipped  = templateResults.filter(r => r.status === 'skipped').length;
      const errors   = templateResults.filter(r => r.status === 'error').length;
      perTenantResults.push({
        tenantSlug: targetSlug,
        totalApplied: sanitized.length,
        created, updated, skipped, errors,
        templateDetails: templateResults,
      });
    }

    res.json({
      sourceSlug: STARTER_TENANT_SLUG,
      mode,
      totalSourceTemplates: sanitized.length,
      results: perTenantResults,
    });
  } catch (err) { next(err); }
});

// ─── License Management ────────────────────────────────────────────────────────

// GET /api/superadmin/license — get current license status
router.get('/license', async (req, res, next) => {
  try {
    const { validateLicense, isLicenseEnforced } = await import('../middleware/licenseValidator.js');
    if (!isLicenseEnforced()) {
      // Versione open source / build senza controllo di licenza: nessun limite
      return res.json({ enforced: false, valid: true, payload: null, error: null, tokenPreview: null });
    }
    const result = await validateLicense();
    
    const settings = await systemPrisma.systemSettings.findUnique({
      where: { key: 'LICENSE_KEY' }
    });

    res.json({
      enforced: true,
      valid: result.valid,
      payload: result.payload || null,
      error: result.error || null,
      tokenPreview: settings && settings.value ? settings.value.substring(0, 15) + '...' : null
    });
  } catch (err) { next(err); }
});

// POST /api/superadmin/license — upload new license key
router.post('/license', requireFullAdmin, async (req, res, next) => {
  try {
    const { licenseKey } = req.body;
    if (!licenseKey || typeof licenseKey !== 'string') {
      return res.status(400).json({ error: 'licenseKey è obbligatoria' });
    }

    await systemPrisma.systemSettings.upsert({
      where: { key: 'LICENSE_KEY' },
      update: { value: licenseKey },
      create: { key: 'LICENSE_KEY', value: licenseKey }
    });

    // Invalidate cache so next request reads the new license
    const { invalidateLicenseCache, validateLicense } = await import('../middleware/licenseValidator.js');
    invalidateLicenseCache();

    const result = await validateLicense();
    if (!result.valid) {
      return res.status(400).json({ error: 'La licenza inserita non è valida o è scaduta: ' + result.error });
    }

    res.json({ success: true, payload: result.payload });
  } catch (err) { next(err); }
});

// ─── System Provider Config (BL-001) ──────────────────────────────────────────
// Configurazione runtime di LLM / OCR / Blob dal pannello SuperAdmin, senza editare .env
// né riavviare i container. I secret sono mascherati in lettura.
const CONFIG_DOMAINS = ['llm', 'ocr', 'blob'];

/** Test di connettività del provider del dominio indicato. */
async function testProviderConnection(domain) {
  if (domain === 'llm') {
    const { getDefaultProvider } = await import('../services/llm/providerFactory.js');
    const provider = getDefaultProvider();
    const test = await provider.testConnection();
    return {
      ok: !!test?.ok,
      message: test?.message || (test?.ok ? 'Connessione LLM riuscita.' : 'Connessione LLM fallita.'),
      via: provider.getProviderInfo?.()?.via,
    };
  }
  if (domain === 'blob') {
    const { blobStorageService } = await import('../services/blobStorageService.js');
    blobStorageService.reinit?.();
    if (!blobStorageService.isConfigured) {
      return { ok: false, message: 'Blob Storage non configurato (connection string mancante).' };
    }
    const exists = await blobStorageService.containerClient.exists();
    return { ok: true, message: exists ? 'Connessione Blob riuscita (container esistente).' : 'Connessione Blob riuscita (il container verrà creato al primo upload).' };
  }
  if (domain === 'ocr') {
    if (!process.env.AZURE_DI_ENDPOINT || !process.env.AZURE_DI_KEY) {
      return { ok: false, message: 'Azure Document Intelligence non configurato (endpoint/key mancanti).' };
    }
    return { ok: true, message: 'Azure Document Intelligence configurato (endpoint e key presenti).' };
  }
  return { ok: false, message: 'Dominio non supportato.' };
}

// GET /api/superadmin/system-config/:domain — config corrente (secret mascherati)
router.get('/system-config/:domain', requireFullAdmin, async (req, res, next) => {
  try {
    const domain = String(req.params.domain).toLowerCase();
    if (!CONFIG_DOMAINS.includes(domain)) return res.status(404).json({ error: 'Dominio config sconosciuto' });
    const config = await getDomainConfig(domain, { masked: true });
    res.json({ domain, config });
  } catch (err) { next(err); }
});

// POST /api/superadmin/system-config/:domain — salva (merge), idrata env, invalida cache
router.post('/system-config/:domain', requireFullAdmin, async (req, res, next) => {
  try {
    const domain = String(req.params.domain).toLowerCase();
    if (!CONFIG_DOMAINS.includes(domain)) return res.status(404).json({ error: 'Dominio config sconosciuto' });
    const config = await saveDomainConfig(domain, req.body || {});
    res.json({ success: true, domain, config });
  } catch (err) { next(err); }
});

// POST /api/superadmin/system-config/:domain/test — test connessione provider
router.post('/system-config/:domain/test', requireFullAdmin, async (req, res, next) => {
  try {
    const domain = String(req.params.domain).toLowerCase();
    if (!CONFIG_DOMAINS.includes(domain)) return res.status(404).json({ error: 'Dominio config sconosciuto' });
    res.json(await testProviderConnection(domain));
  } catch (err) {
    res.json({ ok: false, message: err.message });
  }
});

// ─── Catalogo Modelli LLM (model tiering) ────────────────────────────────────
// Lista curata dal SuperAdmin di coppie provider+modello (con prezzo) che i tenant
// possono assegnare alle fasi della pipeline. Vedi services/modelCatalog.js.

// GET /api/superadmin/model-catalog — catalogo corrente
router.get('/model-catalog', requireFullAdmin, async (req, res, next) => {
  try {
    res.json({ models: await getModelCatalog() });
  } catch (err) {
    next(err);
  }
});

// PUT /api/superadmin/model-catalog — sostituisce il catalogo (valida + aggiorna pricing runtime)
router.put('/model-catalog', requireFullAdmin, async (req, res, next) => {
  try {
    const list = Array.isArray(req.body?.models) ? req.body.models : req.body;
    const models = await saveModelCatalog(list);
    res.json({ models });
  } catch (err) {
    // Errori di validazione del catalogo → 400 con messaggio chiaro per l'UI
    res.status(400).json({ error: err.message });
  }
});

// ─── Default GLOBALI modello→fase (model tiering) ────────────────────────────
// Assegnazione decisa dal SuperAdmin, valida per tutti i tenant come default.

// GET /api/superadmin/step-defaults
router.get('/step-defaults', requireFullAdmin, async (req, res, next) => {
  try {
    res.json({ stepModels: await getGlobalStepDefaults() });
  } catch (err) {
    next(err);
  }
});

// PUT /api/superadmin/step-defaults — body: { models: { classification: { model }, ... } }
router.put('/step-defaults', requireFullAdmin, async (req, res, next) => {
  try {
    const incoming = (req.body && typeof req.body.models === 'object' && req.body.models) || {};
    const stepModels = await saveGlobalStepDefaults(incoming);
    res.json({ stepModels });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ─── Branding (white-label) ──────────────────────────────────────────────────
// Il brand globale è servito pubblicamente da GET /api/branding e applicato dal
// frontend al boot. Qui il SuperAdmin lo legge e lo modifica.

// GET /api/superadmin/branding — config corrente (SUPER_ADMIN o SUPER_AUDITOR)
router.get('/branding', async (req, res, next) => {
  try {
    res.json(await getBranding());
  } catch (err) { next(err); }
});

// PUT /api/superadmin/branding — aggiorna il branding globale (solo SUPER_ADMIN)
router.put('/branding', requireFullAdmin, async (req, res, next) => {
  try {
    res.json(await saveBranding(req.body));
  } catch (err) {
    if (err.statusCode === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

// POST /api/superadmin/branding/reset — ripristina il brand di default (solo SUPER_ADMIN)
router.post('/branding/reset', requireFullAdmin, async (req, res, next) => {
  try {
    res.json(await resetBranding());
  } catch (err) { next(err); }
});

export default router;
