import { createLLMProvider, getDefaultProvider } from './llm/providerFactory.js';
import { prisma, systemPrisma } from '../config/database.js';
import { DOCUMENT_CATEGORIES, QUALITY_THRESHOLDS } from '../utils/constants.js';
import { PA_CONTEXT_PROMPT } from '../utils/paSystemPrompt.js';
import { skillRegistry } from './skills/SkillRegistry.js';
import { CostManager } from './costManager.js';
import { resolveStepProvider } from './llm/modelTiering.js';
import { tenantContext } from '../context.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('classifierService');

/**
 * Classifier Service - Auto-classifies documents using LLM
 */
export class ClassifierService {
  constructor(providerName, modelOptions = {}) {
    // Ricordiamo la scelta per-run del chiamante per il model tiering (risolto in classify()).
    this._optProvider = providerName;
    this._optModel = modelOptions?.model;
    this.provider = providerName
      ? createLLMProvider(providerName, modelOptions)
      : getDefaultProvider();
  }

  /**
   * Classify a document based on its extracted text
   */
  async classify(documentId) {
    const document = await prisma.document.findUnique({ where: { id: documentId } });
    if (!document) throw new Error('Document not found');
    if (!document.rawText) throw new Error('No extracted text available for classification');

    const startTime = Date.now();

    // ── Lettura settings tenant (con fallback ai default — allineati a /api/settings) ──
    let textLimit = 10000;       // default coerente con il pannello (route settings.js)
    let llmTemperature = 0.1;
    let tenantMeta = null;
    try {
      const tenantSlug = tenantContext.getStore()?.tenantSlug;
      if (tenantSlug) {
        const tenant = await systemPrisma.tenant.findUnique({
          where: { slug: tenantSlug },
          select: { metadata: true },
        });
        tenantMeta = tenant?.metadata || null;
        const metaLimit = tenantMeta?.classificationRawTextLimit;
        if (typeof metaLimit === 'number' && metaLimit > 0) textLimit = metaLimit;
        const metaTemp = tenantMeta?.llmTemperature;
        if (typeof metaTemp === 'number') llmTemperature = metaTemp;
      }
    } catch (_) { /* fallback ai default */ }

    // Model tiering: eventuale modello dedicato a questo step (riusa i metadata già letti).
    this.provider = resolveStepProvider({
      step: 'classification',
      explicitProvider: this._optProvider,
      explicitModel: this._optModel,
      meta: tenantMeta,
      fallbackProvider: this.provider,
    });

    log.debug({ documentId, textLimit, llmTemperature, tenantSlug: tenantContext.getStore()?.tenantSlug }, 'Classification settings loaded');

    // Truncate text if too long
    const textSample = document.rawText.length > textLimit
      ? document.rawText.substring(0, textLimit) + '\n\n[...testo troncato...]'
      : document.rawText;

    const systemPrompt = await skillRegistry.load('classify/classify', {
      paContext: PA_CONTEXT_PROMPT,
      categoriesList: DOCUMENT_CATEGORIES.map(c => `- "${c.id}": ${c.label}`).join('\n')
    });

    const result = await this.provider.completeJSON(
      `TESTO DEL DOCUMENTO:\n\n${textSample}`,
      null,
      { systemPrompt, temperature: llmTemperature }
    );

    const classification = result.data;
    const confidence = classification.confidence || 0;
    const needsReview = confidence < QUALITY_THRESHOLDS.CLASSIFICATION_CONFIDENCE_THRESHOLD;

    // Update document
    await prisma.document.update({
      where: { id: documentId },
      data: {
        autoCategory: classification.category,
        autoConfidence: confidence,
        finalCategory: needsReview ? null : classification.category,
        status: needsReview ? 'REVIEWING' : 'CLASSIFIED',
        tokenCount: (result.usage?.inputTokens || 0) + (result.usage?.outputTokens || 0),
      },
    });

    // Log
    const costManager = new CostManager();
    const costData = await costManager.recordCost(
      documentId,
      null, // userId is fetched by CostManager
      'classification',
      result.provider,
      result.model,
      result.usage?.inputTokens || 0,
      result.usage?.outputTokens || 0
    );

    await prisma.processingLog.create({
      data: {
        documentId,
        step: 'classification',
        status: 'completed',
        details: {
          ...classification,
          needsReview,
          usage: result.usage,
          provider: result.provider,
          model: result.model,
        },
        duration: Date.now() - startTime,
        cost: costData.cost, // Calculated by cost manager
        provider: result.provider,
      },
    });

    return {
      documentId,
      category: classification.category,
      confidence,
      reasoning: classification.reasoning,
      keyIndicators: classification.keyIndicators,
      needsReview,
      usage: result.usage,
    };
  }

  /**
   * Manual review - approve or override classification
   */
  async review(documentId, userId, manualCategory) {
    const document = await prisma.document.findUnique({ where: { id: documentId } });
    if (!document) throw new Error('Document not found');

    const finalCategory = manualCategory || document.autoCategory;

    await prisma.document.update({
      where: { id: documentId },
      data: {
        manualCategory: manualCategory || null,
        finalCategory,
        reviewedById: userId,
        reviewedAt: new Date(),
        status: 'CLASSIFIED',
      },
    });

    await prisma.processingLog.create({
      data: {
        documentId,
        step: 'manual_review',
        status: 'completed',
        details: {
          autoCategory: document.autoCategory,
          manualCategory,
          finalCategory,
          reviewedBy: userId,
        },
      },
    });

    return { documentId, finalCategory, reviewedBy: userId };
  }
}
