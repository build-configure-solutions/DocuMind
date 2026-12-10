import { getDefaultProvider, createLLMProvider } from './llm/providerFactory.js';
import { prisma, systemPrisma } from '../config/database.js';
import { DOCUMENT_CATEGORIES } from '../utils/constants.js';
import { PA_CONTEXT_PROMPT } from '../utils/paSystemPrompt.js';
import { skillRegistry } from './skills/SkillRegistry.js';
import { CostManager } from './costManager.js';
import { resolveStepProvider } from './llm/modelTiering.js';
import { tenantContext } from '../context.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('templateAgent');

/**
 * Template Agent - Generates extraction/validation templates from sample documents
 */
export class TemplateAgent {
  constructor(providerName, modelOptions = {}) {
    // Scelta per-run ricordata per il model tiering (risolto in generateTemplate()).
    this._optProvider = providerName;
    this._optModel = modelOptions?.model;
    this.provider = providerName
      ? createLLMProvider(providerName, modelOptions)
      : getDefaultProvider();
  }

  /**
   * Generate a template from a sample document.
   * @param {string}  documentId
   * @param {?string} category
   * @param {object}  [options]
   * @param {boolean} [options.force=false]  se true, crea sempre un NUOVO template
   *   anche se ne esiste già uno per la categoria (usato dal flag "Rigenera da zero").
   */
  async generateTemplate(documentId, category = null, options = {}) {
    const { force = false } = options;
    const document = await prisma.document.findUnique({ where: { id: documentId } });
    if (!document) throw new Error('Document not found');
    if (!document.rawText) throw new Error('No extracted text for template generation');

    const docCategory = category || document.finalCategory || document.autoCategory || 'altro';

    // Check if template already exists for this category.
    // Con force=true ignoriamo gli esistenti per creare sempre un nuovo template.
    const existing = force ? null : await prisma.documentTemplate.findFirst({
      where: { category: docCategory },
    });

    await prisma.document.update({
      where: { id: documentId },
      data: { status: 'TEMPLATE_GENERATION' },
    });

    // ── Lettura settings tenant (con fallback ai default — allineati a /api/settings) ──
    // Nota: il pannello espone la TEMPERATURA BASE (default 0.1, usata da classification/
    // extraction/validation). La template generation applica un offset di +0.1 perché
    // ha bisogno di più creatività per identificare schemi: con base=0.1 → template usa 0.2.
    let textLimit = 12000;
    let baseTemperature = 0.1;   // base allineata a /api/settings (default pannello)
    let llmMaxTokens = 8192;
    let tenantMeta = null;
    try {
      const tenantSlug = tenantContext.getStore()?.tenantSlug;
      if (tenantSlug) {
        const tenant = await systemPrisma.tenant.findUnique({
          where: { slug: tenantSlug },
          select: { metadata: true },
        });
        tenantMeta = tenant?.metadata || null;
        const metaLimit = tenantMeta?.templateRawTextLimit;
        if (typeof metaLimit === 'number' && metaLimit > 0) textLimit = metaLimit;
        const metaTemp = tenantMeta?.llmTemperature;
        if (typeof metaTemp === 'number') baseTemperature = metaTemp;
        const metaTokens = tenantMeta?.llmMaxTokens;
        if (typeof metaTokens === 'number' && metaTokens > 0) llmMaxTokens = metaTokens;
      }
    } catch (_) { /* fallback ai default */ }

    // Model tiering: eventuale modello dedicato alla generazione template.
    this.provider = resolveStepProvider({
      step: 'template',
      explicitProvider: this._optProvider,
      explicitModel: this._optModel,
      meta: tenantMeta,
      fallbackProvider: this.provider,
    });

    // Offset di creatività per la generazione template (saturato a 1.0)
    const llmTemperature = Math.min(1.0, baseTemperature + 0.1);

    log.debug({ documentId, textLimit, baseTemperature, llmTemperature, llmMaxTokens, tenantSlug: tenantContext.getStore()?.tenantSlug }, 'Template generation settings loaded (template uses base+0.1)');

    // Truncate text for LLM
    const textSample = document.rawText.length > textLimit
      ? document.rawText.substring(0, textLimit) + '\n\n[...troncato...]'
      : document.rawText;

    const categoryInfo = DOCUMENT_CATEGORIES.find(c => c.id === docCategory) || { label: docCategory };

    const systemPrompt = await skillRegistry.load('template/generate_template', {
      paContext: PA_CONTEXT_PROMPT
    });

    const result = await this.provider.completeJSON(
      `CATEGORIA DOCUMENTO: ${categoryInfo.label} (${docCategory})

TESTO DEL DOCUMENTO CAMPIONE:
${textSample}

Genera un template di estrazione e validazione per questo tipo di documento.`,
      null,
      { systemPrompt, temperature: llmTemperature, maxTokens: llmMaxTokens }
    );

    const templateData = result.data;

    // Save or update template
    let template;
    if (existing) {
      template = await prisma.documentTemplate.update({
        where: { id: existing.id },
        data: {
          extractionSchema: templateData.extractionSchema || existing.extractionSchema,
          validationRules: templateData.validationRules || existing.validationRules,
          promptTemplate: templateData.promptTemplate || existing.promptTemplate,
          version: existing.version + 1,
          description: templateData.description || existing.description,
        },
      });
    } else {
      template = await prisma.documentTemplate.create({
        data: {
          name: templateData.name || `Template ${categoryInfo.label}`,
          category: docCategory,
          description: templateData.description || `Template auto-generato per ${categoryInfo.label}`,
          extractionSchema: templateData.extractionSchema || { fields: [] },
          validationRules: templateData.validationRules || [],
          promptTemplate: templateData.promptTemplate || '',
          isAutoGenerated: true,
        },
      });
    }

    // Link document to template
    await prisma.document.update({
      where: { id: documentId },
      data: { templateId: template.id },
    });

    // Log
    const costManager = new CostManager();
    const costData = await costManager.recordCost(
      documentId,
      null,
      'template_generation',
      result.provider,
      result.model,
      result.usage?.inputTokens || 0,
      result.usage?.outputTokens || 0
    );

    await prisma.processingLog.create({
      data: {
        documentId,
        step: 'template_generation',
        status: 'completed',
        details: {
          templateId: template.id,
          version: template.version,
          fieldsCount: templateData.extractionSchema?.fields?.length || 0,
          rulesCount: templateData.validationRules?.length || 0,
          isNew: !existing,
          usage: result.usage,
        },
        provider: result.provider,
        cost: costData.cost, // Populated by CostManager
      },
    });

    return {
      template,
      isNew: !existing,
      usage: result.usage,
    };
  }

