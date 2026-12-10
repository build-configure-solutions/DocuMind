import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { rebindTenantContext } from '../middleware/tenantMiddleware.js';
import { upload, MAX_UPLOAD_FILES } from '../middleware/upload.js';
import { prisma, systemPrisma } from '../config/database.js';
import { detectFileType } from '../utils/fileDetector.js';
import { digitalTextQualityScore, DIGITAL_TEXT_OCR_THRESHOLD } from '../utils/textQuality.js';
import path from 'path';
import fs from 'fs';
import { computeFileHash } from '../utils/fileHash.js';
import { getStorageProvider, azureSingleton, localSingleton, storageBackendLabel } from '../services/storage/index.js';
import { audit, AUDIT_ACTIONS } from '../services/auditService.js';
import { Parser } from 'json2csv';
import { SchemaMapper } from '../services/schemaMapper.js';
import { analyzeForensic, getForensicConfig, isCertifiedSource } from '../services/forensic/forensicService.js';
import {
  ALLOWED_SORT_FIELDS, ALLOWED_SORT_DIRS, buildDocumentWhere, canManageDoc, buildExportBaseWhere, mergeDocumentsPolicy,
} from '../services/documentScope.js';

/** Legge il backend storage scelto dall'admin per il tenant corrente (label: 'blob'|'s3'|'local') */
async function _getTenantStorageBackend(tenantSlug) {
  const shared = storageBackendLabel();
  if (!tenantSlug) return shared;
  try {
    const tenant = await systemPrisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { metadata: true },
    });
    const meta = (tenant?.metadata && typeof tenant.metadata === 'object') ? tenant.metadata : {};
    // Se c'è una scelta esplicita, usala; altrimenti il backend condiviso attivo.
    return meta.storageBackend || shared;
  } catch {
    return shared;
  }
}

const router = Router();

// POST /api/documents/upload - Upload documents (with duplicate detection)
router.post('/upload', authenticate, upload.array('files', MAX_UPLOAD_FILES), rebindTenantContext, async (req, res, next) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }
    // Ambito d'upload dal workspace: assegna i documenti al catalogo selezionato (#9)
    const upDip = req.body?.dipartimentoId || null;
    const upProg = req.body?.progettoId || null;
    const upFasc = req.body?.fascicoloId || null;
    const upArea = req.body?.areaId || null;

    const documents = [];
    const duplicates = [];

    // Pre-compute all hashes and find all potential duplicates in one query
    const fileHashes = await Promise.all(req.files.map(f => computeFileHash(f.path)));
    
    const existingDocs = await prisma.document.findMany({
      where: { 
        OR: [
          { fileHash: { in: fileHashes } },
          { OR: req.files.map(f => ({ originalName: f.originalname, fileSize: f.size })) }
        ]
      },
      select: { id: true, originalName: true, status: true, createdAt: true, fileHash: true, fileSize: true },
    });

    // Config forense del tenant (letta una volta sola per la richiesta). Opt-in: se disabilitata
    // tutto resta invariato (forensicStatus null → il gate non blocca).
    let tenantMeta = {};
    try {
      const t = await systemPrisma.tenant.findUnique({ where: { slug: req.tenantSlug }, select: { metadata: true } });
      tenantMeta = (t?.metadata && typeof t.metadata === 'object') ? t.metadata : {};
    } catch { /* default */ }
    const forensicConfig = getForensicConfig(tenantMeta);

    for (let i = 0; i < req.files.length; i++) {
      const file = req.files[i];
      const fileHash = fileHashes[i];

      // Check if duplicate exists in the pre-fetched list
      const existing = existingDocs.find(d => 
        d.fileHash === fileHash || 
        (d.originalName === file.originalname && d.fileSize === file.size)
      );

      if (existing) {
        // Remove the uploaded file since it's a duplicate
        try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ }
        duplicates.push({
          originalName: file.originalname,
          existingId: existing.id,
          existingName: existing.originalName,
          existingStatus: existing.status,
          uploadedAt: existing.createdAt,
        });
        continue;
      }

      const fileInfo = await detectFileType(file.path, file.mimetype);

      // Pre-analisi GRATUITA (locale) per i PDF digitali: qualità reale del testo estratto
      // + rotta consigliata, così la lista mostra qualità % e OCR-vs-PDFParse PRIMA di elaborare.
      // (Per i non-digitali resta null: la qualità immagine si calcola nello step di pipeline.)
      let preQualityScore = null;
      let preQualityDetails = null;
      if (fileInfo.isDigital && fileInfo.extractedText) {
        const tq = digitalTextQualityScore(fileInfo.extractedText, fileInfo.pageCount);
        const lowQuality = tq < DIGITAL_TEXT_OCR_THRESHOLD;
        preQualityScore = tq;
        preQualityDetails = {
          preAnalysis: true,
          textQuality: tq,
          recommendedRoute: lowQuality ? 'OCR' : 'LLM',
          recommendedEngine: lowQuality ? 'azure_di' : null,
        };
      }

      // Analisi forense Fase 1 (separata, sincrona, locale). Skip per fonte certificata.
      // Per upload manuale via UI la provenienza è 'manual'.
      let forensicStatus = null;
      let forensicReport = null;
      const docSource = 'manual';
      if (forensicConfig.enabled) {
        if (isCertifiedSource(docSource, forensicConfig.certifiedSources)) {
          forensicStatus = 'SKIPPED_CERTIFIED';
          forensicReport = { type: 'skipped', reason: 'certified_source', source: docSource, analyzedAt: new Date().toISOString() };
        } else {
          const fr = await analyzeForensic(file.path, file.mimetype, {
            fileName: file.originalname,
            signatureCheck: forensicConfig.signatureCheck,
            imageForensics: forensicConfig.imageForensics,
            copyMove: forensicConfig.copyMove,
            verifierUrl: process.env.SIGNATURE_VERIFIER_URL,
            timeoutMs: Number(process.env.SIGNATURE_VERIFIER_TIMEOUT_MS) || 15000,
          });
          forensicStatus = fr.status;
          forensicReport = fr.report;
        }
      }

      // Carica sullo storage condiviso secondo il backend del tenant (provider astratto:
      // local → ref nulla/filePath; azure/s3 → ref remota). Se il backend remoto non è
      // configurato, la factory ripiega su 'local' e uploadFile() restituisce null.
      const storageBackend = await _getTenantStorageBackend(req.tenantSlug);
      const provider = getStorageProvider({ tenantBackend: storageBackend === 'local' ? 'local' : undefined });
      const blobUrl = await provider.uploadFile(file.path, file.originalname, 'input');

      const doc = await prisma.document.create({
        data: {
          filename: file.filename,
          originalName: file.originalname,
          mimeType: file.mimetype,
          fileSize: file.size,
          filePath: file.path,
          fileHash,
          blobUrl,
          isDigital: fileInfo.isDigital,
          pageCount: fileInfo.pageCount,
          rawText: fileInfo.extractedText || null,
          qualityScore: preQualityScore,
          qualityDetails: preQualityDetails,
          forensicStatus,
          forensicReport,
          source: docSource,
          dipartimentoId: upDip,
          progettoId: upProg,
          fascicoloId: upFasc,
          areaId: upArea,
          uploadedById: req.user.userId,
          status: 'UPLOADED',
        },
      });

      documents.push(doc);
    }

    // Sprint 2.2: audit upload per ogni documento creato
    for (const doc of documents) {
      audit(req, AUDIT_ACTIONS.UPLOAD_DOCUMENT, 'Document', doc.id, {
        new: { originalName: doc.originalName, mimeType: doc.mimeType, fileSize: doc.fileSize, isDigital: doc.isDigital },
      });
    }

    // Emit socket event
    const io = req.app.get('io');
    if (io) {
      io.emit('documents-uploaded', { count: documents.length, userId: req.user.userId });
    }

    // If ALL files are duplicates, return 409
    if (documents.length === 0 && duplicates.length > 0) {
      return res.status(409).json({
        error: 'Tutti i documenti sono già stati caricati',
        duplicates,
      });
    }

    res.status(201).json({ documents, count: documents.length, duplicates });
  } catch (err) {
    next(err);
  }
});

