/**
 * routes/risk.js — Registro dei Rischi (GRC-lite, NIS2 N+3).
 * Lettura: ADMIN/REVIEWER/AUDITOR. Scrittura: ADMIN/REVIEWER. Eliminazione: ADMIN.
 */
import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { prisma } from '../config/database.js';
import { audit, AUDIT_ACTIONS } from '../services/auditService.js';
import { enrichRisk } from '../services/riskScoring.js';

const router = Router();

const STATUSES = ['OPEN', 'MITIGATED', 'ACCEPTED', 'CLOSED'];
const clamp14 = (n, def = null) => {
  if (n === null || n === undefined || n === '') return def;
  const v = Math.min(4, Math.max(1, Math.round(Number(n))));
  return Number.isFinite(v) ? v : def;
};

/** Estrae e normalizza i campi dal body. */
function parseBody(b = {}) {
  const data = {};
  if (b.code !== undefined) data.code = b.code ? String(b.code) : null;
  if (b.title !== undefined) data.title = String(b.title);
  if (b.description !== undefined) data.description = b.description ? String(b.description) : null;
  if (b.area !== undefined) data.area = b.area ? String(b.area) : null;
  if (b.probability !== undefined) data.probability = clamp14(b.probability, 1);
  if (b.impact !== undefined) data.impact = clamp14(b.impact, 1);
  if (b.resProbability !== undefined) data.resProbability = clamp14(b.resProbability, null);
  if (b.resImpact !== undefined) data.resImpact = clamp14(b.resImpact, null);
  if (b.controls !== undefined) data.controls = b.controls ? String(b.controls) : null;
  if (b.controlDocumentIds !== undefined) {
    data.controlDocumentIds = Array.isArray(b.controlDocumentIds)
      ? [...new Set(b.controlDocumentIds.filter((x) => typeof x === 'string' && x))]
      : [];
  }
  if (b.ownerId !== undefined) data.ownerId = b.ownerId ? String(b.ownerId) : null;
  if (b.status !== undefined && STATUSES.includes(b.status)) data.status = b.status;
  if (b.reviewDate !== undefined) data.reviewDate = b.reviewDate ? new Date(b.reviewDate) : null;
  return data;
}

/** Risolve owner (ownerId → utente) e documenti collegati, e arricchisce coi livelli. */
async function decorate(rows) {
  const ids = [...new Set(rows.map((r) => r.ownerId).filter(Boolean))];
  let usersById = {};
  if (ids.length) {
    const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, username: true, displayName: true } });
    usersById = Object.fromEntries(users.map((u) => [u.id, u]));
  }
  const docIds = [...new Set(rows.flatMap((r) => r.controlDocumentIds || []))];
  let docsById = {};
  if (docIds.length) {
    const docs = await prisma.document.findMany({ where: { id: { in: docIds } }, select: { id: true, originalName: true, status: true, finalCategory: true } });
    docsById = Object.fromEntries(docs.map((d) => [d.id, d]));
  }
  return rows.map((r) => ({
    ...enrichRisk(r),
    owner: r.ownerId ? (usersById[r.ownerId] || null) : null,
    controlDocuments: (r.controlDocumentIds || []).map((id) => docsById[id]).filter(Boolean),
  }));
}

/** Filtra una lista di id documento tenendo solo quelli esistenti in questo tenant. */
async function existingDocIds(idList) {
  if (!idList || !idList.length) return [];
  const docs = await prisma.document.findMany({ where: { id: { in: idList } }, select: { id: true } });
  return docs.map((d) => d.id);
}

// GET /api/risk — lista (filtri: status, area)
router.get('/', authenticate, requireRole('ADMIN', 'REVIEWER', 'AUDITOR'), async (req, res, next) => {
  try {
    const where = {};
    if (req.query.status && STATUSES.includes(req.query.status)) where.status = req.query.status;
    if (req.query.area) where.area = req.query.area;
    const rows = await prisma.riskEntry.findMany({ where, orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }], take: 1000 });
    res.json({ risks: await decorate(rows) });
  } catch (err) { next(err); }
});

// GET /api/risk/stats — riepilogo per il pannello
router.get('/stats', authenticate, requireRole('ADMIN', 'REVIEWER', 'AUDITOR'), async (req, res, next) => {
  try {
    const rows = await prisma.riskEntry.findMany({ select: { status: true, probability: true, impact: true, resProbability: true, resImpact: true, reviewDate: true } });
    const now = new Date();
    const byLevel = { BASSO: 0, MEDIO: 0, ALTO: 0, CRITICO: 0 };
    let open = 0, reviewDue = 0;
    for (const r of rows) {
      const e = enrichRisk(r);
      const lvl = e.residualLevel || e.inherentLevel;
      byLevel[lvl] = (byLevel[lvl] || 0) + 1;
      if (r.status === 'OPEN') open += 1;
      if (r.reviewDate && new Date(r.reviewDate) < now && r.status !== 'CLOSED') reviewDue += 1;
    }
    res.json({ total: rows.length, open, reviewDue, byLevel });
  } catch (err) { next(err); }
});

// GET /api/risk/:id
router.get('/:id', authenticate, requireRole('ADMIN', 'REVIEWER', 'AUDITOR'), async (req, res, next) => {
  try {
    const row = await prisma.riskEntry.findUnique({ where: { id: req.params.id } });
    if (!row) return res.status(404).json({ error: 'Rischio non trovato' });
    const [decorated] = await decorate([row]);
    res.json(decorated);
  } catch (err) { next(err); }
});

// POST /api/risk
router.post('/', authenticate, requireRole('ADMIN', 'REVIEWER'), async (req, res, next) => {
  try {
    const data = parseBody(req.body);
    if (!data.title || !data.title.trim()) return res.status(400).json({ error: 'Titolo obbligatorio' });
    if (data.controlDocumentIds) data.controlDocumentIds = await existingDocIds(data.controlDocumentIds);
    const created = await prisma.riskEntry.create({ data: { ...data, createdById: req.user.userId } });
    audit(req, AUDIT_ACTIONS.RISK_CREATE, 'RiskEntry', created.id, { new: { title: created.title, area: created.area } });
    const [decorated] = await decorate([created]);
    res.status(201).json(decorated);
  } catch (err) { next(err); }
});

// PUT /api/risk/:id
router.put('/:id', authenticate, requireRole('ADMIN', 'REVIEWER'), async (req, res, next) => {
  try {
    const existing = await prisma.riskEntry.findUnique({ where: { id: req.params.id }, select: { id: true, title: true, status: true } });
    if (!existing) return res.status(404).json({ error: 'Rischio non trovato' });
    const data = parseBody(req.body);
    if (data.controlDocumentIds) data.controlDocumentIds = await existingDocIds(data.controlDocumentIds);
    const updated = await prisma.riskEntry.update({ where: { id: req.params.id }, data });
    audit(req, AUDIT_ACTIONS.RISK_UPDATE, 'RiskEntry', updated.id, { old: existing, new: { title: updated.title, status: updated.status } });
    const [decorated] = await decorate([updated]);
    res.json(decorated);
  } catch (err) { next(err); }
});

// DELETE /api/risk/:id (ADMIN)
router.delete('/:id', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const existing = await prisma.riskEntry.findUnique({ where: { id: req.params.id }, select: { id: true, title: true } });
    if (!existing) return res.status(404).json({ error: 'Rischio non trovato' });
    await prisma.riskEntry.delete({ where: { id: req.params.id } });
    audit(req, AUDIT_ACTIONS.RISK_DELETE, 'RiskEntry', req.params.id, { old: existing });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

export default router;