  /**
   * Get or generate template for a category.
   * @param {string} documentId
   * @param {string} category
   * @param {object} [options]
   * @param {boolean} [options.forceRegenerate=false]  bypass riuso template esistente
   *   → genera SEMPRE un nuovo template (usato dal bottone "Rigenera da zero").
   */
  async getOrGenerateTemplate(documentId, category, options = {}) {
    const { forceRegenerate = false } = options;

    // Bypass: forza generazione nuovo template
    if (forceRegenerate) {
      const result = await this.generateTemplate(documentId, category, { force: true });
      return { template: result.template, generated: true, usage: result.usage };
    }

    // Check if template exists
    let template = await prisma.documentTemplate.findFirst({
      where: { category },
    });

    if (template && template.isActive) {
      // Link document to existing template
      await prisma.document.update({
        where: { id: documentId },
        data: { templateId: template.id },
      });
      return { template, generated: false };
    }

    // Generate new template
    const result = await this.generateTemplate(documentId, category);
    return { template: result.template, generated: true, usage: result.usage };
  }

  /**
   * List all templates
   */
  async listTemplates() {
    return prisma.documentTemplate.findMany({
      orderBy: { category: 'asc' },
      include: {
        _count: { select: { documents: { where: { deletedAt: null } } } },
      },
    });
  }

  /**
   * Update a template manually
   */
  async updateTemplate(templateId, updates) {
    return prisma.documentTemplate.update({
      where: { id: templateId },
      data: {
        ...updates,
        isAutoGenerated: false,
        version: { increment: 1 },
      },
    });
  }
}
