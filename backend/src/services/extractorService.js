import { getDefaultProvider, createLLMProvider } from './llm/providerFactory.js';
import { prisma, systemPrisma } from '../config/database.js';
import { EmbeddingService } from './embeddingService.js';
import { PA_CONTEXT_PROMPT } from '../utils/paSystemPrompt.js';
import { skillRegistry } from './skills/SkillRegistry.js';
import { getLogger } from '../config/logger.js';
import { CostManager } from './costManager.js';
import { resolveStepProvider, providerForModel } from './llm/modelTiering.js';
import { tenantContext } from '../context.js';
import { EXTRACT_SKILL_CATEGORY_IDS } from './skills/pack/categories.generated.js';

const log = getLogger('extractorService');

// Categorie con uno skill `extract/<id>.md` dedicato (sorgente unica condivisa con il
// classificatore). Le categorie classificabili ma senza skill dedicato (es. decreto,
// avviso, lista_antiriciclaggio) ricadono su `extract/altro` tramite getSkillPath.
const VALID_CATEGORIES = EXTRACT_SKILL_CATEGORY_IDS;

const getSkillPath = (category) => {
  return VALID_CATEGORIES.includes(category) ? `extract/${category}` : 'extract/altro';
};

/**
 * Extractor Service - Extracts structured fields from documents using LLM
 */
export class ExtractorService {
  constructor(providerName, modelOptions = {}) {
    // Scelta per-run ricordata per il model tiering (risolto in extract()).
    this._optProvider = providerName;
    this._optModel = modelOptions?.model;
    this.provider = providerName
      ? createLLMProvider(providerName, modelOptions)
      : getDefaultProvider();
  }