// Policy documenti per-tenant (Fase 5 residui): tenant.metadata.documentsPolicy, cache 30s
// per evitare una lookup a ogni azione. Default permissivo (own-uploads abilitati).
const _docsPolicyCache = new Map();
async function getDocumentsPolicy(tenantSlug) {
  const now = Date.now();
  const hit = _docsPolicyCache.get(tenantSlug);
  if (hit && hit.exp > now) return hit.policy;
  let policy = mergeDocumentsPolicy(null);
  try {
    const t = await systemPrisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { metadata: true } });
    const dp = (t?.metadata && typeof t.metadata === 'object') ? t.metadata.documentsPolicy : null;
    policy = mergeDocumentsPolicy(dp);
  } catch { /* default permissivo */ }
  _docsPolicyCache.set(tenantSlug, { policy, exp: now + 30_000 });
  return policy;
}

// GET /api/documents/queue-counts — count per reviewStatus (for tab badges)
router.get('/queue-counts', authenticate, async (req, res, next) => {
  try {
    const statuses = ['UNDER_EVALUATION', 'UNDER_REVIEW', 'BATCH_ANOMALY', 'APPROVED', 'REJECTED'];
    // Scope = ambito corrente (dipartimento/progetto/fascicolo/tipologia/unassigned/ricerca/date + RBAC own),
    // SENZA reviewStatus (i conteggi sono per singolo reviewStatus). Riusa il filtro della lista.
    const { reviewStatus, ...scopeQuery } = req.query;
    const baseWhere = buildDocumentWhere(scopeQuery, req.user);
    const [groupedCounts, totalAll] = await Promise.all([
      prisma.document.groupBy({
        by: ['reviewStatus'],
        _count: { reviewStatus: true },
        where: { ...baseWhere, reviewStatus: { in: statuses } }
      }),
      prisma.document.count({ where: baseWhere })
    ]);
    
    const result = Object.fromEntries(statuses.map(s => [s, 0]));
    for (const group of groupedCounts) {
      if (group.reviewStatus) {
        result[group.reviewStatus] = group._count.reviewStatus;
      }
    }
    result.ALL = totalAll;
    res.json(result);
  } catch (err) { next(err); }
});

// GET /api/documents/categories — tipologie documentali distinte (per i filtri dinamici del banco)
router.get('/categories', authenticate, async (req, res, next) => {
  try {
    const where = { finalCategory: { not: null }, deletedAt: null };
    // Stessa visibilità della lista: l'USER senza accesso globale vede solo i propri documenti
    if (req.user.role === 'USER' && !req.user.canViewAllDocuments) {
      where.uploadedById = req.user.userId;
    }
    const rows = await prisma.document.findMany({
      where,
      distinct: ['finalCategory'],
      select: { finalCategory: true },
    });
    const categories = rows.map(r => r.finalCategory).filter(Boolean).sort((a, b) => a.localeCompare(b));
    res.json({ categories });
  } catch (err) { next(err); }
});

// GET /api/documents/ids — tutti gli ID che matchano i filtri correnti (per "seleziona tutti i risultati")
router.get('/ids', authenticate, async (req, res, next) => {
  try {
    const where = buildDocumentWhere(req.query, req.user);
    const rows = await prisma.document.findMany({ where, select: { id: true } });
    res.json({ ids: rows.map(r => r.id) });
  } catch (err) { next(err); }
});

// GET /api/documents/trash — Cestino (Fase 5): documenti soft-deleted. USER i propri, ADMIN/REVIEWER tutti.
// NB: definito PRIMA di `/:id` per non essere catturato dalla rotta parametrica.
router.get('/trash', authenticate, async (req, res, next) => {
  try {
    const where = { deletedAt: { not: null } };
    if (req.user.role === 'USER') where.uploadedById = req.user.userId;
    const documents = await prisma.document.findMany({
      where,
      orderBy: { deletedAt: 'desc' },
      take: 500,
      select: {
        id: true, originalName: true, finalCategory: true, status: true, reviewStatus: true,
        fileSize: true, pageCount: true, deletedAt: true, deletedById: true, uploadedById: true, createdAt: true,
      },
    });
    res.json({ documents });
  } catch (err) { next(err); }
});

