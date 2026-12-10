import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { processingLimiter } from '../middleware/rateLimiter.js';
import { enforceTokenQuota } from '../middleware/quotaEnforcer.js';
import { DocumentRouter } from '../services/documentRouter.js';
import { ClassifierService } from '../services/classifierService.js';
import { TemplateAgent } from '../services/templateAgent.js';
import { ExtractorService } from '../services/extractorService.js';
import { ValidationAgent } from '../services/validationAgent.js';
import { EmbeddingService } from '../services/embeddingService.js';
import { ChunkingService } from '../services/chunkingService.js';
import { prisma } from '../config/database.js';
import { runFullPipeline, runPostClassificationPipeline, rerunPipeline } from '../services/pipelineOrchestrator.js';
import { assertForensicCleared } from '../middleware/forensicGate.js';

const router = Router();
const documentRouter = new DocumentRouter();
const embeddingService = new EmbeddingService();

// POST /api/processing/:id/analyze
router.post('/:id/analyze', authenticate, processingLimiter, async (req, res, next) => {
  try {
    const result = await documentRouter.analyzeAndRecommend(req.params.id);
    const io = req.app.get('io');
    if (io) io.to(`doc-${req.params.id}`).emit('analysis-complete', result);
    res.json(result);
  } catch (err) { next(err); }
});

// POST /api/processing/:id/route
router.post('/:id/route', authenticate, processingLimiter, assertForensicCleared, async (req, res, next) => {
  try {
    const { method, engine, provider, model } = req.body;
    if (!method) return res.status(400).json({ error: 'Processing method is required (OCR or LLM)' });
    const result = await documentRouter.route(req.params.id, { method, engine, provider, model });
    const io = req.app.get('io');
    if (io) io.to(`doc-${req.params.id}`).emit('processing-complete', result);
    res.json(result);
  } catch (err) { next(err); }
});

// POST /api/processing/:id/classify
router.post('/:id/classify', authenticate, processingLimiter, assertForensicCleared, async (req, res, next) => {
  try {
    const { provider, model } = req.body;
    const classifier = new ClassifierService(provider, { model });
    const result = await classifier.classify(req.params.id);
    const io = req.app.get('io');
    if (io) io.to(`doc-${req.params.id}`).emit('classification-complete', result);
    res.json(result);
  } catch (err) { next(err); }
});

// POST /api/processing/:id/generate-template
// Body: { category, provider?, model?, force? }
//   - force=true → bypassa il template-selector e genera SEMPRE nuovo template
//     (utile quando l'utente sa già che nessun template esistente è adatto)
router.post('/:id/generate-template', authenticate, async (req, res, next) => {
  try {
    const { category, provider, model, force } = req.body;
    const templateAgent = new TemplateAgent(provider, { model });
    const result = await templateAgent.getOrGenerateTemplate(req.params.id, category, {
      forceRegenerate: force === true,
    });
    res.json(result);
  } catch (err) { next(err); }
});

// POST /api/processing/:id/extract
router.post('/:id/extract', authenticate, processingLimiter, assertForensicCleared, async (req, res, next) => {
  try {
    const { provider, model } = req.body;
    const extractor = new ExtractorService(provider, { model });
    const result = await extractor.extract(req.params.id);
    const io = req.app.get('io');
    if (io) io.to(`doc-${req.params.id}`).emit('extraction-complete', result);
    res.json(result);
  } catch (err) { next(err); }
});

// POST /api/processing/:id/validate
router.post('/:id/validate', authenticate, async (req, res, next) => {
  try {
    const { provider, model } = req.body;
    const validator = new ValidationAgent(provider, { model });
    const result = await validator.validate(req.params.id);
    const io = req.app.get('io');
    if (io) io.to(`doc-${req.params.id}`).emit('validation-complete', result);
    res.json(result);
  } catch (err) { next(err); }
});

// POST /api/processing/:id/embed
router.post('/:id/embed', authenticate, async (req, res, next) => {
  try {
    const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!doc?.rawText) return res.status(400).json({ error: 'No text available for embedding' });
    const result = await embeddingService.storeDocumentEmbedding(req.params.id, doc.rawText);
    res.json(result);
  } catch (err) { next(err); }
});

// POST /api/processing/:id/full-pipeline
router.post('/:id/full-pipeline', authenticate, processingLimiter, enforceTokenQuota, assertForensicCleared, async (req, res, next) => {
  try {
    const { method, engine, provider, model } = req.body;
    const io = req.app.get('io');
    const docId = req.params.id;

    const emitStep = (stepKey, status, data = {}) => {
      if (io) {
        io.to(`doc-${docId}`).emit('pipeline-step-update', {
          step: stepKey, status, ...data, timestamp: new Date().toISOString(),
        });
        io.emit('global-document-update', { docId, stepKey, status });
      }
    };

    const { extractionStrategy } = req.body;
    
    // Esecuzione asincrona della pipeline
    runFullPipeline(docId, { method, engine, provider, model, emitStep, extractionStrategy })
      .then(result => {
        if (result.needsReview) {
          if (io) io.to(`doc-${docId}`).emit('pipeline-paused', { step: 'classification' });
        }
      })
      .catch(err => {
        console.error(`Pipeline error for ${docId}:`, err);
        if (io) io.to(`doc-${docId}`).emit('pipeline-error', { error: err.message });
      });

    res.status(202).json({ message: 'Pipeline avviata in background...', startedAsync: true });
  } catch (err) { next(err); }
});

