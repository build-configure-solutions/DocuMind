import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { prisma, systemPrisma } from '../config/database.js';
import { audit, AUDIT_ACTIONS } from '../services/auditService.js';
import { getTenantForensicConfig } from '../middleware/forensicGate.js';
import { getForensicConfig, FORENSIC_BLOCKING_STATES, analyzeForensic, isForensicCleared } from '../services/forensic/forensicService.js';
import { getStorageProvider } from '../services/storage/index.js';
import { runPostClassificationPipeline } from '../services/pipelineOrchestrator.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('forensicRoute');

const router = Router();

// Stati forensi che richiedono attenzione (coda anomalie).
const BLOCKING_STATES = FORENSIC_BLOCKING_STATES;

// GET /api/forensic/anomalies — coda anomalie forensi (documenti bloccati/da gestire)
router.get('/anomalies', authenticate, async (req, res, next) => {
  try {
    const docs = await prisma.document.findMany({
      where: { forensicStatus: { in: BLOCKING_STATES }, deletedAt: null },
      select: {
        id: true, originalName: true, forensicStatus: true, forensicReport: true,
        source: true, createdAt: true, finalCategory: true, status: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({ anomalies: docs, count: docs.length });
  } catch (err) { next(err); }
});

// GET /api/forensic/config — config forense del tenant
router.get('/config', authenticate, async (req, res, next) => {
  try {
    res.json(await getTenantForensicConfig(req.tenantSlug));
  } catch (err) { next(err); }
});

// PUT /api/forensic/config (ADMIN) — aggiorna tenant.metadata.forensic
router.put('/config', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { enabled, blockOnWarning, certifiedSources, signatureCheck, signatureRequiredCategories, imageForensics, copyMove } = req.body || {};
    const t = await systemPrisma.tenant.findUnique({ where: { slug: req.tenantSlug }, select: { id: true, metadata: true } });
    if (!t) return res.status(404).json({ error: 'Tenant non trovato' });
    const meta = (t.metadata && typeof t.metadata === 'object') ? t.metadata : {};
    const cur = getForensicConfig(meta);
    const updated = {
      enabled: typeof enabled === 'boolean' ? enabled : cur.enabled,
      blockOnWarning: typeof blockOnWarning === 'boolean' ? blockOnWarning : cur.blockOnWarning,
      certifiedSources: Array.isArray(certifiedSources) ? certifiedSources.map(String) : cur.certifiedSources,
      signatureCheck: typeof signatureCheck === 'boolean' ? signatureCheck : cur.signatureCheck,
      signatureRequiredCategories: Array.isArray(signatureRequiredCategories) ? signatureRequiredCategories.map(String) : cur.signatureRequiredCategories,
      imageForensics: typeof imageForensics === 'boolean' ? imageForensics : cur.imageForensics,
      copyMove: typeof copyMove === 'boolean' ? copyMove : cur.copyMove,
    };
    await systemPrisma.tenant.update({ where: { id: t.id }, data: { metadata: { ...meta, forensic: updated } } });
    audit(req, AUDIT_ACTIONS.UPDATE_SETTINGS, 'TenantForensicConfig', t.id, { new: updated });
    res.json(updated);
  } catch (err) { next(err); }
});

// POST /api/forensic/:id/override (ADMIN) — sblocco autorizzato di un documento bloccato
router.post('/:id/override', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { reason } = req.body || {};
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { id: true, forensicStatus: true, forensicReport: true, status: true, finalCategory: true },
    });
    if (!doc) return res.status(404).json({ error: 'Documento non trovato' });
    const prevStatus = doc.forensicStatus;
    const report = (doc.forensicReport && typeof doc.forensicReport === 'object') ? doc.forensicReport : {};
    const updated = await prisma.document.update({
      where: { id: doc.id },
      data: {
        forensicStatus: 'OVERRIDDEN',
        forensicReport: { ...report, override: { by: req.user.userId, reason: reason || null, prevStatus, at: new Date().toISOString() } },
      },
      select: { id: true, forensicStatus: true },
    });
    audit(req, AUDIT_ACTIONS.FORENSIC_OVERRIDE, 'Document', doc.id, { new: { forensicStatus: 'OVERRIDDEN', reason: reason || null, prevStatus } });

    // Riprende la pipeline se era ferma per il solo blocco forense: un doc bloccato dal
    // forense è già CLASSIFIED e NON necessita revisione (nell'orchestrator il ramo
    // forensicBlocked è raggiunto solo con needsReview=false). Senza questo, lo stato
    // resterebbe "classified" dopo lo sblocco.
    let resumed = false;
    if (doc.status === 'CLASSIFIED' && doc.finalCategory && BLOCKING_STATES.includes(prevStatus)) {
      resumed = true;
      const io = req.app.get('io');
      const docId = doc.id;
      const emitStep = (stepKey, status, data = {}) => {
        if (io) {
          io.to(`doc-${docId}`).emit('pipeline-step-update', { step: stepKey, status, ...data, timestamp: new Date().toISOString() });
          io.emit('global-document-update', { docId, stepKey, status });
        }
      };
      runPostClassificationPipeline(docId, { emitStep }).catch((err) => {
        log.error({ err: err.message, docId }, 'Ripresa pipeline post-override forense fallita');
        if (io) io.to(`doc-${docId}`).emit('pipeline-error', { error: err.message });
      });
    }

    res.json({ ...updated, resumed });
  } catch (err) { next(err); }
});

