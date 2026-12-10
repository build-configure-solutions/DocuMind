import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { prisma, systemPrisma } from '../config/database.js';
import { runComplianceChecks, recomputeReviewStatusFromCompliance, applyControlToExistingDocuments } from '../services/complianceService.js';

const router = Router();

const VALID_OPERATORS = ['not_null', 'is_null', 'equals', 'not_equals', 'gt', 'lt', 'gte', 'lte', 'contains', 'regex'];
const VALID_SEVERITIES = ['warning', 'error', 'anomaly'];

// Recursively collect all dot-notation leaf paths with sample values from a JSON object
function collectPaths(obj, prefix, result) {
  if (obj === null || obj === undefined) {
    result.set(prefix, { sample: null, type: 'null' });
    return;
  }
  if (typeof obj !== 'object') {
    if (!result.has(prefix))
      result.set(prefix, { sample: String(obj).slice(0, 80), type: typeof obj });
    return;
  }
  if (Array.isArray(obj)) {
    if (!result.has(prefix))
      result.set(prefix, { sample: `[${obj.length} elementi]`, type: 'array' });
    // Recurse into first object element to expose nested paths
    if (obj.length > 0 && obj[0] !== null && typeof obj[0] === 'object' && !Array.isArray(obj[0]))
      collectPaths(obj[0], prefix, result);
    return;
  }
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    collectPaths(value, path, result);
  }
}

// GET /api/compliance/field-paths?category=certificato
router.get('/field-paths', authenticate, async (req, res, next) => {
  try {
    const { category } = req.query;
    const docs = await prisma.document.findMany({
      where: {
        status: 'COMPLETED',
        extractedFields: { not: null },
        ...(category ? { finalCategory: category } : {}),
      },
      select: { extractedFields: true },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    const pathMap = new Map();
    for (const doc of docs) {
      if (doc.extractedFields && typeof doc.extractedFields === 'object')
        collectPaths(doc.extractedFields, '', pathMap);
    }

    const paths = Array.from(pathMap.entries())
      .filter(([p]) => p !== '')
      .map(([path, info]) => ({ path, sample: info.sample, type: info.type }))
      .sort((a, b) => a.path.localeCompare(b.path));

    res.json({ paths, total: paths.length, category: category || null });
  } catch (err) { next(err); }
});

// GET /api/compliance/controls
router.get('/controls', authenticate, async (req, res, next) => {
  try {
    const controls = await prisma.complianceControl.findMany({
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { results: true } } },
    });
    res.json(controls);
  } catch (err) { next(err); }
});

// POST /api/compliance/controls
router.post('/controls', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { name, description, categories, category, fieldPath, operator, value, severity, enabled } = req.body;
    if (!name || !fieldPath || !operator) return res.status(400).json({ error: 'name, fieldPath e operator sono obbligatori' });
    if (!VALID_OPERATORS.includes(operator)) return res.status(400).json({ error: `Operatore non valido. Valori ammessi: ${VALID_OPERATORS.join(', ')}` });
    if (severity && !VALID_SEVERITIES.includes(severity)) return res.status(400).json({ error: `Severità non valida. Valori ammessi: ${VALID_SEVERITIES.join(', ')}` });

    // 2.1: categories[] (vuoto = tutte le tipologie). Retro-compat: accetta anche `category` singola.
    const cats = Array.isArray(categories) ? categories.filter(Boolean) : (category ? [category] : []);

    const control = await prisma.complianceControl.create({
      data: {
        name,
        description: description || null,
        categories: cats,
        fieldPath,
        operator,
        value: value !== undefined && value !== '' ? String(value) : null,
        severity: severity || 'warning',
        enabled: enabled !== false,
      },
    });
    // Applica subito la nuova regola all'archivio esistente e ricalcola gli stati (auto-valutazione).
    const applied = control.enabled ? await applyControlToExistingDocuments(control) : { processed: 0, updated: 0 };
    res.status(201).json({ ...control, applied });
  } catch (err) { next(err); }
});

