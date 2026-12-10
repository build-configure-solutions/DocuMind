import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { prisma, systemPrisma } from '../config/database.js';

const router = Router();

// Shortcut: only ADMIN can mutate catalog structure (enti/dipartimenti/progetti)
const adminOnly = [authenticate, requireRole('ADMIN')];
// Document assignment allowed also to REVIEWER
const reviewerOrAdmin = [authenticate, requireRole('ADMIN', 'REVIEWER')];

// I conteggi di relazione (_count) NON passano dall'estensione soft-delete, che filtra solo
// la where di primo livello: senza questo filtro i documenti nel Cestino restano contati.
const ACTIVE_DOCS = { where: { deletedAt: null } };

/**
 * Documenti collegati a un nodo del catalogo, attivi e nel Cestino. Serve ai DELETE: un nodo
 * con documenti nel Cestino non si può eliminare (FK), ma il messaggio deve dirlo, visto che
 * nel navigatore il contatore mostra 0.
 */
async function linkedDocs(field, id) {
  const [active, trashed] = await Promise.all([
    prisma.document.count({ where: { [field]: id } }),
    prisma.document.count({ where: { [field]: id, deletedAt: { not: null } } }),
  ]);
  return { active, trashed };
}

function linkedDocsError(kind, { active, trashed }) {
  if (active > 0) return `Impossibile eliminare: ${kind} contiene ${active} documento/i`;
  if (trashed > 0) return `Impossibile eliminare: ${kind} ha ${trashed} documento/i nel Cestino. Svuota il Cestino o ripristinali e spostali altrove.`;
  return null;
}

