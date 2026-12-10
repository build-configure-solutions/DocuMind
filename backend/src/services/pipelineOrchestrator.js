import { prisma } from '../config/database.js';
import { DocumentRouter } from './documentRouter.js';
import { ClassifierService } from './classifierService.js';
import { ValidationAgent } from './validationAgent.js';
import {
  qualityAnalysis as qualityStep,
  textExtraction as textExtractionStep,
  classification as classificationStep,
  template as templateStep,
  embedding as embeddingStep,
  extraction as extractionStep,
  validation as validationStep,
} from '../pipeline/steps/index.js';
import { checkpoint } from '../pipeline/cancellation.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('pipelineOrchestrator');

// Usato dai percorsi di rerun (che restano esecutori diretti, fuori dal flow)
const documentRouter = new DocumentRouter();

/**
 * Pipeline step status emitter interface
 * @callback StepEmitter
 * @param {string} stepKey - Pipeline step key from PIPELINE_STEPS
 * @param {string} status - 'pending' | 'running' | 'completed' | 'failed' | 'skipped'
 * @param {Object} data - { progress, duration, error }
 */

/**
 * Run post-classification pipeline steps (template → embed → extract → validate)
 *
 * SCALE-3b: la logica dei singoli step vive in src/pipeline/steps/* (moduli
 * condivisi col flow per-stadio BullMQ); qui resta solo la composizione
 * sequenziale in-process (modalità monolite / percorsi di rerun).
 */
export async function runPostClassificationPipeline(docId, { provider, model, emitStep, skipTemplate = false, skipEmbedding = false, extractionStrategy, forceTemplateRegenerate = false, applyForcedTemplate = false, forcedTemplateId }) {
  await checkpoint(docId, emitStep);
  await templateStep.run({
    documentId: docId,
    opts: { provider, model, extractionStrategy, skipTemplate, forceTemplateRegenerate, applyForcedTemplate, forcedTemplateId },
    emitStep,
  });

  await checkpoint(docId, emitStep);
  await embeddingStep.run({ documentId: docId, opts: { skipEmbedding }, emitStep });

  await checkpoint(docId, emitStep);
  await extractionStep.run({ documentId: docId, opts: { provider, model, extractionStrategy }, emitStep });

  await checkpoint(docId, emitStep);
  await validationStep.run({ documentId: docId, opts: { provider, model, extractionStrategy }, emitStep });
}

/**
 * Run the full pipeline (analyze → route → classify → template → embed → extract → validate)
 */
export async function runFullPipeline(docId, { method, engine, provider, model, emitStep, extractionStrategy, forcedTemplateId, forcedCategory, forceTemplateRegenerate = false }) {
  // Step 1: Analyze
  await checkpoint(docId, emitStep);
  const { analysis } = await qualityStep.run({ documentId: docId, emitStep });

  // Step 2: Route & Process (text extraction / OCR)
  await checkpoint(docId, emitStep);
  await textExtractionStep.run({
    documentId: docId,
    opts: { method, engine, provider, model },
    emitStep,
    recommendation: analysis.recommendation,
  });

  // Step 3: Classify (si ferma qui se serve revisione umana, salvo FORCED)
  await checkpoint(docId, emitStep);
  const { classification, needsReview, forensicBlocked } = await classificationStep.run({
    documentId: docId,
    opts: { provider, model, extractionStrategy, forcedCategory },
    emitStep,
  });
  if (needsReview) {
    return { analysis, classification, needsReview: true, stoppedAt: 'classification' };
  }
  if (forensicBlocked) {
    return { analysis, classification, forensicBlocked: true, stoppedAt: 'forensic-signature' };
  }

  // Steps 4-7: Post-classification (il ramo FORCED+forcedTemplateId vive nel
  // template step, attivato da applyForcedTemplate — solo nel full pipeline)
  await runPostClassificationPipeline(docId, {
    provider, model, emitStep, extractionStrategy, forceTemplateRegenerate,
    applyForcedTemplate: true, forcedTemplateId,
  });

  return { analysis, classification, needsReview: false };
}

/**
 * If a template is assigned to the document, sync finalCategory from the template's category.
 * Called after classification steps in rerun paths so that a manually assigned template
 * always wins over the LLM auto-classification result.
 */
async function _syncCategoryFromTemplate(docId) {
  const doc = await prisma.document.findUnique({
    where: { id: docId },
    include: { template: { select: { category: true } } },
  });
  if (doc?.template?.category && doc.template.category !== doc.finalCategory) {
    await prisma.document.update({
      where: { id: docId },
      data: { finalCategory: doc.template.category },
    });
  }
}

/**
 * Re-run pipeline from a specific step
 */