// PUT /api/compliance/controls/:id
router.put('/controls/:id', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { name, description, categories, category, fieldPath, operator, value, severity, enabled } = req.body;
    if (operator && !VALID_OPERATORS.includes(operator)) return res.status(400).json({ error: `Operatore non valido` });
    if (severity && !VALID_SEVERITIES.includes(severity)) return res.status(400).json({ error: `Severità non valida` });

    const control = await prisma.complianceControl.update({
      where: { id: req.params.id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description: description || null }),
        // 2.1: aggiorna categories se presente nel body (array); accetta anche `category` singola.
        ...('categories' in req.body && { categories: Array.isArray(categories) ? categories.filter(Boolean) : [] }),
        ...(!('categories' in req.body) && 'category' in req.body && { categories: category ? [category] : [] }),
        ...(fieldPath !== undefined && { fieldPath }),
        ...(operator !== undefined && { operator }),
        ...('value' in req.body && { value: value !== undefined && value !== '' ? String(value) : null }),
        ...(severity !== undefined && { severity }),
        ...(enabled !== undefined && { enabled }),
      },
    });
    // Ri-applica la regola aggiornata all'archivio esistente e ricalcola gli stati.
    const applied = control.enabled ? await applyControlToExistingDocuments(control) : { processed: 0, updated: 0 };
    res.json({ ...control, applied });
  } catch (err) { next(err); }
});

// DELETE /api/compliance/controls/:id
router.delete('/controls/:id', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const control = await prisma.complianceControl.findUnique({ where: { id: req.params.id }, select: { categories: true } });
    await prisma.complianceResult.deleteMany({ where: { controlId: req.params.id } });
    await prisma.complianceControl.delete({ where: { id: req.params.id } });
    // Rimuovere una regola può sbloccare documenti: ri-valuta gli idonei con le regole rimaste.
    const applied = control ? await applyControlToExistingDocuments(control) : { processed: 0, updated: 0 };
    res.json({ message: 'Controllo eliminato', applied });
  } catch (err) { next(err); }
});

// POST /api/compliance/controls/:id/run - re-run a single control on all eligible documents
router.post('/controls/:id/run', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const control = await prisma.complianceControl.findUnique({ where: { id: req.params.id } });
    if (!control) return res.status(404).json({ error: 'Controllo non trovato' });

    const { processed, updated } = await applyControlToExistingDocuments(control);

    res.json({ message: `Controllo rieseguito su ${processed} documenti${updated ? ` — ${updated} stati aggiornati` : ''}` });
  } catch (err) { next(err); }
});