// POST /api/processing/:id/rerun - Re-run pipeline from a specific step
// Body: { fromStep, method?, engine?, provider?, model?, extractionStrategy?, forceTemplateRegenerate? }
//   - forceTemplateRegenerate=true (per qualsiasi step ≤ 'template') → bypassa il selettore
//     LLM e genera un template NUOVO, ignorando gli esistenti. Ignorato per step più avanzati.
router.post('/:id/rerun', authenticate, processingLimiter, enforceTokenQuota, assertForensicCleared, async (req, res, next) => {
  try {
    const { fromStep, method, engine, provider, model, extractionStrategy, forceTemplateRegenerate } = req.body;
    const io = req.app.get('io');
    const docId = req.params.id;

    const doc = await prisma.document.findUnique({ where: { id: docId } });
    if (!doc) return res.status(404).json({ error: 'Document not found' });

    // Max 5 retries
    if (doc.retryCount >= 5) {
      return res.status(400).json({ error: 'Maximum retry limit (5) reached for this document' });
    }

    const emitStep = (stepKey, status, data = {}) => {
      if (io) {
        io.to(`doc-${docId}`).emit('pipeline-step-update', {
          step: stepKey, status, ...data, timestamp: new Date().toISOString(),
        });
        io.emit('global-document-update', { docId, stepKey, status });
      }
    };

    // Esecuzione asincrona
    rerunPipeline(docId, {
      fromStep: fromStep || 'quality_analysis',
      method, engine, provider, model, emitStep, extractionStrategy,
      forceTemplateRegenerate: forceTemplateRegenerate === true,
    }).catch(err => {
      console.error(`Pipeline rerun error for ${docId}:`, err);
      if (io) io.to(`doc-${docId}`).emit('pipeline-error', { error: err.message });
    });

    res.status(202).json({ message: 'Rerun pipeline avviato in background...', startedAsync: true, fromStep });
  } catch (err) { next(err); }
});

// POST /api/processing/bulk-rerun - Re-run pipeline for multiple documents
router.post('/bulk-rerun', authenticate, processingLimiter, enforceTokenQuota, async (req, res, next) => {
  try {
    const { documentIds, fromStep, method, engine, provider, model, extractionStrategy, templateId } = req.body;
    if (!Array.isArray(documentIds) || documentIds.length === 0) {
      return res.status(400).json({ error: 'documentIds array is required and cannot be empty' });
    }
    
    // Safety limit to avoid overwhelming the system in one request
    if (documentIds.length > 200) {
      return res.status(400).json({ error: 'Maximum 200 documents allowed per bulk operation' });
    }

    const io = req.app.get('io');
    
    // Asynchronous background processing
    (async () => {
      for (const docId of documentIds) {
        try {
          const doc = await prisma.document.findUnique({ where: { id: docId } });
          if (!doc) continue;
          if (doc.retryCount >= 5) continue; // Skip docs that reached limit

          if (templateId) {
            // Seleziona il template dal DB locale
            const template = await prisma.template.findUnique({ where: { id: templateId } });
            if (template) {
              await prisma.document.update({
                where: { id: docId },
                data: { templateId },
              });
            }
          }

          const emitStep = (stepKey, status, data = {}) => {
            if (io) {
              io.to(`doc-${docId}`).emit('pipeline-step-update', {
                step: stepKey, status, ...data, timestamp: new Date().toISOString(),
              });
              io.emit('global-document-update', { docId, stepKey, status });
            }
          };

          await rerunPipeline(docId, {
            fromStep: fromStep || 'quality_analysis',
            method, engine, provider, model, emitStep, extractionStrategy,
          });
        } catch (err) {
          console.error(`Pipeline bulk rerun error for ${docId}:`, err);
          if (io) io.to(`doc-${docId}`).emit('pipeline-error', { error: err.message });
        }
      }
    })();

    res.status(202).json({ message: 'Bulk rerun pipeline avviato in background...', startedAsync: true });
  } catch (err) { next(err); }
});

// POST /api/processing/:id/continue-pipeline
router.post('/:id/continue-pipeline', authenticate, processingLimiter, assertForensicCleared, async (req, res, next) => {
  try {
    const { provider, model } = req.body;
    const io = req.app.get('io');
    const docId = req.params.id;

    const doc = await prisma.document.findUnique({ where: { id: docId } });
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    if (doc.status !== 'CLASSIFIED') {
      return res.status(400).json({ error: `Document must be CLASSIFIED to continue pipeline. Current status: ${doc.status}` });
    }
    if (!doc.finalCategory) {
      return res.status(400).json({ error: 'Document must have a finalCategory (review must be completed first).' });
    }

    const emitStep = (stepKey, status, data = {}) => {
      if (io) {
        io.to(`doc-${docId}`).emit('pipeline-step-update', {
          step: stepKey, status, ...data, timestamp: new Date().toISOString(),
        });
        io.emit('global-document-update', { docId, stepKey, status });
      }
    };

    // Esecuzione asincrona
    runPostClassificationPipeline(docId, { provider, model, emitStep }).catch(err => {
      console.error(`Pipeline continue error for ${docId}:`, err);
      if (io) io.to(`doc-${docId}`).emit('pipeline-error', { error: err.message });
    });

    res.status(202).json({ message: 'Pipeline ripresa in background...', startedAsync: true });
  } catch (err) { next(err); }
});

// GET /api/processing/:id/status
router.get('/:id/status', authenticate, async (req, res, next) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { id: true, status: true, processingTime: true, retryCount: true },
    });
    const logs = await prisma.processingLog.findMany({
      where: { documentId: req.params.id },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ ...doc, logs });
  } catch (err) { next(err); }
});

export default router;