// GET /api/documents - List documents with filters
router.get('/', authenticate, async (req, res, next) => {
  try {
    // Sanitize pagination: clamp page >= 1, limit in [1, 100]
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    // Whitelist sort params
    const sortBy = ALLOWED_SORT_FIELDS.has(req.query.sortBy) ? req.query.sortBy : 'createdAt';
    const sortDir = ALLOWED_SORT_DIRS.has(req.query.sortDir) ? req.query.sortDir : 'desc';

    const where = buildDocumentWhere(req.query, req.user);

    const [documents, total] = await Promise.all([
      prisma.document.findMany({
        where,
        orderBy: { [sortBy]: sortDir },
        skip,
        take: limit,
        include: {
          uploadedBy: { select: { id: true, username: true, displayName: true } },
          template: { select: { id: true, name: true, category: true } },
          dipartimento: { select: { id: true, nome: true } },
          progetto: { select: { id: true, nome: true } },
          fascicolo: { select: { id: true, nome: true } },
        },
      }),
      prisma.document.count({ where }),
    ]);

    res.json({
      documents,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/documents/export-csv - Esportazione CSV dinamica basata su template
router.get('/export-csv', authenticate, async (req, res, next) => {
  try {
    const { templateId, dateFrom, dateTo } = req.query;
    if (!templateId) return res.status(400).json({ error: 'templateId è obbligatorio' });

    const template = await prisma.documentTemplate.findUnique({
      where: { id: templateId, deletedAt: null }
    });
    if (!template) return res.status(404).json({ error: 'Template non trovato' });

    const where = {
      templateId,
      deletedAt: null,
      status: 'COMPLETED'
    };
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }

    const headers = SchemaMapper.extractHeaders(template.extractionSchema);
    const csvFields = ['_id', '_filename', '_data', ...headers.map(h => h.id)];

    const safeName = template.name.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    res.setHeader('Content-disposition', `attachment; filename=export_${safeName}.csv`);
    res.setHeader('Content-type', 'text/csv; charset=utf-8');

    // SCALE-5a: streaming a cursore. Con centinaia di migliaia di documenti per template
    // il vecchio findMany() di TUTTE le righe (con extractedFields JSON) andava in OOM.
    // Ora paginiamo a cursore e scriviamo i blocchi CSV man mano: output byte-identico
    // all'export non-streaming (header una sola volta, righe unite da '\n', niente coda).
    const BATCH = parseInt(process.env.EXPORT_BATCH_SIZE) || 500;
    let cursor = null;
    let first = true;
    let count = 0;
    for (;;) {
      const batch = await prisma.document.findMany({
        where,
        select: { id: true, originalName: true, extractedFields: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: BATCH,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      });
      if (batch.length === 0) break;

      const rows = batch.map(doc => ({
        _id: doc.id,
        _filename: doc.originalName,
        _data: doc.createdAt.toISOString(),
        ...SchemaMapper.flattenDocument(doc.extractedFields, headers),
      }));
      const chunk = new Parser({ fields: csvFields, header: first }).parse(rows);
      res.write(first ? chunk : '\n' + chunk);
      first = false;
      count += batch.length;
      cursor = batch[batch.length - 1].id;
      if (batch.length < BATCH) break;
    }
    // Nessun documento → scriviamo comunque la sola riga di header (comportamento invariato)
    if (first) {
      res.write(new Parser({ fields: csvFields }).parse([]));
    }

    audit(req, AUDIT_ACTIONS.EXPORT_DATA, 'DocumentTemplate', templateId, { method: 'CSV_EXPORT', count });
    res.end();
  } catch (err) {
    next(err);
  }
});

// POST /api/documents/export-csv-multi — Esportazione CSV da più template con campi selezionati
router.post('/export-csv-multi', authenticate, async (req, res, next) => {
  try {
    const { mode = 'union', joinField, dateFrom, dateTo, limit: rawLimit, progettoId, fascicoloId, selections,
            dipartimentoId, areaId, category, ids, unassigned, reviewStatus,
            arrayMode = 'wide', arrayMax: rawArrayMax, mergeNoKey = true, dropEmptyColumns = false } = req.body;

    if (!Array.isArray(selections) || selections.length === 0) {
      return res.status(400).json({ error: 'selections è obbligatorio e deve contenere almeno un elemento' });
    }
    for (const s of selections) {
      if (!s.templateId || !Array.isArray(s.fields) || s.fields.length === 0) {
        return res.status(400).json({ error: 'Ogni selezione deve avere templateId e almeno un campo' });
      }
    }
    if (mode === 'join' && !joinField) {
      return res.status(400).json({ error: 'joinField è obbligatorio in modalità join' });
    }
    if (arrayMode === 'long' && mode === 'join') {
      return res.status(400).json({ error: 'La modalità array "lungo" (una riga per elemento) non è compatibile con il Join' });
    }
    if ((mode === 'project' || mode === 'fascicolo') && !progettoId) {
      return res.status(400).json({ error: 'Le modalità "una riga per progetto/fascicolo" richiedono un progetto selezionato' });
    }

    const MAX_DOCS = parseInt(process.env.MULTI_EXPORT_MAX_DOCS) || 5000;
    const limit = Math.min(parseInt(rawLimit) || 1000, MAX_DOCS);
    const BATCH = parseInt(process.env.EXPORT_BATCH_SIZE) || 500;
    const ARRAY_MAX_CAP = parseInt(process.env.MULTI_EXPORT_ARRAY_MAX) || 50;
    const arrayMaxN = Math.min(Math.max(parseInt(rawArrayMax) || 5, 1), ARRAY_MAX_CAP);

    // Pre-flight: per ogni template separa i campi semplici dai sotto-campi array (id con `[].`)
    const templateMeta = [];
    for (const sel of selections) {
      const template = await prisma.documentTemplate.findUnique({ where: { id: sel.templateId, deletedAt: null } });
      if (!template) return res.status(404).json({ error: `Template non trovato: ${sel.templateId}` });
      const tree = SchemaMapper.extractFieldTree(template.extractionSchema);
      const plainTitle = new Map();
      const arrayChild = new Map(); // `${arrayId}[].${subId}` -> { arrayId, subId, title }
      for (const node of tree) {
        if (node.isArray) {
          for (const ch of node.children) arrayChild.set(ch.id, { arrayId: node.id, subId: ch.subId, title: ch.title });
        } else {
          plainTitle.set(node.id, node.title);
        }
      }
      const plain = [];
      const arrays = [];
      for (const fid of sel.fields) {
        const known = arrayChild.get(fid);
        const m = fid.match(/^(.+)\[\]\.(.+)$/);
        if (known) arrays.push(known);
        else if (m) arrays.push({ arrayId: m[1], subId: m[2], title: m[2] }); // sotto-campo array rilevato dai documenti
        else plain.push({ id: fid, title: plainTitle.get(fid) || fid });
      }
      templateMeta.push({ templateId: sel.templateId, templateName: sel.templateName || template.name, plain, arrays });
    }

    // In "project"/"fascicolo" (riga consolidata) e "join" gli array sono sempre in forma larga
    const arrModeEff = (mode === 'project' || mode === 'fascicolo' || mode === 'join') ? 'wide' : arrayMode;

    // Colonne CSV per template
    const colsOf = (meta) => {
      const cols = meta.plain.map(p => `${meta.templateName}__${p.id}`);
      if (arrModeEff === 'wide') {
        for (const a of meta.arrays) {
          for (let i = 0; i < arrayMaxN; i++) cols.push(`${meta.templateName}__${a.arrayId}_${i}_${a.subId}`);
        }
      } else {
        for (const a of meta.arrays) cols.push(`${meta.templateName}__${a.arrayId}_${a.subId}`);
      }
      return cols;
    };
    const fieldCols = templateMeta.flatMap(colsOf);
    const allCsvFields = mode === 'union'
      ? ['_template', '_filename', '_data', ...fieldCols]
      : mode === 'project'
      ? ['_progetto', ...fieldCols]
      : mode === 'fascicolo'
      ? ['_fascicolo', ...fieldCols]
      : ['_join_key', ...fieldCols];

    res.setHeader('Content-Disposition', 'attachment; filename=export_multi.csv');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');

    let first = true;
    let totalRows = 0;

    // Scope di base dell'ambito (dipartimento/progetto/fascicolo/tipologia/selezione/date) + RBAC
    const baseWhere = buildExportBaseWhere(
      { progettoId, fascicoloId, dipartimentoId, areaId, category, ids, unassigned, dateFrom, dateTo, reviewStatus },
      req.user
    );
    const NO_OVERRIDE = Symbol('no-override');
    const buildWhere = (templateId, fascIdOverride = NO_OVERRIDE) => {
      const where = { ...baseWhere, templateId };
      // Modalità "fascicolo": override esplicito del fascicolo (anche null = "senza fascicolo")
      if (fascIdOverride !== NO_OVERRIDE) where.fascicoloId = fascIdOverride;
      return where;
    };

    const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Numero di elementi di un array nel documento (per la modalità "lungo"): max indice presente + 1
    const arrayLen = (flat, arrayId) => {
      const re = new RegExp(`^${escapeRe(arrayId)}_(\\d+)_`);
      let max = -1;
      for (const k of Object.keys(flat)) {
        const m = k.match(re);
        if (m) { const idx = parseInt(m[1]); if (idx > max) max = idx; }
      }
      return max + 1;
    };
    // Imposta una cella; con gapOnly riempie solo se ancora vuota (most-recent-first vince)
    const setCell = (row, col, val, gapOnly) => {
      if (gapOnly && row[col] !== undefined && row[col] !== null && row[col] !== '') return;
      row[col] = val ?? null;
    };
    // Riempie le celle (semplici + array) di una riga, dato l'indice di elemento (usato solo in "lungo")
    const fillCells = (row, meta, flat, rowIdx, gapOnly = false) => {
      for (const p of meta.plain) setCell(row, `${meta.templateName}__${p.id}`, flat[p.id], gapOnly);
      if (arrModeEff === 'wide') {
        for (const a of meta.arrays) {
          for (let i = 0; i < arrayMaxN; i++) {
            setCell(row, `${meta.templateName}__${a.arrayId}_${i}_${a.subId}`, flat[`${a.arrayId}_${i}_${a.subId}`], gapOnly);
          }
        }
      } else {
        for (const a of meta.arrays) {
          setCell(row, `${meta.templateName}__${a.arrayId}_${a.subId}`, flat[`${a.arrayId}_${rowIdx}_${a.subId}`], gapOnly);
        }
      }
    };

    if (mode === 'union') {
      for (const meta of templateMeta) {
        let cursor = null;
        let fetched = 0;
        for (;;) {
          const remaining = limit - fetched;
          if (remaining <= 0) break;
          const batch = await prisma.document.findMany({
            where: buildWhere(meta.templateId),
            select: { id: true, originalName: true, extractedFields: true, createdAt: true },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: Math.min(BATCH, remaining),
            ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
          });
          if (batch.length === 0) break;
          const rows = [];
          for (const doc of batch) {
            const flat = SchemaMapper.flattenAll(doc.extractedFields);
            const base = { _template: meta.templateName, _filename: doc.originalName, _data: doc.createdAt.toISOString() };
            if (arrayMode === 'long' && meta.arrays.length > 0) {
              const n = Math.max(1, ...meta.arrays.map(a => arrayLen(flat, a.arrayId)));
              for (let r = 0; r < n; r++) {
                const row = { ...base };
                fillCells(row, meta, flat, r);
                rows.push(row);
              }
            } else {
              const row = { ...base };
              fillCells(row, meta, flat, 0);
              rows.push(row);
            }
          }
          const chunk = new Parser({ fields: allCsvFields, header: first }).parse(rows);
          res.write(first ? chunk : '\n' + chunk);
          first = false;
          fetched += batch.length;
          totalRows += rows.length;
          cursor = batch[batch.length - 1].id;
          if (batch.length < Math.min(BATCH, remaining)) break;
        }
      }
      if (first) res.write(new Parser({ fields: allCsvFields }).parse([]));

    } else if (mode === 'project') {
      // Una riga per progetto: per ogni tipo consolida i documenti del progetto
      // (most-recent-first, riempiendo i campi vuoti con i documenti precedenti).
      const progetto = progettoId
        ? await prisma.progetto.findUnique({ where: { id: progettoId }, select: { codice: true, nome: true } })
        : null;
      const row = { _progetto: progetto ? `${progetto.codice} — ${progetto.nome}` : (progettoId || '') };
      for (const meta of templateMeta) {
        let cursor = null;
        let fetched = 0;
        for (;;) {
          const remaining = limit - fetched;
          if (remaining <= 0) break;
          const batch = await prisma.document.findMany({
            where: buildWhere(meta.templateId),
            select: { id: true, extractedFields: true },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: Math.min(BATCH, remaining),
            ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
          });
          if (batch.length === 0) break;
          for (const doc of batch) {
            const flat = SchemaMapper.flattenAll(doc.extractedFields);
            fillCells(row, meta, flat, 0, true); // gapOnly: il più recente vince, i precedenti riempiono i vuoti
          }
          fetched += batch.length;
          cursor = batch[batch.length - 1].id;
          if (batch.length < Math.min(BATCH, remaining)) break;
        }
      }
      let outFields = allCsvFields;
      if (dropEmptyColumns) {
        const used = new Set(['_progetto']);
        for (const [k, v] of Object.entries(row)) if (v !== null && v !== undefined && v !== '') used.add(k);
        outFields = allCsvFields.filter(f => used.has(f));
      }
      res.write(new Parser({ fields: outFields }).parse([row]));
      totalRows = 1;

    } else if (mode === 'fascicolo') {
      // Una riga per fascicolo: come "project" ma iterato sui fascicoli del progetto.
      let groups;
      if (fascicoloId) {
        const f = await prisma.fascicolo.findUnique({ where: { id: fascicoloId }, select: { id: true, nome: true, codice: true } });
        groups = f ? [{ id: f.id, label: `${f.codice} — ${f.nome}` }] : [];
      } else {
        const fasc = await prisma.fascicolo.findMany({ where: { progettoId }, orderBy: { nome: 'asc' }, select: { id: true, nome: true, codice: true } });
        groups = fasc.map(f => ({ id: f.id, label: `${f.codice} — ${f.nome}` }));
        groups.push({ id: null, label: '(senza fascicolo)' }); // documenti del progetto non in un fascicolo
      }

      const rows = [];
      for (const g of groups) {
        const row = { _fascicolo: g.label };
        let any = false;
        for (const meta of templateMeta) {
          let cursor = null;
          let fetched = 0;
          for (;;) {
            const remaining = limit - fetched;
            if (remaining <= 0) break;
            const batch = await prisma.document.findMany({
              where: buildWhere(meta.templateId, g.id),
              select: { id: true, extractedFields: true },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              take: Math.min(BATCH, remaining),
              ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
            });
            if (batch.length === 0) break;
            for (const doc of batch) {
              const flat = SchemaMapper.flattenAll(doc.extractedFields);
              fillCells(row, meta, flat, 0, true); // gapOnly: il più recente vince
            }
            any = true;
            fetched += batch.length;
            cursor = batch[batch.length - 1].id;
            if (batch.length < Math.min(BATCH, remaining)) break;
          }
        }
        if (any) rows.push(row); // salta i fascicoli senza documenti
      }

      let outFields = allCsvFields;
      if (dropEmptyColumns) {
        const used = new Set(['_fascicolo']);
        for (const r of rows) for (const [k, v] of Object.entries(r)) if (v !== null && v !== undefined && v !== '') used.add(k);
        outFields = allCsvFields.filter(f => used.has(f));
      }
      for (let i = 0; i < rows.length; i += BATCH) {
        const slice = rows.slice(i, i + BATCH);
        const chunk = new Parser({ fields: outFields, header: first }).parse(slice);
        res.write(first ? chunk : '\n' + chunk);
        first = false;
        totalRows += slice.length;
      }
      if (first) res.write(new Parser({ fields: outFields }).parse([]));

    } else {
      // Join mode (solo "wide"): accumula in Map<joinKey, rowObj>
      const joinMap = new Map();
      for (const meta of templateMeta) {
        let cursor = null;
        let fetched = 0;
        for (;;) {
          const remaining = limit - fetched;
          if (remaining <= 0) break;
          const batch = await prisma.document.findMany({
            where: buildWhere(meta.templateId),
            select: { id: true, extractedFields: true },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: Math.min(BATCH, remaining),
            ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
          });
          if (batch.length === 0) break;
          for (const doc of batch) {
            const flat = SchemaMapper.flattenAll(doc.extractedFields);
            // La chiave usa l'id appiattito (gestisce campi annidati e resta coerente con la UI)
            const key = (flat[joinField] ?? '__no_key__').toString();
            const existing = joinMap.get(key) || { _join_key: key };
            fillCells(existing, meta, flat, 0, true); // most-recent-first: il più recente vince
            joinMap.set(key, existing);
            if (joinMap.size >= MAX_DOCS) break;
          }
          fetched += batch.length;
          cursor = batch[batch.length - 1].id;
          if (batch.length < Math.min(BATCH, remaining) || joinMap.size >= MAX_DOCS) break;
        }
      }
      // Accorpa i documenti senza valore chiave (__no_key__) nella riga dell'unico valore
      // reale presente (caso tipico: 1 progetto = 1 CUP). Con più chiavi reali è ambiguo → si lascia.
      if (mergeNoKey && joinMap.has('__no_key__')) {
        const realKeys = [...joinMap.keys()].filter(k => k !== '__no_key__');
        if (realKeys.length === 1) {
          const target = joinMap.get(realKeys[0]);
          const noKey = joinMap.get('__no_key__');
          for (const [col, val] of Object.entries(noKey)) {
            if (col === '_join_key') continue;
            if (target[col] === undefined || target[col] === null || target[col] === '') target[col] = val;
          }
          joinMap.delete('__no_key__');
        }
      }

      const entries = [...joinMap.values()];

      // Ometti le colonne completamente vuote (riduce drasticamente la larghezza del CSV)
      let outFields = allCsvFields;
      if (dropEmptyColumns) {
        const used = new Set(['_join_key']);
        for (const e of entries) {
          for (const [k, v] of Object.entries(e)) {
            if (v !== null && v !== undefined && v !== '') used.add(k);
          }
        }
        outFields = allCsvFields.filter(f => used.has(f));
      }

      // Serializza la Map in batch
      for (let i = 0; i < entries.length; i += BATCH) {
        const slice = entries.slice(i, i + BATCH);
        const chunk = new Parser({ fields: outFields, header: first }).parse(slice);
        res.write(first ? chunk : '\n' + chunk);
        first = false;
        totalRows += slice.length;
      }
      if (first) res.write(new Parser({ fields: outFields }).parse([]));
    }

    audit(req, AUDIT_ACTIONS.EXPORT_DATA, 'MultiTemplateExport', null, {
      method: 'CSV_MULTI_EXPORT', mode, arrayMode,
      templateIds: selections.map(s => s.templateId),
      count: totalRows,
    });
    res.end();
  } catch (err) {
    next(err);
  }
});

// GET /api/documents/project-export-meta — metadati per l'export multi-template di un progetto:
// template presenti tra i documenti APPROVATI del progetto (con i campi dello schema + conteggi)
// e un'anteprima dei dati reali estratti. Usato dal tab "Export Multi-Template".
router.get('/project-export-meta', authenticate, async (req, res, next) => {
  try {
    const { progettoId, fascicoloId, dipartimentoId, areaId, category, ids, unassigned, reviewStatus, dateFrom, dateTo } = req.query;

    // Scope dell'ambito (nessun progetto obbligatorio): dipartimento/progetto/fascicolo/area/tipologia/selezione/date
    const where = buildExportBaseWhere(
      { progettoId, fascicoloId, dipartimentoId, areaId, category, ids, unassigned, dateFrom, dateTo, reviewStatus },
      req.user
    );

    // Template distinti presenti tra i documenti approvati del progetto (+ conteggio)
    const grouped = await prisma.document.groupBy({
      by: ['templateId'],
      where,
      _count: { _all: true },
    });
    const counts = new Map();
    for (const g of grouped) {
      if (g.templateId) counts.set(g.templateId, g._count._all);
    }
    const templateIds = [...counts.keys()];

    let templates = [];
    if (templateIds.length > 0) {
      const tpls = await prisma.documentTemplate.findMany({
        where: { id: { in: templateIds }, deletedAt: null },
      });
      const SAMPLE = parseInt(process.env.MULTI_EXPORT_FIELD_SAMPLE) || 25;
      for (const t of tpls) {
        const schemaTree = SchemaMapper.extractFieldTree(t.extractionSchema);
        // Campi REALMENTE presenti nei documenti: lo schema del template può essere vuoto o
        // parziale, ma l'estrazione popola extractedFields dalla skill di categoria. Uniamo i due.
        const sampleDocs = await prisma.document.findMany({
          where: { ...where, templateId: t.id },
          select: { extractedFields: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: SAMPLE,
        });
        let dataTree = [];
        for (const d of sampleDocs) {
          dataTree = SchemaMapper.mergeFieldTrees(dataTree, SchemaMapper.inferFieldTree(d.extractedFields));
        }
        const fields = SchemaMapper.mergeFieldTrees(schemaTree, dataTree, { markData: true });
        templates.push({
          templateId: t.id,
          templateName: t.name,
          category: t.category,
          docCount: counts.get(t.id) || 0,
          fields,
        });
      }
    }

    // Anteprima: primi N documenti approvati, con i campi estratti appiattiti (inclusi i primi
    // elementi degli array di oggetti, limitati per non gonfiare il payload).
    const PREVIEW_N = parseInt(process.env.MULTI_EXPORT_PREVIEW_ROWS) || 10;
    const PREVIEW_ARRAY_N = parseInt(process.env.MULTI_EXPORT_PREVIEW_ARRAY) || 3;
    const previewDocs = await prisma.document.findMany({
      where,
      select: { id: true, originalName: true, createdAt: true, templateId: true, extractedFields: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: PREVIEW_N,
    });
    const preview = previewDocs.map(doc => {
      const all = SchemaMapper.flattenAll(doc.extractedFields);
      const values = {};
      for (const [k, v] of Object.entries(all)) {
        const m = k.match(/_(\d+)_/);
        if (m && parseInt(m[1]) >= PREVIEW_ARRAY_N) continue; // limita gli elementi array in anteprima
        values[k] = (typeof v === 'string' && v.length > 300) ? v.slice(0, 300) + '…' : v;
      }
      return {
        _docId: doc.id,
        _templateId: doc.templateId,
        _filename: doc.originalName,
        _data: doc.createdAt.toISOString(),
        values,
      };
    });

    const totalDocs = [...counts.values()].reduce((a, b) => a + b, 0);
    res.json({ templates, preview, totalDocs });
  } catch (err) {
    next(err);
  }
});

// GET /api/documents/:id/file — stream the original file inline (for PDF viewer)
router.get('/:id/file', authenticate, async (req, res, next) => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { filePath: true, blobUrl: true, mimeType: true, originalName: true, uploadedById: true },
    });

    if (!document) return res.status(404).json({ error: 'Document not found' });

    if (req.user.role === 'USER' && !req.user.canViewAllDocuments && document.uploadedById !== req.user.userId) {
      return res.status(403).json({ error: 'Accesso negato' });
    }

    const contentType = document.mimeType || 'application/pdf';
    const encodedName = encodeURIComponent(document.originalName || 'document');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="${encodedName}"`);
    res.setHeader('Cache-Control', 'private, max-age=3600');

    // Storage remoto (Azure/S3): stream autenticato dal provider, se il doc ha una ref.
    if (document.blobUrl) {
      try {
        const remote = await azureSingleton().getStream(document);
        if (remote) {
          remote.pipe(res);
          return;
        }
        // stream non disponibile → fallback locale
      } catch (blobErr) {
        console.warn('[documents/file] Remote stream failed, trying local fallback:', blobErr.message);
      }
    }

    // Fallback filesystem locale — il LocalProvider applica gli stessi candidate-path storici.
    const localStream = await localSingleton().getStream(document);
    if (localStream) {
      localStream.pipe(res);
      return;
    }

    console.warn('[documents/file] File non trovato. filePath DB:', document.filePath);
    res.status(404).json({ error: 'File non trovato su disco' });
  } catch (err) { next(err); }
});

// GET /api/documents/:id - Get document detail
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
      include: {
        uploadedBy: { select: { id: true, username: true, displayName: true } },
        template: true,
        processingLogs: { orderBy: { createdAt: 'asc' } },
        dipartimento: { select: { id: true, nome: true } },
        progetto: { select: { id: true, nome: true } },
        feedbacks: {
          orderBy: { createdAt: 'desc' },
          include: { author: { select: { displayName: true, role: true } } }
        },
        complianceResults: {
          include: { control: { select: { name: true, severity: true, fieldPath: true, operator: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    // Visibility restriction for standard USER without global access
    if (req.user.role === 'USER' && !req.user.canViewAllDocuments && document.uploadedById !== req.user.userId) {
      return res.status(403).json({ error: 'Accesso negato. Non hai i permessi per visualizzare i documenti di altri utenti.' });
    }

    res.json(document);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/documents/bulk — Sprint 2.1: soft-delete multiplo
router.delete('/bulk', authenticate, async (req, res, next) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids must be a non-empty array' });
    }
    if (ids.length > 500) {
      return res.status(400).json({ error: 'Maximum 500 documents per bulk delete' });
    }

    // Fase 5: USER elimina in blocco SOLO i propri upload (se la policy lo consente); i non-propri vengono ignorati
    const where = { id: { in: ids }, deletedAt: null };
    if (req.user.role === 'USER') {
      const policy = await getDocumentsPolicy(req.tenantSlug);
      if (policy.userCanDeleteOwn === false) return res.status(403).json({ error: 'Permessi insufficienti.' });
      where.uploadedById = req.user.userId;
    }

    const now = new Date();
    const result = await prisma.document.updateMany({
      where,
      data: { deletedAt: now, deletedById: req.user.userId },
    });

    res.json({ softDeleted: result.count, total: ids.length });
  } catch (err) {
    next(err);
  }
});

// POST /api/documents/bulk-disposition — approva / rifiuta / invia in revisione / riapri in blocco
router.post('/bulk-disposition', authenticate, async (req, res, next) => {
  try {
    const { ids, action, note } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'ids must be a non-empty array' });
    if (ids.length > 500) return res.status(400).json({ error: 'Massimo 500 documenti per operazione' });
    const STATUS_MAP = {
      approve:     { reviewStatus: 'APPROVED',         feedbackAction: 'APPROVE',     defaultNote: 'Documento approvato.' },
      reject:      { reviewStatus: 'REJECTED',         feedbackAction: 'REJECT',      defaultNote: 'Documento rifiutato.' },
      send_review: { reviewStatus: 'UNDER_REVIEW',     feedbackAction: 'SEND_REVIEW', defaultNote: 'Inviato in revisione.' },
      reopen:      { reviewStatus: 'UNDER_EVALUATION', feedbackAction: 'REOPEN',      defaultNote: 'Riaperto per rivalutazione.' },
    };
    if (!STATUS_MAP[action]) return res.status(400).json({ error: `Azione non valida. Valori: ${Object.keys(STATUS_MAP).join(', ')}` });

    // Fase 5: USER dispone in blocco SOLO sui propri upload (se la policy lo consente); i non-propri vengono ignorati
    let targetIds = ids;
    if (req.user.role === 'USER') {
      const policy = await getDocumentsPolicy(req.tenantSlug);
      if (policy.userCanManageOwn === false) return res.status(403).json({ error: 'Permessi insufficienti.' });
      const owned = await prisma.document.findMany({ where: { id: { in: ids }, uploadedById: req.user.userId }, select: { id: true } });
      targetIds = owned.map(d => d.id);
    }

    const { reviewStatus, feedbackAction, defaultNote } = STATUS_MAP[action];
    const message = note?.trim() || defaultNote;
    const results = await Promise.allSettled(targetIds.map(id => prisma.document.update({
      where: { id },
      data: {
        reviewStatus,
        ...(action === 'send_review' && { reviewCycles: { increment: 1 } }),
        feedbacks: { create: { authorId: req.user.userId, message, action: feedbackAction } },
      },
    })));
    const updated = results.filter(r => r.status === 'fulfilled').length;
    const io = req.app.get('io');
    if (io) io.emit('global-document-update', { event: `bulk-${action}`, reviewStatus });
    res.json({ updated, total: ids.length });
  } catch (err) { next(err); }
});

// DELETE /api/documents/:id — Sprint 2.1: soft-delete
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const document = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!document) return res.status(404).json({ error: 'Document not found' });
    // Fase 5: soft-delete (→ Cestino). USER solo sui propri upload (se la policy lo consente); ADMIN/REVIEWER su tutto.
    const policy = await getDocumentsPolicy(req.tenantSlug);
    if (!canManageDoc(req.user, document, policy, 'delete')) return res.status(403).json({ error: 'Permessi insufficienti.' });
    if (document.deletedAt) return res.status(409).json({ error: 'Documento già nel cestino.' });

    await prisma.document.update({
      where: { id: req.params.id },
      data: { deletedAt: new Date(), deletedById: req.user.userId },
    });

    // Sprint 2.2: audit log
    audit(req, AUDIT_ACTIONS.DELETE_DOCUMENT, 'Document', req.params.id, {
      old: { originalName: document.originalName, status: document.status, finalCategory: document.finalCategory },
    });

    res.json({ softDeleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// POST /api/documents/:id/restore — ripristina dal Cestino (Fase 5). USER i propri, ADMIN/REVIEWER tutti.
router.post('/:id/restore', authenticate, async (req, res, next) => {
  try {
    // NB: findUnique restituisce null per i doc nel cestino (soft-delete extension) → filtriamo
    // esplicitamente deletedAt not null con findFirst (l'extension rispetta l'override esplicito).
    const doc = await prisma.document.findFirst({ where: { id: req.params.id, deletedAt: { not: null } }, select: { id: true, uploadedById: true } });
    if (!doc) return res.status(404).json({ error: 'Documento non trovato nel cestino.' });
    const policy = await getDocumentsPolicy(req.tenantSlug);
    if (!canManageDoc(req.user, doc, policy)) return res.status(403).json({ error: 'Permessi insufficienti.' });
    await prisma.document.update({ where: { id: req.params.id }, data: { deletedAt: null, deletedById: null } });
    audit(req, AUDIT_ACTIONS.RESTORE_DOCUMENT, 'Document', req.params.id, { restored: true });
    res.json({ restored: true, id: req.params.id });
  } catch (err) { next(err); }
});

// DELETE /api/documents/:id/purge — eliminazione DEFINITIVA (hard) dal Cestino. Solo ADMIN.
// Cascade su ProcessingLog/feedback/compliance (FK). Il file su storage resta (pulizia via retention).
router.delete('/:id/purge', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    // findFirst con deletedAt esplicito: findUnique restituirebbe null per i doc nel cestino (soft-delete extension)
    const doc = await prisma.document.findFirst({ where: { id: req.params.id, deletedAt: { not: null } }, select: { id: true, originalName: true, status: true, finalCategory: true } });
    if (!doc) return res.status(404).json({ error: 'Documento non trovato nel cestino.' });
    await prisma.document.delete({ where: { id: req.params.id } });
    audit(req, AUDIT_ACTIONS.DELETE_DOCUMENT, 'Document', req.params.id, { hardDeleted: true, old: { originalName: doc.originalName, status: doc.status, finalCategory: doc.finalCategory } });
    res.json({ purged: true, id: req.params.id });
  } catch (err) {
    if (err?.code === 'P2003') return res.status(409).json({ error: 'Eliminazione definitiva non riuscita: migrazione del tenant non aggiornata (cascade ProcessingLog). Eseguire scripts/migrate-tenants.mjs.' });
    next(err);
  }
});

// POST /api/documents/trash/empty — svuota il Cestino (hard-delete di tutti i soft-deleted). Solo ADMIN.
router.post('/trash/empty', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const result = await prisma.document.deleteMany({ where: { deletedAt: { not: null } } });
    audit(req, AUDIT_ACTIONS.DELETE_DOCUMENT, 'Document', null, { emptiedTrash: true, count: result.count });
    res.json({ emptied: true, count: result.count });
  } catch (err) {
    if (err?.code === 'P2003') return res.status(409).json({ error: 'Svuotamento non riuscito: migrazione del tenant non aggiornata (cascade ProcessingLog). Eseguire scripts/migrate-tenants.mjs.' });
    next(err);
  }
});

// POST /api/documents/:id/cancel - richiede lo STOP della pipeline di analisi.
// Cancellazione cooperativa: il documento passa subito a CANCELLED e la pipeline
// in corso si ferma al prossimo confine di step (non si interrompe un OCR/LLM a metà).
router.post('/:id/cancel', authenticate, async (req, res, next) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { id: true, status: true, uploadedById: true, originalName: true },
    });
    if (!doc) return res.status(404).json({ error: 'Document not found' });

    // Un USER non privilegiato può fermare solo i propri documenti
    if (req.user.role === 'USER' && !req.user.canViewAllDocuments && doc.uploadedById !== req.user.userId) {
      return res.status(403).json({ error: 'Accesso negato.' });
    }

    if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(doc.status)) {
      return res.status(409).json({ error: `Documento già in stato ${doc.status}: impossibile interrompere.` });
    }

    const updated = await prisma.document.update({
      where: { id: req.params.id },
      data: { cancelRequestedAt: new Date(), status: 'CANCELLED' },
      select: { id: true, status: true },
    });

    audit(req, AUDIT_ACTIONS.CANCEL_PROCESSING, 'Document', req.params.id, {
      old: { status: doc.status }, new: { status: 'CANCELLED' },
    });

    res.json({ cancelled: true, id: updated.id, status: updated.status });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/documents/:id/fields - Update individual extracted fields
router.patch('/:id/fields', authenticate, async (req, res, next) => {
  try {
    const { fields } = req.body;
    if (!fields || typeof fields !== 'object') {
      return res.status(400).json({ error: 'fields must be an object' });
    }

    const doc = await prisma.document.findUnique({ where: { id: req.params.id }, select: { extractedFields: true, uploadedById: true } });
    if (!doc) return res.status(404).json({ error: 'Document not found' });

    if (req.user.role === 'USER' && !req.user.canViewAllDocuments && doc.uploadedById !== req.user.userId) {
      return res.status(403).json({ error: 'Accesso negato.' });
    }

    const merged = { ...(doc.extractedFields || {}), ...fields };
    const updated = await prisma.document.update({
      where: { id: req.params.id },
      data: { extractedFields: merged },
    });

    // Sprint 2.2: audit override campi estratti
    audit(req, AUDIT_ACTIONS.OVERRIDE_EXTRACTION, 'Document', req.params.id, {
      old: { extractedFields: doc.extractedFields },
      new: { extractedFields: merged },
    });

    res.json({ extractedFields: updated.extractedFields });
  } catch (err) {
    next(err);
  }
});

// POST /api/documents/:id/approve - REVIEWER/ADMIN approva il documento
router.post('/:id/approve', authenticate, async (req, res, next) => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    // Fase 5: USER può approvare solo i propri upload (se la policy lo consente)
    const policy = await getDocumentsPolicy(req.tenantSlug);
    if (!canManageDoc(req.user, doc, policy)) return res.status(403).json({ error: 'Permessi insufficienti.' });

    const updated = await prisma.document.update({
      where: { id: req.params.id },
      data: {
        reviewStatus: 'APPROVED',
        feedbacks: {
          create: {
            authorId: req.user.userId,
            message: req.body.note || 'Documento approvato.',
            action: 'APPROVE',
          },
        },
      },
    });

    const io = req.app.get('io');
    if (io) io.emit('global-document-update', { docId: req.params.id, event: 'approved' });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// POST /api/documents/:id/disposition — unified approve / reject / send_review / reopen
router.post('/:id/disposition', authenticate, async (req, res, next) => {
  try {
    const { action, note } = req.body;
    const VALID_ACTIONS = ['approve', 'reject', 'send_review', 'reopen'];
    if (!VALID_ACTIONS.includes(action)) return res.status(400).json({ error: `Azione non valida. Valori: ${VALID_ACTIONS.join(', ')}` });

    const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!doc) return res.status(404).json({ error: 'Documento non trovato.' });
    // Fase 5: USER può disporre (approva/rifiuta/invia-revisione/riapri) solo sui propri upload (se la policy lo consente)
    const policy = await getDocumentsPolicy(req.tenantSlug);
    if (!canManageDoc(req.user, doc, policy)) return res.status(403).json({ error: 'Permessi insufficienti.' });

    const STATUS_MAP = {
      approve:     { reviewStatus: 'APPROVED',         feedbackAction: 'APPROVE',      defaultNote: 'Documento approvato.' },
      reject:      { reviewStatus: 'REJECTED',         feedbackAction: 'REJECT',       defaultNote: 'Documento rifiutato.' },
      send_review: { reviewStatus: 'UNDER_REVIEW',     feedbackAction: 'SEND_REVIEW',  defaultNote: 'Inviato in revisione.' },
      reopen:      { reviewStatus: 'UNDER_EVALUATION', feedbackAction: 'REOPEN',       defaultNote: 'Riaperto per rivalutazione.' },
    };

    const { reviewStatus, feedbackAction, defaultNote } = STATUS_MAP[action];

    const updated = await prisma.document.update({
      where: { id: req.params.id },
      data: {
        reviewStatus,
        ...(action === 'send_review' && { reviewCycles: { increment: 1 } }),
        feedbacks: {
          create: {
            authorId: req.user.userId,
            message: note?.trim() || defaultNote,
            action: feedbackAction,
          },
        },
      },
    });

    const io = req.app.get('io');
    if (io) io.emit('global-document-update', { docId: req.params.id, event: action, reviewStatus });

    res.json(updated);
  } catch (err) { next(err); }
});

// PUT /api/documents/:id/template - Assign template and optionally rerun from extraction
router.put('/:id/template', authenticate, async (req, res, next) => {
  try {
    const { templateId } = req.body;
    const docId = req.params.id;

    const doc = await prisma.document.findUnique({ where: { id: docId } });
    if (!doc) return res.status(404).json({ error: 'Document not found' });

    const template = await prisma.documentTemplate.findUnique({ where: { id: templateId } });
    if (!template) return res.status(404).json({ error: 'Template not found' });
    if (template.deletedAt) return res.status(410).json({ error: 'Template eliminato: ripristinarlo prima di associarlo a un documento.' });

    const updated = await prisma.document.update({
      where: { id: docId },
      data: { templateId },
      include: {
        template: { select: { id: true, name: true, category: true } },
      }
    });

    res.json({ document: updated, templateAssigned: true });
  } catch (err) {
    next(err);
  }
});

// GET /api/documents/:id/export - Export OCR and LLM JSON results
router.get('/:id/export', authenticate, async (req, res, next) => {
  try {
    const document = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { originalName: true, rawText: true, extractedFields: true, uploadedById: true }
    });

    if (!document) return res.status(404).json({ error: 'Document not found' });

    // Visibility restriction
    if (req.user.role === 'USER' && !req.user.canViewAllDocuments && document.uploadedById !== req.user.userId) {
      return res.status(403).json({ error: 'Accesso negato.' });
    }

    const exportData = {
      filename: document.originalName,
      ocr_result: document.rawText,
      final_extraction: document.extractedFields || {}
    };

    const safeName = document.originalName.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    res.setHeader('Content-disposition', `attachment; filename=export_${safeName}.json`);
    res.setHeader('Content-type', 'application/json');
    res.write(JSON.stringify(exportData, null, 2));
    res.end();
  } catch (err) {
    next(err);
  }
});

// POST /api/documents/bulk-export - Export multiple JSON results in bulk
router.post('/bulk-export', authenticate, async (req, res, next) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids must be a non-empty array' });
    }

    // Visibility restriction (immutata)
    const baseWhere = {};
    if (req.user.role === 'USER' && !req.user.canViewAllDocuments) {
      baseWhere.uploadedById = req.user.userId;
    }

    // SCALE-5a: streaming dell'array JSON a blocchi sugli id richiesti. `rawText` può pesare
    // molto per documento: caricare in memoria l'intera selezione (potenzialmente migliaia di
    // doc) andava in OOM. Ora paginiamo gli id e scriviamo gli elementi man mano. Gli id sono
    // deduplicati → stessa semantica del precedente `id IN (...)`.
    const uniqueIds = [...new Set(ids)];
    const BATCH = parseInt(process.env.EXPORT_BATCH_SIZE) || 500;

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.write('[');
    let first = true;
    for (let i = 0; i < uniqueIds.length; i += BATCH) {
      const chunkIds = uniqueIds.slice(i, i + BATCH);
      const documents = await prisma.document.findMany({
        where: { ...baseWhere, id: { in: chunkIds } },
        select: { id: true, originalName: true, rawText: true, extractedFields: true }
      });
      for (const doc of documents) {
        const item = {
          id: doc.id,
          filename: doc.originalName,
          data: {
            filename: doc.originalName,
            ocr_result: doc.rawText,
            final_extraction: doc.extractedFields || {}
          }
        };
        res.write((first ? '' : ',') + JSON.stringify(item));
        first = false;
      }
    }
    res.write(']');
    res.end();
  } catch (err) {
    next(err);
  }
});

export default router;