export async function rerunPipeline(docId, { fromStep, method, engine, provider, model, emitStep, extractionStrategy, forceTemplateRegenerate = false }) {
  const doc = await prisma.document.findUnique({ where: { id: docId } });
  if (!doc) throw new Error('Document not found');

  const wasApproved = doc.reviewStatus === 'APPROVED';

  // Increment retry count, reset reviewStatus e azzera l'eventuale richiesta di stop
  await prisma.document.update({
    where: { id: docId },
    data: {
      retryCount: { increment: 1 },
      reviewStatus: 'UNDER_EVALUATION',
      cancelRequestedAt: null,
    },
  });

  // Log the rerun
  await prisma.processingLog.create({
    data: {
      documentId: docId,
      step: 'rerun',
      status: 'started',
      details: { fromStep, retryCount: doc.retryCount + 1, wasApproved },
    },
  });

  const steps = ['quality_analysis', 'text_extraction', 'classification', 'template', 'embedding', 'extraction', 'validation'];
  const fromIndex = steps.indexOf(fromStep);

  if (fromIndex <= 0) {
    // Full rerun
    await prisma.document.update({
      where: { id: docId },
      data: {
        status: 'UPLOADED',
        qualityScore: null,
        qualityDetails: null,
        autoCategory: null,
        autoConfidence: null,
        finalCategory: null,
        extractedFields: null,
        validationResults: null,
        validationStatus: 'PENDING',
        processingTime: null,
      },
    });
    await runFullPipeline(docId, { method, engine, provider, model, emitStep, extractionStrategy, forceTemplateRegenerate });
    // If a template was pre-assigned, its category takes priority over the re-classification result
    await _syncCategoryFromTemplate(docId);
    return;
  }

  if (fromIndex <= 1) {
    // Re-extract text
    await prisma.document.update({
      where: { id: docId },
      data: {
        status: 'ROUTING',
        rawText: null,
        autoCategory: null,
        autoConfidence: null,
        finalCategory: null,
        extractedFields: null,
        validationResults: null,
        validationStatus: 'PENDING',
      },
    });
    // Route
    if (emitStep) emitStep('text_extraction', 'running', { progress: 20 });
    
    // If the user explicitly chose an OCR engine in the Rerun dialog, force the method to OCR.
    // Otherwise, if they just chose "Automatic", fallback to what was used originally.
    const resolvedMethod = engine ? 'OCR' : (method || doc.routingMethod || 'OCR');

    await documentRouter.route(docId, { 
      method: resolvedMethod, 
      engine: engine || doc.ocrEngine, 
      provider: provider || doc.llmProvider, 
      model: model || doc.llmModel 
    });
    if (emitStep) emitStep('text_extraction', 'completed', { progress: 40 });
    // Classify
    if (emitStep) emitStep('classification', 'running', { progress: 45 });
    const classifier = new ClassifierService(provider, { model });
    await classifier.classify(docId);
    if (emitStep) emitStep('classification', 'completed', { progress: 55 });
    await _syncCategoryFromTemplate(docId);
    // Post-classification
    await runPostClassificationPipeline(docId, { provider, model, emitStep, extractionStrategy, forceTemplateRegenerate });
    return;
  }

  if (fromIndex <= 2) {
    // Re-classify
    await prisma.document.update({
      where: { id: docId },
      data: {
        status: 'ROUTING',
        autoCategory: null,
        autoConfidence: null,
        finalCategory: null,
        extractedFields: null,
        validationResults: null,
        validationStatus: 'PENDING',
      },
    });
    if (emitStep) emitStep('classification', 'running', { progress: 45 });
    const classifier2 = new ClassifierService(provider, { model });
    await classifier2.classify(docId);
    if (emitStep) emitStep('classification', 'completed', { progress: 55 });
    await _syncCategoryFromTemplate(docId);
    await runPostClassificationPipeline(docId, { provider, model, emitStep, extractionStrategy, forceTemplateRegenerate });
    return;
  }

  if (fromIndex <= 5) {
    // Re-run from Template(3), Embedding(4), or Extraction(5)
    if (fromIndex === 3) {
      // Wiping out the template if rerunning from template explicitly
      await prisma.document.update({ where: { id: docId }, data: { templateId: null } });
    }

    const updateData = {
      status: 'CLASSIFIED',
      extractedFields: null,
      validationResults: null,
      validationStatus: 'PENDING',
    };

    // When skipping template step (fromIndex > 3), sync finalCategory from the pre-assigned template
    // so the displayed category matches the template the user chose
    if (fromIndex > 3) {
      const freshDoc = await prisma.document.findUnique({
        where: { id: docId },
        include: { template: { select: { category: true } } },
      });
      if (freshDoc?.template?.category) {
        updateData.finalCategory = freshDoc.template.category;
      }
    }

    await prisma.document.update({ where: { id: docId }, data: updateData });

    const skipTemplate = fromIndex > 3;
    const skipEmbedding = fromIndex > 4;
    // forceTemplateRegenerate ha senso solo quando il template viene rigenerato (fromIndex===3)
    await runPostClassificationPipeline(docId, {
      provider, model, emitStep, skipTemplate, skipEmbedding, extractionStrategy,
      forceTemplateRegenerate: fromIndex === 3 ? forceTemplateRegenerate : false,
    });
    return;
  }

  if (fromIndex <= 6) {
    // Re-validate only
    await prisma.document.update({
      where: { id: docId },
      data: { validationResults: null, validationStatus: 'PENDING' },
    });
    if (emitStep) emitStep('validation', 'running', { progress: 85 });
    const validator = new ValidationAgent(provider, { model });
    await validator.validate(docId);
    // Setting completed happens inside validation block now.
    if (emitStep) emitStep('validation', 'completed', { progress: 100 });
    return;
  }
}
