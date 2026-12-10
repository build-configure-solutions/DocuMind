/**
 * Logica pura (senza I/O) di scope e permessi sui documenti — redesign 4.0.
 * Estratta da routes/documents.js per poterla coprire con unit test senza DB.
 */

export const DEFAULT_DOCUMENTS_POLICY = Object.freeze({ userCanManageOwn: true, userCanDeleteOwn: true, trashRetentionDays: null });

// Allowed fields for sortBy whitelist — prevents Prisma errors and injection
export const ALLOWED_SORT_FIELDS = new Set([
  'createdAt', 'updatedAt', 'originalName', 'status', 'finalCategory',
  'fileSize', 'pageCount', 'qualityScore', 'autoConfidence', 'validationStatus', 'processedAt',
]);
export const ALLOWED_SORT_DIRS = new Set(['asc', 'desc']);

// Costruisce il filtro Prisma `where` condiviso da lista, /ids e altri endpoint (single source of truth)
// Valori validi degli enum Prisma (schema_tenant.prisma). Un valore sconosciuto in query string
// faceva fallire la query con 500: ora produce semplicemente un risultato vuoto.
const DOCUMENT_STATUSES = new Set(['UPLOADED', 'ANALYZING_QUALITY', 'TEMPLATE_GENERATION', 'ROUTING', 'PROCESSING_OCR',
  'PROCESSING_LLM', 'CLASSIFIED', 'REVIEWING', 'EXTRACTING', 'VALIDATING', 'COMPLETED', 'FAILED', 'CANCELLED']);
const REVIEW_STATUSES = new Set(['NONE', 'UNDER_EVALUATION', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'BATCH_ANOMALY']);
const enumFilter = (value, allowed) => (allowed.has(value) ? value : { in: [] });

export function buildDocumentWhere(q, user) {
  const { status, category, search, dipartimentoId, progettoId, fascicoloId, areaId, dateFrom, dateTo, unassigned, reviewStatus, includeDeleted, templateId } = q;
  const where = {};
  if (status) where.status = enumFilter(status, DOCUMENT_STATUSES);
  if (category) where.finalCategory = category;
  if (templateId) where.templateId = templateId;
  if (search) {
    where.OR = [
      { originalName: { contains: search, mode: 'insensitive' } },
      { finalCategory: { contains: search, mode: 'insensitive' } },
      { rawText: { contains: search, mode: 'insensitive' } },
    ];
  }
  if (dipartimentoId) where.dipartimentoId = dipartimentoId;
  if (progettoId) where.progettoId = progettoId;
  if (fascicoloId) where.fascicoloId = fascicoloId;
  if (areaId) where.areaId = areaId;
  if (reviewStatus) where.reviewStatus = enumFilter(reviewStatus, REVIEW_STATUSES);
  if (unassigned === 'true') { where.dipartimentoId = null; where.progettoId = null; }
  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) where.createdAt.gte = new Date(dateFrom);
    if (dateTo) { const to = new Date(dateTo); to.setHours(23, 59, 59, 999); where.createdAt.lte = to; }
  }
  if (includeDeleted === 'true' && user.role === 'ADMIN') where.deletedAt = undefined;
  if (user.role === 'USER' && !user.canViewAllDocuments) where.uploadedById = user.userId;
  return where;
}

// RBAC operativo sui documenti (Fase 5): ADMIN/REVIEWER su tutto; USER solo sui propri upload
// (own-uploads: `uploadedById == userId`), se la policy del tenant lo consente.
// `action`: 'manage' (disposition/interrompi/assegna/restore) o 'delete' (soft-delete).
export function canManageDoc(user, doc, policy, action = 'manage') {
  if (!user || !doc) return false;
  if (user.role === 'ADMIN' || user.role === 'REVIEWER') return true;
  if (user.role === 'USER' && doc.uploadedById === user.userId) {
    if (action === 'delete') return policy ? policy.userCanDeleteOwn !== false : true;
    return policy ? policy.userCanManageOwn !== false : true;
  }
  return false;
}


// Scope condiviso per gli export multi-template (banco → export): sgancia l'export dal singolo
// progetto e accetta le facce dell'ambito — dipartimento/progetto/fascicolo/tipologia(categorie)/
// selezione(ids)/date. Vincoli fissi dell'export: solo documenti COMPLETED e (default) APPROVED.
export function buildExportBaseWhere(src, user) {
  const where = { deletedAt: null, status: 'COMPLETED' };
  // reviewStatus: default 'APPROVED' (export = dati approvati); 'ALL' rimuove il vincolo
  if (src.reviewStatus === 'ALL') { /* nessun filtro reviewStatus */ }
  else if (src.reviewStatus) where.reviewStatus = enumFilter(src.reviewStatus, REVIEW_STATUSES);
  else where.reviewStatus = 'APPROVED';

  if (src.progettoId) where.progettoId = src.progettoId;
  if (src.dipartimentoId) where.dipartimentoId = src.dipartimentoId;
  if (src.fascicoloId) where.fascicoloId = src.fascicoloId;
  if (src.areaId) where.areaId = src.areaId;
  if (src.unassigned === true || src.unassigned === 'true') { where.dipartimentoId = null; where.progettoId = null; }

  const cats = Array.isArray(src.category)
    ? src.category
    : (typeof src.category === 'string' && src.category ? src.category.split(',').map(s => s.trim()).filter(Boolean) : []);
  if (cats.length === 1) where.finalCategory = cats[0];
  else if (cats.length > 1) where.finalCategory = { in: cats };

  const ids = Array.isArray(src.ids)
    ? src.ids
    : (typeof src.ids === 'string' && src.ids ? src.ids.split(',').map(s => s.trim()).filter(Boolean) : []);
  if (ids.length > 0) where.id = { in: ids };

  if (src.dateFrom || src.dateTo) {
    where.createdAt = {};
    if (src.dateFrom) where.createdAt.gte = new Date(src.dateFrom);
    if (src.dateTo) { const to = new Date(src.dateTo); to.setHours(23, 59, 59, 999); where.createdAt.lte = to; }
  }
  // RBAC coerente col banco: USER senza canViewAllDocuments esporta solo i propri upload
  if (user && user.role === 'USER' && !user.canViewAllDocuments) where.uploadedById = user.userId;
  return where;
}


// Unisce la policy salvata in tenant.metadata.documentsPolicy ai default (permissivi).
export function mergeDocumentsPolicy(stored) {
  const base = { ...DEFAULT_DOCUMENTS_POLICY };
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) return { ...base, ...stored };
  return base;
}

// Applica un aggiornamento (body di PUT /settings/documents-policy) alla policy corrente:
// accetta solo booleani per i flag e un intero >= 0 per la retention (altrimenti null).
export function applyDocumentsPolicyUpdate(current, body = {}) {
  const updated = { ...(current || {}) };
  const { userCanManageOwn, userCanDeleteOwn, trashRetentionDays } = body;
  if (typeof userCanManageOwn === 'boolean') updated.userCanManageOwn = userCanManageOwn;
  if (typeof userCanDeleteOwn === 'boolean') updated.userCanDeleteOwn = userCanDeleteOwn;
  if (trashRetentionDays !== undefined) {
    const n = parseInt(trashRetentionDays, 10);
    updated.trashRetentionDays = (Number.isFinite(n) && n >= 0) ? n : null;
  }
  return updated;
}