  /**
   * Extract fields from a document using its template or category-specific prompt
   */
  async extract(documentId, options = {}) {
    const document = await prisma.document.findUnique({
      where: { id: documentId },
      include: { template: true },
    });

    if (!document) throw new Error('Document not found');
    if (!document.rawText) throw new Error('No extracted text available');

    const startTime = Date.now();

    await prisma.document.update({
      where: { id: documentId },
      data: { status: 'EXTRACTING' },
    });

    // ── Lettura settings tenant (con fallback ai default hardcoded) ──
    let llmTemperature = 0.1;    // default originale
    let llmMaxTokens = 8192;     // default originale
    let extractionRawTextLimit = 0; // 0 = nessun cap (comportamento storico: testo completo)
    let tenantMeta = null;
    try {
      const tenantSlug = tenantContext.getStore()?.tenantSlug;
      if (tenantSlug) {
        const tenant = await systemPrisma.tenant.findUnique({
          where: { slug: tenantSlug },
          select: { metadata: true },
        });
        tenantMeta = tenant?.metadata || null;
        const metaTemp = tenantMeta?.llmTemperature;
        if (typeof metaTemp === 'number') llmTemperature = metaTemp;
        const metaTokens = tenantMeta?.llmMaxTokens;
        if (typeof metaTokens === 'number' && metaTokens > 0) llmMaxTokens = metaTokens;
        const metaExtrLimit = tenantMeta?.extractionRawTextLimit;
        if (typeof metaExtrLimit === 'number' && metaExtrLimit > 0) extractionRawTextLimit = metaExtrLimit;
      }
    } catch (_) { /* fallback ai default */ }

    // Model tiering: l'estrazione è lo step "accuracy-critical" → tipicamente resta sul
    // modello forte, ma è comunque configurabile per fase.
    this.provider = resolveStepProvider({
      step: 'extraction',
      explicitProvider: this._optProvider,
      explicitModel: this._optModel,
      meta: tenantMeta,
      fallbackProvider: this.provider,
    });

    log.debug({ documentId, llmTemperature, llmMaxTokens, tenantSlug: tenantContext.getStore()?.tenantSlug }, 'Extraction settings loaded');

    // Build extraction prompt
    let systemPrompt;
    let userPrompt;
    const category = document.finalCategory || document.autoCategory || 'sconosciuta';

    // Build feedback hint from previous validation corrections
    const prevCorrections = [];
    if (document.validationResults) {
      const allAlerts = [
        ...(document.validationResults.errors || []),
        ...(document.validationResults.warnings || []),
      ];
      for (const alert of allAlerts) {
        if (alert.resolved && alert.disposition === 'modified' && alert.field) {
          const correctedValue = document.extractedFields?.[alert.field];
          if (correctedValue != null) {
            prevCorrections.push(`- Campo "${alert.field}": l'utente ha corretto il valore in "${correctedValue}".`);
          }
        }
      }
    }
    const feedbackHint = prevCorrections.length > 0
      ? `\n\nCORREZIONI DALL'UTENTE (da una precedente estrazione validata):\n${prevCorrections.join('\n')}\nUsa queste correzioni come riferimento per migliorare l'estrazione attuale.\n`
      : '';

    // Fetch tenant template override if any
    const tenantSkillOverride = document.template?.promptTemplate || null;
    const skillPath = getSkillPath(category);

    if (document.template) {
      // Use template-specific schema and prompt
      systemPrompt = await skillRegistry.loadWithOverride(
        skillPath, 
        { paContext: PA_CONTEXT_PROMPT },
        tenantSkillOverride
      );

      const schema = document.template.extractionSchema;
      const fieldList = (schema?.fields || [])
        .map(f => `- ${f.name} (${f.type}${f.required ? ', OBBLIGATORIO' : ''}): ${f.description || ''}`)
        .join('\n');

      userPrompt = `CAMPI DA ESTRARRE OLTRE AI DATI STRUTTURALI:
${fieldList}
${feedbackHint}
TESTO DEL DOCUMENTO:
${document.rawText}

Estrai esplicitamente i campi indicati e rispondi strettamente in JSON. Includi SEMPRE TUTTI i soggetti menzionati nel documento.`;
    } else {
      systemPrompt = await skillRegistry.loadWithOverride(
        skillPath, 
        { paContext: PA_CONTEXT_PROMPT },
        tenantSkillOverride
      );

      userPrompt = `CATEGORIA DOCUMENTO: ${category}
${feedbackHint}
TESTO DEL DOCUMENTO:
${document.rawText}

Estrai tutti i campi rilevanti in formato JSON strutturato.`;
    }

    const MAX_CHARS_PER_CHUNK = 25000;
    let extractedFields = {};
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    // Provider/modello effettivamente usati (per un'attribuzione costo corretta col tiering)
    let usedProvider = null;
    let usedModel = null;
    const accumulate = (r) => {
      totalInputTokens += r?.usage?.inputTokens || 0;
      totalOutputTokens += r?.usage?.outputTokens || 0;
      if (r?.provider) usedProvider = r.provider;
      if (r?.model) usedModel = r.model;
    };

    // Choose strategy
    const requestedStrategy = options.strategy || document.template?.extractionStrategy || 'AUTO';
    const isLarge = document.rawText.length > MAX_CHARS_PER_CHUNK;
    
    let strategy = requestedStrategy;
    if (strategy === 'AUTO') {
      strategy = isLarge ? 'RAG' : 'STANDARD';
    } else if (strategy === 'MAP_REDUCE' && !isLarge) {
      strategy = 'STANDARD';
    } else if (strategy === 'RAG' && !isLarge) {
      strategy = 'STANDARD';
    }

    // BL-008: se gli embeddings sono disabilitati, RAG non può ricercare chunks
    // semanticamente rilevanti → fallback a MAP_REDUCE (full content processing
    // chunk-by-chunk, niente ricerca semantica).
    if (strategy === 'RAG' && process.env.EMBEDDING_DISABLED === 'true') {
      log.info({ documentId }, 'EMBEDDING_DISABLED — fallback RAG → MAP_REDUCE');
      strategy = 'MAP_REDUCE';
    }

    if (strategy === 'MAP_REDUCE') {
      log.info({ textLength: document.rawText.length }, 'Document too large, using Map-Reduce approach');
      const chunks = Math.ceil(document.rawText.length / MAX_CHARS_PER_CHUNK);
      const partialResults = [];

      // MAP Phase: estrazione da ogni chunk
      for (let i = 0; i < chunks; i++) {
        const chunkText = document.rawText.substring(i * MAX_CHARS_PER_CHUNK, (i + 1) * MAX_CHARS_PER_CHUNK);
        const chunkUserPrompt = userPrompt.replace(document.rawText, chunkText);
        
        try {
          const result = await this.provider.completeJSON(chunkUserPrompt, null, {
            systemPrompt,
            temperature: llmTemperature,
            maxTokens: llmMaxTokens,
          });
          partialResults.push(result.data);
          accumulate(result);
        } catch (err) {
          log.warn({ err: err.message, chunk: i + 1, totalChunks: chunks }, 'Map chunk failed');
        }
      }

      // REDUCE Phase: unione dei JSON
      const reducePrompt = `Sei un sistema di fusione dati. Ho estratto parzialmente i dati dello stesso documento diviso in blocchi.
Fondi questi JSON (spesso complementari) in un SINGOLO JSON finale strutturato accurato, unendo le liste (es. voci di fattura) e sovrascrivendo i campi nulli con i valori reali se trovati. 
Mantieni esattamente lo schema atteso.

JSON PARZIALI DA UNIRE:
${JSON.stringify(partialResults, null, 2)}
`;
      const reduceResult = await this.provider.completeJSON(reducePrompt, null, {
        systemPrompt: "Sei un data-merger JSON. Restituisci SOLO codice JSON con il formato fuso, niente altro.",
        temperature: llmTemperature,
        maxTokens: llmMaxTokens,
      });
      extractedFields = reduceResult.data;
      accumulate(reduceResult);

    } else if (strategy === 'RAG') {
      log.info({ textLength: document.rawText.length }, 'Document large, using RAG approach for extraction');
      const embeddingService = new EmbeddingService();
      
      // Build search query based on schema fields or category
      let queryStr = `Estrazione campi per ${category}. `;
      if (document.template?.extractionSchema?.fields) {
        queryStr += document.template.extractionSchema.fields.map(f => `${f.name}: ${f.description || ''}`).join(' ');
      }
      
      // Fetch top chunks
      // We ask for a high number of chunks since it's a large doc. E.g., top 15 chunks
      const topChunks = await embeddingService.searchSimilar(queryStr, 15, 0.2, 'semantic', { documentId });
      
      if (topChunks.length === 0) {
        log.warn('No chunks found for RAG extraction, falling back to STANDARD truncation');
        const fallbackText = document.rawText.substring(0, MAX_CHARS_PER_CHUNK);
        const fallbackPrompt = userPrompt.replace(document.rawText, fallbackText);
        const result = await this.provider.completeJSON(fallbackPrompt, null, { systemPrompt, temperature: llmTemperature, maxTokens: llmMaxTokens });
        extractedFields = result.data;
        accumulate(result);
      } else {
        // Concat the chunks
        const condensedText = topChunks.map(c => c.rawText).join('\n\n[...]\n\n');
        const ragUserPrompt = userPrompt.replace(document.rawText, condensedText);
        
        const result = await this.provider.completeJSON(ragUserPrompt, null, {
          systemPrompt,
          temperature: llmTemperature,
          maxTokens: llmMaxTokens,
        });
        extractedFields = result.data;
        accumulate(result);
      }
    } else {
      // Approccio standard per documenti corti.
      // Cost-opt: cap configurabile ai caratteri inviati (extractionRawTextLimit>0) per
      // contenere gli input token sui doc medio-lunghi; 0 = testo completo (default).
      let stdPrompt = userPrompt;
      if (extractionRawTextLimit > 0 && document.rawText.length > extractionRawTextLimit) {
        const truncated = document.rawText.substring(0, extractionRawTextLimit) + '\n\n[...testo troncato...]';
        stdPrompt = userPrompt.replace(document.rawText, truncated);
        log.info({ documentId, limit: extractionRawTextLimit, originalLen: document.rawText.length }, 'Extraction STANDARD: testo troncato al limite configurato');
      }
      const result = await this.provider.completeJSON(stdPrompt, null, {
        systemPrompt,
        temperature: llmTemperature,
        maxTokens: llmMaxTokens,
      });
      extractedFields = result.data;
      accumulate(result);
    }

    // Provider/modello effettivi (dal risultato LLM; fallback al provider risolto).
    const finalModel = usedModel || this.provider.model || 'default';
    const finalProvider = usedProvider || providerForModel(finalModel, this._optProvider);

    // Log costo PRIMA dell'update così possiamo persistere il costo reale (input+output token,
    // modello effettivo) anche in processingCost — evita la vecchia stima fissa $3/1M sui soli input.
    const costManager = new CostManager();
    const costData = await costManager.recordCost(
      documentId,
      null, // Fetched inside CostManager
      'extraction',
      finalProvider,
      finalModel,
      totalInputTokens,
      totalOutputTokens
    );

    // Update document
    await prisma.document.update({
      where: { id: documentId },
      data: {
        extractedFields,
        status: 'VALIDATING',
        processingCost: (document.processingCost || 0) + (costData.cost || 0),
      },
    });

    await prisma.processingLog.create({
      data: {
        documentId,
        step: 'extraction',
        status: 'completed',
        details: {
          fieldsExtracted: Object.keys(extractedFields).length,
          usedTemplate: !!document.template,
          templateId: document.templateId,
          category,
          strategy,
          model: finalModel,
          tokensUsed: totalInputTokens,
          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens,
        },
        duration: Date.now() - startTime,
        cost: costData.cost, // Populated by CostManager
        provider: finalProvider,
      },
    });

    return {
      documentId,
      extractedFields,
      fieldsCount: Object.keys(extractedFields).length,
      usedTemplate: !!document.template,
      usage: { inputTokens: totalInputTokens, outputTokens: totalOutputTokens }
    };
  }
}