// POST /api/forensic/:id/reanalyze (ADMIN) — ri-esegue l'analisi forense sul file del documento
// con le regole e la configurazione ATTUALI del tenant (es. dopo un aggiornamento dei controlli),
// senza doverlo eliminare e ricaricare. Sostituisce esito e report (anche un override precedente,
// che resta tracciato in Audit Log). Se il documento era bloccato solo dal forense e ora passa,
// la pipeline riprende come dopo un override.
router.post('/:id/reanalyze', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const cfg = await getTenantForensicConfig(req.tenantSlug);
    if (!cfg.enabled) return res.status(409).json({ error: 'Analisi forense non attiva per questo tenant (Impostazioni → Forense).' });

    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { id: true, originalName: true, mimeType: true, filePath: true, blobUrl: true, forensicStatus: true, status: true, finalCategory: true },
    });
    if (!doc) return res.status(404).json({ error: 'Documento non trovato' });

    const provider = getStorageProvider();
    let local;
    try {
      local = await provider.ensureLocal(doc); // file in chiaro su disco (decifra se cifrato a riposo)
    } catch (err) {
      log.warn({ err: err.message, docId: doc.id }, 'Rianalisi forense: file non disponibile');
      return res.status(409).json({ error: 'File originale non disponibile: impossibile rianalizzare.' });
    }
    let fr;
    try {
      fr = await analyzeForensic(local.path, doc.mimeType, {
        fileName: doc.originalName,
        signatureCheck: cfg.signatureCheck,
        imageForensics: cfg.imageForensics,
        copyMove: cfg.copyMove,
        verifierUrl: process.env.SIGNATURE_VERIFIER_URL,
        timeoutMs: Number(process.env.SIGNATURE_VERIFIER_TIMEOUT_MS) || 15000,
      });
    } finally {
      try { local.cleanup?.(); } catch { /* noop */ }
    }

    const prevStatus = doc.forensicStatus;
    const report = { ...fr.report, reanalyzed: { by: req.user.userId, prevStatus, at: new Date().toISOString() } };
    const updated = await prisma.document.update({
      where: { id: doc.id },
      data: { forensicStatus: fr.status, forensicReport: report },
      select: { id: true, forensicStatus: true, forensicReport: true },
    });
    audit(req, AUDIT_ACTIONS.FORENSIC_REANALYZE, 'Document', doc.id, {
      old: { forensicStatus: prevStatus }, new: { forensicStatus: fr.status, riskLevel: fr.riskLevel },
    });

    // Era fermo solo per il forense e ora passa → riprendi la pipeline (stessa logica dell'override).
    let resumed = false;
    const wasBlocked = BLOCKING_STATES.includes(prevStatus);
    if (wasBlocked && isForensicCleared(fr.status, { blockOnWarning: cfg.blockOnWarning })
        && doc.status === 'CLASSIFIED' && doc.finalCategory) {
      resumed = true;
      const io = req.app.get('io');
      const docId = doc.id;
      const emitStep = (stepKey, status, data = {}) => {
        if (io) {
          io.to(`doc-${docId}`).emit('pipeline-step-update', { step: stepKey, status, ...data, timestamp: new Date().toISOString() });
          io.emit('global-document-update', { docId, stepKey, status });
        }
      };
      runPostClassificationPipeline(docId, { emitStep }).catch((err) => {
        log.error({ err: err.message, docId }, 'Ripresa pipeline post-rianalisi forense fallita');
        if (io) io.to(`doc-${docId}`).emit('pipeline-error', { error: err.message });
      });
    }

    res.json({ ...updated, prevStatus, resumed });
  } catch (err) { next(err); }
});

export default router;
