/**
 * routes/audit.js — Sprint 2.2
 * Accesso in sola lettura all'Audit Log.
 * Ruoli autorizzati: ADMIN, AUDITOR
 */

import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { prisma } from '../config/database.js';
import { auditSync, AUDIT_ACTIONS } from '../services/auditService.js';
import { verifyChain, signHead } from '../services/auditChain.js';

const router = Router();

// Colonne necessarie alla ricostruzione della catena di hash.
const CHAIN_SELECT = {
  seq: true, timestamp: true, actorId: true, actorRole: true, action: true,
  resourceType: true, resourceId: true, oldValue: true, newValue: true,
  ipAddress: true, userAgent: true, tenantSlug: true, prevHash: true, hash: true,
};

// GET /api/audit/logs — lista con filtri e paginazione
router.get('/logs', authenticate, requireRole('ADMIN', 'AUDITOR'), async (req, res, next) => {
  try {
    const {
      actorId,
      action,
      resourceType,
      resourceId,
      dateFrom,
      dateTo,
      page: rawPage,
      limit: rawLimit,
      export: exportFormat,
    } = req.query;

    const page  = Math.max(1, parseInt(rawPage) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(rawLimit) || 50));
    const skip  = (page - 1) * limit;

    const where = {};
    if (actorId)      where.actorId      = actorId;
    if (action)       where.action       = action;
    if (resourceType) where.resourceType = resourceType;
    if (resourceId)   where.resourceId   = resourceId;

    if (dateFrom || dateTo) {
      where.timestamp = {};
      if (dateFrom) where.timestamp.gte = new Date(dateFrom);
      if (dateTo)   where.timestamp.lte = new Date(dateTo);
    }

    // Export CSV
    if (exportFormat === 'csv') {
      const records = await prisma.auditLog.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        take: 10000, // limite sicuro per export
        include: { actor: { select: { username: true, displayName: true } } },
      });

      // Log dell'export stesso (awaitable per garantire la traccia)
      await auditSync(req, AUDIT_ACTIONS.VIEW_AUDIT_LOG, 'AuditLog', 'export', {
        new: { filters: { actorId, action, resourceType, dateFrom, dateTo }, count: records.length },
      });

      const header = 'timestamp,actor,actorRole,action,resourceType,resourceId,ipAddress\n';
      const rows = records.map(r => [
        r.timestamp.toISOString(),
        r.actor ? `${r.actor.username} (${r.actor.displayName})` : r.actorId ?? 'system',
        r.actorRole ?? '',
        r.action,
        r.resourceType,
        r.resourceId,
        r.ipAddress ?? '',
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="audit-log-${Date.now()}.csv"`);
      return res.send(header + rows);
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        skip,
        take: limit,
        include: { actor: { select: { id: true, username: true, displayName: true } } },
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({
      // seq è BigInt → va convertito o res.json (JSON.stringify) lancia su BigInt.
      logs: logs.map((l) => ({ ...l, seq: l.seq == null ? null : Number(l.seq) })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/audit/verify — verifica l'integrità della catena di hash (tamper-evidence)
router.get('/verify', authenticate, requireRole('ADMIN', 'AUDITOR'), async (req, res, next) => {
  try {
    const rows = await prisma.auditLog.findMany({ orderBy: { seq: 'asc' }, take: 200000, select: CHAIN_SELECT });
    const result = verifyChain(rows);
    const signature = signHead(result.head, result.count);
    res.json({ ...result, totalRows: rows.length, truncated: rows.length >= 200000, signature });
  } catch (err) {
    next(err);
  }
});

// GET /api/audit/export-signed — export JSON verificabile da terzi (catena + firma head)
router.get('/export-signed', authenticate, requireRole('ADMIN', 'AUDITOR'), async (req, res, next) => {
  try {
    const entries = await prisma.auditLog.findMany({ orderBy: { seq: 'asc' }, take: 200000, select: CHAIN_SELECT });
    const verification = verifyChain(entries);
    const signature = signHead(verification.head, verification.count);
    await auditSync(req, AUDIT_ACTIONS.EXPORT_DATA, 'AuditLog', 'export-signed', {
      new: { count: entries.length, ok: verification.ok },
    });
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="audit-signed-${Date.now()}.json"`);
    res.send(JSON.stringify({
      generatedAt: new Date().toISOString(),
      algorithm: 'SHA-256 chain; head ' + signature.algo,
      verification,
      signature,
      entries: entries.map((e) => ({ ...e, seq: Number(e.seq) })),
    }, null, 2));
  } catch (err) {
    next(err);
  }
});

// GET /api/audit/actions — lista delle azioni disponibili (per filtri UI)
router.get('/actions', authenticate, requireRole('ADMIN', 'AUDITOR'), async (req, res) => {
  res.json(Object.values(AUDIT_ACTIONS));
});

export default router;