// #8: codice auto-generato se l'utente non lo fornisce (slug del nome, unico nello scope del genitore)
function _slugCode(nome, prefix) {
  const base = String(nome || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  return base || prefix;
}
async function _uniqueCodice(model, where, provided, nome, prefix) {
  if (provided && String(provided).trim()) return String(provided).trim();
  const base = _slugCode(nome, prefix);
  let candidate = base;
  for (let i = 2; i <= 999; i++) {
    const clash = await prisma[model].findFirst({ where: { ...where, codice: candidate }, select: { id: true } });
    if (!clash) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${Date.now()}`;
}

// ==================== (Ente rimosso, gestito da TenantManager a livello globale) ====================

// ==================== DIPARTIMENTI ====================

// GET /api/catalog/dipartimenti
router.get('/dipartimenti', authenticate, async (req, res, next) => {
  try {
    const dipartimenti = await prisma.dipartimento.findMany({
      orderBy: { nome: 'asc' },
      include: {
        _count: { select: { documents: ACTIVE_DOCS, progetti: true } },
      },
    });
    res.json(dipartimenti);
  } catch (err) { next(err); }
});

// POST /api/catalog/dipartimenti
router.post('/dipartimenti', reviewerOrAdmin, async (req, res, next) => {
  try {
    const { nome } = req.body;
    if (!nome) return res.status(400).json({ error: 'Il nome è obbligatorio' });
    const codice = await _uniqueCodice('dipartimento', {}, req.body.codice, nome, 'DIP');
    const dip = await prisma.dipartimento.create({ data: { codice, nome } });
    res.status(201).json(dip);
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Dipartimento con questo codice già esistente' });
    next(err);
  }
});

// PUT /api/catalog/dipartimenti/:id
router.put('/dipartimenti/:id', reviewerOrAdmin, async (req, res, next) => {
  try {
    const { codice, nome } = req.body;
    const dip = await prisma.dipartimento.update({ where: { id: req.params.id }, data: { codice, nome } });
    res.json(dip);
  } catch (err) { next(err); }
});

// DELETE /api/catalog/dipartimenti/:id
router.delete('/dipartimenti/:id', reviewerOrAdmin, async (req, res, next) => {
  try {
    const counts = await prisma.dipartimento.findUnique({
      where: { id: req.params.id },
      include: { _count: { select: { progetti: true } } },
    });
    if (!counts) return res.status(404).json({ error: 'Dipartimento non trovato' });
    if (counts._count.progetti > 0) {
      return res.status(400).json({ error: 'Impossibile eliminare: dipartimento contiene progetti' });
    }
    const docErr = linkedDocsError('dipartimento', await linkedDocs('dipartimentoId', req.params.id));
    if (docErr) return res.status(400).json({ error: docErr });
    await prisma.dipartimento.delete({ where: { id: req.params.id } });
    res.json({ message: 'Dipartimento eliminato' });
  } catch (err) { next(err); }
});

// ==================== PROGETTI ====================

// GET /api/catalog/dipartimenti/:deptId/progetti
router.get('/dipartimenti/:deptId/progetti', authenticate, async (req, res, next) => {
  try {
    const progetti = await prisma.progetto.findMany({
      where: { dipartimentoId: req.params.deptId },
      orderBy: { nome: 'asc' },
      include: {
        _count: { select: { documents: ACTIVE_DOCS } },
      },
    });
    res.json(progetti);
  } catch (err) { next(err); }
});

// POST /api/catalog/progetti
router.post('/progetti', reviewerOrAdmin, async (req, res, next) => {
  try {
    const { nome, descrizione, dipartimentoId, stato } = req.body;
    if (!nome || !dipartimentoId) return res.status(400).json({ error: 'Nome e dipartimentoId sono obbligatori' });
    const codice = await _uniqueCodice('progetto', { dipartimentoId }, req.body.codice, nome, 'PRJ');
    const prog = await prisma.progetto.create({ data: { codice, nome, descrizione, dipartimentoId, stato } });
    res.status(201).json(prog);
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Progetto con questo codice già esistente' });
    next(err);
  }
});

// PUT /api/catalog/progetti/:id
router.put('/progetti/:id', reviewerOrAdmin, async (req, res, next) => {
  try {
    const { codice, nome, descrizione, stato } = req.body;
    const prog = await prisma.progetto.update({ where: { id: req.params.id }, data: { codice, nome, descrizione, stato } });
    res.json(prog);
  } catch (err) { next(err); }
});

// DELETE /api/catalog/progetti/:id
router.delete('/progetti/:id', reviewerOrAdmin, async (req, res, next) => {
  try {
    const docErr = linkedDocsError('progetto', await linkedDocs('progettoId', req.params.id));
    if (docErr) return res.status(400).json({ error: docErr });
    await prisma.progetto.delete({ where: { id: req.params.id } });
    res.json({ message: 'Progetto eliminato' });
  } catch (err) { next(err); }
});

// ==================== FASCICOLI ====================

// GET /api/catalog/progetti/:projId/fascicoli
router.get('/progetti/:projId/fascicoli', authenticate, async (req, res, next) => {
  try {
    const fascicoli = await prisma.fascicolo.findMany({
      where: { progettoId: req.params.projId },
      orderBy: { nome: 'asc' },
      include: {
        _count: { select: { documents: ACTIVE_DOCS } },
        templates: { select: { id: true, name: true, category: true } },
      },
    });
    res.json(fascicoli);
  } catch (err) { next(err); }
});

// POST /api/catalog/fascicoli
router.post('/fascicoli', reviewerOrAdmin, async (req, res, next) => {
  try {
    const { nome, descrizione, progettoId, stato, templateIds } = req.body;
    if (!nome || !progettoId) return res.status(400).json({ error: 'Nome e progettoId sono obbligatori' });
    const codice = await _uniqueCodice('fascicolo', { progettoId }, req.body.codice, nome, 'FASC');
    const fasc = await prisma.fascicolo.create({
      data: {
        codice, nome, descrizione, progettoId, stato,
        ...(Array.isArray(templateIds) && { templates: { connect: templateIds.map(id => ({ id })) } }),
      },
      include: { templates: { select: { id: true, name: true, category: true } }, _count: { select: { documents: ACTIVE_DOCS } } },
    });
    res.status(201).json(fasc);
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Fascicolo con questo codice già esistente nel progetto' });
    next(err);
  }
});

// PUT /api/catalog/fascicoli/:id
router.put('/fascicoli/:id', reviewerOrAdmin, async (req, res, next) => {
  try {
    const { codice, nome, descrizione, stato, templateIds } = req.body;
    const fasc = await prisma.fascicolo.update({
      where: { id: req.params.id },
      data: {
        ...(codice !== undefined && { codice }),
        ...(nome !== undefined && { nome }),
        ...(descrizione !== undefined && { descrizione }),
        ...(stato !== undefined && { stato }),
        ...(Array.isArray(templateIds) && { templates: { set: templateIds.map(id => ({ id })) } }),
      },
      include: { templates: { select: { id: true, name: true, category: true } }, _count: { select: { documents: ACTIVE_DOCS } } },
    });
    res.json(fasc);
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Fascicolo con questo codice già esistente nel progetto' });
    next(err);
  }
});

// DELETE /api/catalog/fascicoli/:id
router.delete('/fascicoli/:id', reviewerOrAdmin, async (req, res, next) => {
  try {
    const exists = await prisma.fascicolo.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!exists) return res.status(404).json({ error: 'Fascicolo non trovato' });
    const docErr = linkedDocsError('fascicolo', await linkedDocs('fascicoloId', req.params.id));
    if (docErr) return res.status(400).json({ error: docErr });
    await prisma.fascicolo.delete({ where: { id: req.params.id } });
    res.json({ message: 'Fascicolo eliminato' });
  } catch (err) { next(err); }
});

// ==================== TREE VIEW ====================

// GET /api/catalog/tree - Full hierarchical tree with counts
router.get('/tree', authenticate, async (req, res, next) => {
  try {
    const tree = await prisma.dipartimento.findMany({
      orderBy: { nome: 'asc' },
      include: {
        _count: { select: { documents: ACTIVE_DOCS, progetti: true } },
        progetti: {
          orderBy: { nome: 'asc' },
          include: {
            _count: { select: { documents: ACTIVE_DOCS } },
            fascicoli: {
              orderBy: { nome: 'asc' },
              include: { _count: { select: { documents: ACTIVE_DOCS } } },
            },
          },
        },
      },
    });

    // Compute OK/KO counts per dipartimento and per progetto
    const deptKO = await prisma.document.groupBy({
      by: ['dipartimentoId'],
      where: { dipartimentoId: { not: null }, reviewStatus: 'BATCH_ANOMALY' },
      _count: { id: true },
    });
    const projKO = await prisma.document.groupBy({
      by: ['progettoId'],
      where: { progettoId: { not: null }, reviewStatus: 'BATCH_ANOMALY' },
      _count: { id: true },
    });
    const fascKO = await prisma.document.groupBy({
      by: ['fascicoloId'],
      where: { fascicoloId: { not: null }, reviewStatus: 'BATCH_ANOMALY' },
      _count: { id: true },
    });

    const deptKOMap = Object.fromEntries(deptKO.map(r => [r.dipartimentoId, r._count.id]));
    const projKOMap = Object.fromEntries(projKO.map(r => [r.progettoId, r._count.id]));
    const fascKOMap = Object.fromEntries(fascKO.map(r => [r.fascicoloId, r._count.id]));

    // Attach okCount / koCount to each node
    const enrichedTree = tree.map(dept => ({
      ...dept,
      koCount: deptKOMap[dept.id] || 0,
      okCount: (dept._count?.documents || 0) - (deptKOMap[dept.id] || 0),
      progetti: dept.progetti.map(prog => ({
        ...prog,
        koCount: projKOMap[prog.id] || 0,
        okCount: (prog._count?.documents || 0) - (projKOMap[prog.id] || 0),
        fascicoli: (prog.fascicoli || []).map(f => ({
          ...f,
          koCount: fascKOMap[f.id] || 0,
          okCount: (f._count?.documents || 0) - (fascKOMap[f.id] || 0),
        })),
      })),
    }));

    // Also count unassigned documents (documents without dipartimento)
    const unassigned = await prisma.document.count({ where: { dipartimentoId: null } });
    const unassignedKO = await prisma.document.count({ where: { dipartimentoId: null, reviewStatus: 'BATCH_ANOMALY' } });

    res.json({ tree: enrichedTree, unassignedCount: unassigned, unassignedKO, unassignedOK: unassigned - unassignedKO });
  } catch (err) { next(err); }
});

// ==================== DOCUMENT ASSIGNMENT ====================

// Risolve l'assegnazione coerente: se è dato un fascicolo, deriva progetto+dipartimento da esso.
async function resolveAssignment({ dipartimentoId, progettoId, fascicoloId, areaId }) {
  // Area (Open Space) e catalogo formale sono alternativi: se è data un'area, azzera dip/prog/fasc.
  if (areaId) {
    return { areaId, fascicoloId: null, progettoId: null, dipartimentoId: null };
  }
  if (fascicoloId) {
    const fasc = await prisma.fascicolo.findUnique({
      where: { id: fascicoloId },
      include: { progetto: { select: { id: true, dipartimentoId: true } } },
    });
    if (!fasc) throw Object.assign(new Error('Fascicolo non trovato'), { statusCode: 404 });
    return {
      fascicoloId: fasc.id,
      progettoId: fasc.progettoId,
      dipartimentoId: fasc.progetto?.dipartimentoId || null,
      areaId: null,
    };
  }
  // Assegnazione al catalogo formale → azzera l'eventuale area precedente.
  return { fascicoloId: null, progettoId: progettoId || null, dipartimentoId: dipartimentoId || null, areaId: null };
}

// PUT /api/catalog/documents/:id/assign
router.put('/documents/:id/assign', authenticate, async (req, res, next) => {
  try {
    const data = await resolveAssignment(req.body);
    const doc = await prisma.document.update({ where: { id: req.params.id }, data });
    res.json(doc);
  } catch (err) {
    if (err.statusCode === 404) return res.status(404).json({ error: err.message });
    next(err);
  }
});

// PUT /api/catalog/documents/assign-bulk - Bulk assign multiple docs
router.put('/documents/assign-bulk', authenticate, async (req, res, next) => {
  try {
    const { documentIds } = req.body;
    if (!documentIds?.length) return res.status(400).json({ error: 'documentIds required' });
    const data = await resolveAssignment(req.body);
    const result = await prisma.document.updateMany({ where: { id: { in: documentIds } }, data });
    res.json({ updated: result.count });
  } catch (err) {
    if (err.statusCode === 404) return res.status(404).json({ error: err.message });
    next(err);
  }
});

// ==================== TIPOLOGIE (categorie) custom — #7 ====================
// Persistite in tenant.metadata.customCategories; compaiono nel navigatore "Per tipologia"
// (via /api/compliance/categories) anche senza documenti/template.
async function _customCategories(tenantSlug) {
  const t = await systemPrisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { metadata: true } });
  const meta = (t?.metadata && typeof t.metadata === 'object') ? t.metadata : {};
  return { meta, list: Array.isArray(meta.customCategories) ? meta.customCategories : [] };
}

// GET /api/catalog/categories — solo le tipologie custom (quelle create qui, rimuovibili)
router.get('/categories', authenticate, async (req, res, next) => {
  try {
    const { list } = await _customCategories(req.tenantSlug);
    res.json({ custom: [...list].sort((a, b) => a.localeCompare(b)) });
  } catch (err) { next(err); }
});

// POST /api/catalog/categories — crea una tipologia custom
router.post('/categories', reviewerOrAdmin, async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Nome tipologia obbligatorio' });
    if (name.length > 60) return res.status(400).json({ error: 'Nome troppo lungo (max 60 caratteri)' });
    const { meta, list } = await _customCategories(req.tenantSlug);
    if (!list.includes(name)) list.push(name);
    await systemPrisma.tenant.update({ where: { slug: req.tenantSlug }, data: { metadata: { ...meta, customCategories: list } } });
    res.status(201).json({ name, custom: [...list].sort((a, b) => a.localeCompare(b)) });
  } catch (err) { next(err); }
});

// DELETE /api/catalog/categories?name=... — rimuove una tipologia custom (le derivate da doc/template restano)
router.delete('/categories', reviewerOrAdmin, async (req, res, next) => {
  try {
    const name = String(req.query?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Nome tipologia mancante' });
    const { meta, list } = await _customCategories(req.tenantSlug);
    const next2 = list.filter(c => c !== name);
    await systemPrisma.tenant.update({ where: { slug: req.tenantSlug }, data: { metadata: { ...meta, customCategories: next2 } } });
    res.json({ removed: name, custom: next2 });
  } catch (err) { next(err); }
});

// ==================== AREE (Open Space informale) — Lotto B ====================
// Aree/sotto-progetti liberi, auto-nidificabili, separati dal catalogo formale.

// GET /api/catalog/areas — albero delle aree con conteggio documenti
router.get('/areas', authenticate, async (req, res, next) => {
  try {
    const areas = await prisma.area.findMany({ orderBy: { nome: 'asc' } });
    const counts = await prisma.document.groupBy({ by: ['areaId'], where: { areaId: { not: null } }, _count: { _all: true } });
    const countMap = new Map(counts.map(c => [c.areaId, c._count._all]));
    const byId = new Map(areas.map(a => [a.id, { id: a.id, nome: a.nome, descrizione: a.descrizione, parentId: a.parentId, docCount: countMap.get(a.id) || 0, children: [] }]));
    const roots = [];
    for (const a of byId.values()) {
      if (a.parentId && byId.has(a.parentId)) byId.get(a.parentId).children.push(a);
      else roots.push(a);
    }
    res.json({ areas: roots });
  } catch (err) { next(err); }
});

// POST /api/catalog/areas — crea un'area (parentId opzionale)
router.post('/areas', reviewerOrAdmin, async (req, res, next) => {
  try {
    const nome = String(req.body?.nome || '').trim();
    if (!nome) return res.status(400).json({ error: 'Nome area obbligatorio' });
    if (nome.length > 80) return res.status(400).json({ error: 'Nome troppo lungo (max 80 caratteri)' });
    const parentId = req.body?.parentId || null;
    if (parentId) {
      const p = await prisma.area.findUnique({ where: { id: parentId }, select: { id: true } });
      if (!p) return res.status(400).json({ error: 'Area padre inesistente' });
    }
    const area = await prisma.area.create({ data: { nome, descrizione: req.body?.descrizione || null, parentId } });
    res.status(201).json(area);
  } catch (err) { next(err); }
});

// PUT /api/catalog/areas/:id — rinomina / sposta (anti-ciclo)
router.put('/areas/:id', reviewerOrAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const data = {};
    if ('nome' in req.body) {
      const n = String(req.body.nome || '').trim();
      if (!n) return res.status(400).json({ error: 'Nome area obbligatorio' });
      data.nome = n;
    }
    if ('descrizione' in req.body) data.descrizione = req.body.descrizione || null;
    if ('parentId' in req.body) {
      const parentId = req.body.parentId || null;
      if (parentId === id) return res.status(400).json({ error: "Un'area non può essere figlia di sé stessa" });
      if (parentId) {
        const all = await prisma.area.findMany({ select: { id: true, parentId: true } });
        const descendants = new Set();
        const stack = [id];
        while (stack.length) {
          const cur = stack.pop();
          for (const a of all) if (a.parentId === cur && !descendants.has(a.id)) { descendants.add(a.id); stack.push(a.id); }
        }
        if (descendants.has(parentId)) return res.status(400).json({ error: 'Spostamento non valido: il padre scelto è un discendente dell\'area' });
      }
      data.parentId = parentId;
    }
    const area = await prisma.area.update({ where: { id }, data });
    res.json(area);
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Area non trovata' });
    next(err);
  }
});

// DELETE /api/catalog/areas/:id — figli al nonno, documenti scollegati (areaId=null), poi elimina
router.delete('/areas/:id', reviewerOrAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const area = await prisma.area.findUnique({ where: { id }, select: { id: true, parentId: true } });
    if (!area) return res.status(404).json({ error: 'Area non trovata' });
    await prisma.$transaction([
      prisma.area.updateMany({ where: { parentId: id }, data: { parentId: area.parentId } }),
      prisma.document.updateMany({ where: { areaId: id }, data: { areaId: null } }),
      prisma.area.delete({ where: { id } }),
    ]);
    res.json({ removed: id });
  } catch (err) { next(err); }
});

export default router;