// GET /api/compliance/results - documents with compliance results (optionally filtered)
router.get('/results', authenticate, async (req, res, next) => {
  try {
    const { controlId, passed, category, page = 1, limit = 20 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const where = {
      ...(controlId && { controlId }),
      ...(passed !== undefined && { passed: passed === 'true' }),
      document: {
        status: 'COMPLETED',
        deletedAt: null,
        ...(category && { finalCategory: category }),
      },
    };

    const [results, total] = await Promise.all([
      prisma.complianceResult.findMany({
        where,
        include: {
          control: { select: { name: true, severity: true, operator: true, fieldPath: true } },
          document: {
            select: {
              id: true, originalName: true, finalCategory: true,
              createdAt: true, dipartimento: { select: { nome: true } },
              progetto: { select: { nome: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: Number(limit),
      }),
      prisma.complianceResult.count({ where }),
    ]);

    res.json({ results, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
});

// GET /api/compliance/documents - documents filtered by compliance status
// onlyPassed=true → all controls OK; default → at least one failed
router.get('/documents', authenticate, async (req, res, next) => {
  try {
    const { category, controlId, onlyPassed, page = 1, limit = 20 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const passed = onlyPassed === 'true';

    const docWhere = passed
      ? {
          // Documents that have been checked and have NO failed results
          status: 'COMPLETED',
          deletedAt: null,
          ...(category && { finalCategory: category }),
          complianceResults: { some: { ...(controlId && { controlId }) } },
          NOT: { complianceResults: { some: { passed: false, ...(controlId && { controlId }) } } },
        }
      : {
          status: 'COMPLETED',
          deletedAt: null,
          ...(category && { finalCategory: category }),
          complianceResults: { some: { passed: false, ...(controlId && { controlId }) } },
        };

    const [docs, total] = await Promise.all([
      prisma.document.findMany({
        where: docWhere,
        select: {
          id: true, originalName: true, finalCategory: true, createdAt: true,
          dipartimento: { select: { nome: true } },
          progetto: { select: { nome: true } },
          complianceResults: {
            include: { control: { select: { name: true, severity: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: Number(limit),
      }),
      prisma.document.count({ where: docWhere }),
    ]);

    res.json({ documents: docs, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
});

// GET /api/compliance/stats
router.get('/stats', authenticate, async (req, res, next) => {
  try {
    const [totalControls, totalFailed, totalPassed, byControl] = await Promise.all([
      prisma.complianceControl.count({ where: { enabled: true } }),
      prisma.complianceResult.count({ where: { passed: false, document: { deletedAt: null } } }),
      prisma.complianceResult.count({ where: { passed: true, document: { deletedAt: null } } }),
      prisma.complianceControl.findMany({
        where: { enabled: true },
        select: {
          id: true, name: true, severity: true, categories: true,
          _count: { select: { results: { where: { document: { deletedAt: null } } } } },
          results: { where: { passed: false, document: { deletedAt: null } }, select: { id: true } },
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    res.json({
      totalControls,
      totalFailed,
      totalPassed,
      byControl: byControl.map(c => ({
        id: c.id,
        name: c.name,
        severity: c.severity,
        categories: c.categories,
        totalChecked: c._count.results,
        failedCount: c.results.length,
      })),
    });
  } catch (err) { next(err); }
});

// GET /api/compliance/categories — tipologie documentali disponibili per il selettore (2.1).
// Unione distinta delle categorie usate dai documenti completati e di quelle dei template.
router.get('/categories', authenticate, async (req, res, next) => {
  try {
    const [docCats, tplCats, tenant] = await Promise.all([
      prisma.document.findMany({
        where: { finalCategory: { not: null }, deletedAt: null },
        select: { finalCategory: true },
        distinct: ['finalCategory'],
      }),
      prisma.documentTemplate.findMany({
        where: { deletedAt: null },
        select: { category: true },
        distinct: ['category'],
      }),
      systemPrisma.tenant.findUnique({ where: { slug: req.tenantSlug }, select: { metadata: true } }).catch(() => null),
    ]);
    const set = new Set();
    for (const d of docCats) if (d.finalCategory) set.add(d.finalCategory);
    for (const t of tplCats) if (t.category) set.add(t.category);
    // #7: tipologie custom create dal catalogo (persistono anche senza documenti/template)
    const custom = (tenant?.metadata && Array.isArray(tenant.metadata.customCategories)) ? tenant.metadata.customCategories : [];
    for (const c of custom) if (c) set.add(c);
    res.json({ categories: Array.from(set).sort((a, b) => a.localeCompare(b)) });
  } catch (err) { next(err); }
});

// GET /api/compliance/ambito-categories — tipologie (finalCategory) presenti per ogni
// dipartimento / progetto / area. Le regole restano scopate per tipologia; questo indica DOVE
// ciascuna tipologia compare, per organizzare le regole per ambito (viste dipartimento/area).
router.get('/ambito-categories', authenticate, async (req, res, next) => {
  try {
    const [byDip, byProg, byArea] = await Promise.all([
      prisma.document.groupBy({ by: ['dipartimentoId', 'finalCategory'], where: { dipartimentoId: { not: null }, finalCategory: { not: null } } }),
      prisma.document.groupBy({ by: ['progettoId', 'finalCategory'], where: { progettoId: { not: null }, finalCategory: { not: null } } }),
      prisma.document.groupBy({ by: ['areaId', 'finalCategory'], where: { areaId: { not: null }, finalCategory: { not: null } } }),
    ]);
    const collect = (rows, idKey) => {
      const map = {};
      for (const r of rows) {
        const id = r[idKey];
        (map[id] = map[id] || new Set()).add(r.finalCategory);
      }
      return Object.fromEntries(Object.entries(map).map(([id, set]) => [id, [...set].sort((a, b) => a.localeCompare(b))]));
    };
    res.json({
      byDipartimento: collect(byDip, 'dipartimentoId'),
      byProgetto: collect(byProg, 'progettoId'),
      byArea: collect(byArea, 'areaId'),
    });
  } catch (err) { next(err); }
});

export default router;
