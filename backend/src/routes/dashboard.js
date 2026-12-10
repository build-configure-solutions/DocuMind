import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { prisma, systemPrisma } from '../config/database.js';
import { getUsdEurRate, convertCosts, currencyInfo } from '../services/currencySettings.js';

const router = Router();

/**
 * Build a Prisma `where` scope to restrict documents by role.
 *  - ADMIN: no restrictions
 *  - REVIEWER: limit to their assigned dipartimentoId
 *  - USER: limit to their assigned dipartimentoId, or own uploads only if no dipartimento
 */
function buildDocumentScope(user) {
  if (user.role === 'ADMIN') return {};
  if (user.dipartimentoId) {
    return { dipartimentoId: user.dipartimentoId };
  }
  // Fallback: only own documents
  return { uploadedById: user.userId };
}

// GET /api/dashboard/stats
router.get('/stats', authenticate, async (req, res, next) => {
  try {
    const scope = buildDocumentScope(req.user);
    const isAdmin = req.user.role === 'ADMIN';

    const [
      totalDocs, pendingReview, completed, failed, totalCost,
      underEvaluation, underReview, batchAnomaly, approved, rejected,
      complianceKO, complianceOK,
    ] = await Promise.all([
      prisma.document.count({ where: scope }),
      prisma.document.count({ where: { ...scope, status: 'REVIEWING' } }),
      prisma.document.count({ where: { ...scope, status: 'COMPLETED' } }),
      prisma.document.count({ where: { ...scope, status: 'FAILED' } }),
      isAdmin
        ? prisma.costRecord.aggregate({ _sum: { totalCost: true } })
        : prisma.costRecord.aggregate({ _sum: { totalCost: true }, where: { userId: req.user.userId } }),
      // Review queue counters
      prisma.document.count({ where: { ...scope, reviewStatus: 'UNDER_EVALUATION' } }),
      prisma.document.count({ where: { ...scope, reviewStatus: 'UNDER_REVIEW' } }),
      prisma.document.count({ where: { ...scope, reviewStatus: 'BATCH_ANOMALY' } }),
      prisma.document.count({ where: { ...scope, reviewStatus: 'APPROVED' } }),
      prisma.document.count({ where: { ...scope, reviewStatus: 'REJECTED' } }),
      // Compliance: docs with ≥1 failed result vs docs with results but none failed
      prisma.document.count({ where: { ...scope, complianceResults: { some: { passed: false } } } }),
      prisma.document.count({ where: { ...scope, complianceResults: { some: {} }, NOT: { complianceResults: { some: { passed: false } } } } }),
    ]);

    const validationStats = await prisma.document.groupBy({
      by: ['validationStatus'],
      _count: true,
      where: scope,
    });

    const avgConfidence = await prisma.document.aggregate({
      _avg: { autoConfidence: true },
      where: { ...scope, autoConfidence: { not: null } },
    });

    res.json({
      totalDocuments: totalDocs,
      pendingReview,
      completed,
      failed,
      totalCost: (totalCost._sum.totalCost || 0) * (await getUsdEurRate()),
      avgConfidence: Math.round((avgConfidence._avg.autoConfidence || 0) * 100),
      validationStats: validationStats.reduce((acc, v) => {
        acc[v.validationStatus] = v._count;
        return acc;
      }, {}),
      // Review queues
      reviewQueues: { underEvaluation, underReview, batchAnomaly, approved, rejected },
      // Compliance counters
      compliance: { ko: complianceKO, ok: complianceOK },
      roleScope: req.user.role,
      scopedToDipartimento: req.user.dipartimentoId || null,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/dashboard/by-ambito — distribuzione documenti per ogni ambito
// (dipartimenti, progetti, aree Open Space, tipologie). Top voci per conteggio, RBAC-scoped.
router.get('/by-ambito', authenticate, async (req, res, next) => {
  try {
    const scope = buildDocumentScope(req.user);
    const TOP = 8;

    const [byDip, byProg, byArea, byCat] = await Promise.all([
      prisma.document.groupBy({ by: ['dipartimentoId'], _count: { _all: true }, where: { ...scope, dipartimentoId: { not: null } } }),
      prisma.document.groupBy({ by: ['progettoId'], _count: { _all: true }, where: { ...scope, progettoId: { not: null } } }),
      prisma.document.groupBy({ by: ['areaId'], _count: { _all: true }, where: { ...scope, areaId: { not: null } } }),
      prisma.document.groupBy({ by: ['finalCategory'], _count: { _all: true }, where: { ...scope, finalCategory: { not: null } } }),
    ]);

    const dipIds = byDip.map(x => x.dipartimentoId);
    const progIds = byProg.map(x => x.progettoId);
    const areaIds = byArea.map(x => x.areaId);
    const [dips, progs, areas] = await Promise.all([
      dipIds.length ? prisma.dipartimento.findMany({ where: { id: { in: dipIds } }, select: { id: true, nome: true } }) : [],
      progIds.length ? prisma.progetto.findMany({ where: { id: { in: progIds } }, select: { id: true, nome: true } }) : [],
      areaIds.length ? prisma.area.findMany({ where: { id: { in: areaIds } }, select: { id: true, nome: true } }) : [],
    ]);
    const nameOf = (rows) => new Map(rows.map(r => [r.id, r.nome]));
    const dipName = nameOf(dips), progName = nameOf(progs), areaName = nameOf(areas);

    const top = (arr, idKey, nameMap) => arr
      .map(x => ({ id: x[idKey], nome: (nameMap.get(x[idKey]) || '—'), count: x._count._all }))
      .sort((a, b) => b.count - a.count)
      .slice(0, TOP);

    res.json({
      dipartimenti: top(byDip, 'dipartimentoId', dipName),
      progetti: top(byProg, 'progettoId', progName),
      aree: top(byArea, 'areaId', areaName),
      tipologie: byCat
        .map(x => ({ id: x.finalCategory, nome: x.finalCategory, count: x._count._all }))
        .sort((a, b) => b.count - a.count)
        .slice(0, TOP),
    });
  } catch (err) { next(err); }
});

// GET /api/dashboard/classification-distribution
router.get('/classification-distribution', authenticate, async (req, res, next) => {
  try {
    const scope = buildDocumentScope(req.user);
    const distribution = await prisma.document.groupBy({
      by: ['finalCategory'],
      _count: true,
      where: { ...scope, finalCategory: { not: null } },
    });

    res.json(distribution.map(d => ({
      category: d.finalCategory,
      count: d._count,
    })));
  } catch (err) {
    next(err);
  }
});

// GET /api/dashboard/processing-timeline
router.get('/processing-timeline', authenticate, async (req, res, next) => {
  try {
    const { days = 7 } = req.query;
    const since = new Date(Date.now() - parseInt(days) * 24 * 60 * 60 * 1000);
    const scope = buildDocumentScope(req.user);

    const logs = await prisma.processingLog.findMany({
      where: {
        createdAt: { gte: since },
        document: scope,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        document: { select: { originalName: true, finalCategory: true } },
      },
    });

    res.json(logs);
  } catch (err) {
    next(err);
  }
});

// GET /api/dashboard/cost-analytics
router.get('/cost-analytics', authenticate, async (req, res, next) => {
  try {
    const { period = '30d' } = req.query;
    const daysMap = { '7d': 7, '30d': 30, '90d': 90 };
    const days = daysMap[period] || 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    // Cost restricted to own userId for non-admin
    const costWhere = req.user.role === 'ADMIN'
      ? { createdAt: { gte: since } }
      : { createdAt: { gte: since }, userId: req.user.userId };

    const records = await prisma.costRecord.findMany({
      where: costWhere,
      orderBy: { createdAt: 'asc' },
    });

    // Aggregate by day
    const dailyCosts = {};
    const byProvider = {};

    for (const r of records) {
      const day = r.createdAt.toISOString().split('T')[0];
      dailyCosts[day] = (dailyCosts[day] || 0) + r.totalCost;
      byProvider[r.provider] = (byProvider[r.provider] || 0) + r.totalCost;
    }

    const rate = await getUsdEurRate();
    res.json({
      ...convertCosts({
        dailyCosts: Object.entries(dailyCosts).map(([date, cost]) => ({ date, cost })),
        byProvider,
        totalCost: records.reduce((sum, r) => sum + r.totalCost, 0),
      }, rate),
      totalRecords: records.length,
      currency: currencyInfo(rate),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/dashboard/recent-documents
router.get('/recent-documents', authenticate, async (req, res, next) => {
  try {
    const scope = buildDocumentScope(req.user);
    const documents = await prisma.document.findMany({
      where: scope,
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        uploadedBy: { select: { displayName: true } },
      },
    });

    res.json(documents);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/dashboard/quota-status — Sprint 3.2
 * Stato quota mensile del tenant corrente.
 * Include: utilizzo token/pagine, percentuale, giorni al reset, stima esaurimento.
 */
router.get('/quota-status', authenticate, async (req, res, next) => {
  try {
    const tenantSlug = req.tenantSlug;
    if (!tenantSlug) {
      return res.status(400).json({ error: 'Tenant context mancante' });
    }

    const tenant = await systemPrisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: {
        monthlyTokenQuota:   true,
        monthlyPageQuota:    true,
        currentMonthTokens:  true,
        currentMonthPages:   true,
        quotaResetAt:        true,
        quotaAlertThreshold: true,
      },
    });

    if (!tenant) return res.status(404).json({ error: 'Tenant non trovato' });

    const now = new Date();

    // Calcola giorni al reset
    let daysUntilReset = null;
    if (tenant.quotaResetAt) {
      daysUntilReset = Math.max(0, Math.ceil(
        (new Date(tenant.quotaResetAt).getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
      ));
    }

    // Stima giorni a esaurimento quota (proiezione lineare sul mese)
    const dayOfMonth   = now.getUTCDate();
    const daysInMonth  = new Date(now.getUTCFullYear(), now.getUTCMonth() + 1, 0).getUTCDate();

    function estimateDaysToExhaustion(used, limit) {
      if (!limit || used === 0) return null;
      const dailyRate = used / dayOfMonth;
      if (dailyRate === 0) return null;
      const daysLeft = (limit - used) / dailyRate;
      return Math.round(daysLeft);
    }

    const tokenStatus = tenant.monthlyTokenQuota
      ? {
          quota:        tenant.monthlyTokenQuota,
          used:         tenant.currentMonthTokens,
          remaining:    Math.max(0, tenant.monthlyTokenQuota - tenant.currentMonthTokens),
          usageRatio:   Math.round((tenant.currentMonthTokens / tenant.monthlyTokenQuota) * 1000) / 1000,
          isExceeded:   tenant.currentMonthTokens >= tenant.monthlyTokenQuota,
          isNearLimit:  tenant.currentMonthTokens / tenant.monthlyTokenQuota >= (tenant.quotaAlertThreshold ?? 0.8),
          daysToExhaustion: estimateDaysToExhaustion(tenant.currentMonthTokens, tenant.monthlyTokenQuota),
        }
      : { quota: null, used: tenant.currentMonthTokens, unlimited: true };

    const pageStatus = tenant.monthlyPageQuota
      ? {
          quota:        tenant.monthlyPageQuota,
          used:         tenant.currentMonthPages,
          remaining:    Math.max(0, tenant.monthlyPageQuota - tenant.currentMonthPages),
          usageRatio:   Math.round((tenant.currentMonthPages / tenant.monthlyPageQuota) * 1000) / 1000,
          isExceeded:   tenant.currentMonthPages >= tenant.monthlyPageQuota,
          isNearLimit:  tenant.currentMonthPages / tenant.monthlyPageQuota >= (tenant.quotaAlertThreshold ?? 0.8),
          daysToExhaustion: estimateDaysToExhaustion(tenant.currentMonthPages, tenant.monthlyPageQuota),
        }
      : { quota: null, used: tenant.currentMonthPages, unlimited: true };

    res.json({
      tokens:             tokenStatus,
      pages:              pageStatus,
      quotaResetAt:       tenant.quotaResetAt,
      daysUntilReset,
      alertThreshold:     tenant.quotaAlertThreshold ?? 0.8,
      periodProgress:     Math.round((dayOfMonth / daysInMonth) * 100),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
