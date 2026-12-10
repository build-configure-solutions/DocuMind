import { QualityAnalyzer } from './qualityAnalyzer.js';
import { createOCREngine } from './ocr/engineFactory.js';
import { getOcrLanguages } from '../config/locale.js';
import { getSharedProviderAsync } from './storage/index.js';
import { createLLMProvider, getDefaultProvider } from './llm/providerFactory.js';
import { CostManager } from './costManager.js';
import { prisma } from '../config/database.js';
import { systemPrisma } from '../config/database.js';
import { tenantContext } from '../context.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('documentRouter');

const qualityAnalyzer = new QualityAnalyzer();
const costManager = new CostManager();

/**
 * Document Router - Intelligently routes documents to OCR or LLM
 */
export class DocumentRouter {
  /**
   * Get the Azure DI model configured for the current tenant
   */
  async _getAzureDIModel() {
    try {
      const slug = tenantContext.getStore()?.tenantSlug;
      if (!slug) return process.env.AZURE_DI_MODEL || 'prebuilt-read';
      const tenant = await systemPrisma.tenant.findUnique({ where: { slug } });
      const meta = (tenant?.metadata && typeof tenant.metadata === 'object') ? tenant.metadata : {};
      return meta.azureDIModel || process.env.AZURE_DI_MODEL || 'prebuilt-read';
    } catch {
      return process.env.AZURE_DI_MODEL || 'prebuilt-read';
    }
  }

  /**
   * Analyze a document and prepare routing options for the user
   */
  async analyzeAndRecommend(documentId) {
    const document = await prisma.document.findUnique({ where: { id: documentId } });
    if (!document) throw new Error('Document not found');

    // Update status
    await prisma.document.update({
      where: { id: documentId },
      data: { status: 'ANALYZING_QUALITY' },
    });

    // Run quality analysis
    const analysis = await qualityAnalyzer.analyze(document.filePath, document.mimeType);

    // Estimate costs for all options
    const costEstimates = await costManager.estimateAllOptions(document, analysis);

    // Atomic save: persist analysis results + log together
    // (wrap only the quick DB writes — NOT the long-running analyzer.analyze() call above)
    await prisma.$transaction([
      prisma.document.update({
        where: { id: documentId },
        data: {
          qualityScore: analysis.qualityScore,
          complexityLevel: analysis.complexityLevel,
          qualityDetails: {
            ...analysis.qualityDetails,
            extractedText: analysis.extractedText || null,
          },
          isDigital: analysis.fileInfo.isDigital,
          pageCount: analysis.fileInfo.pageCount,
          // For digital PDFs, store rawText immediately so it's never lost
          ...(analysis.extractedText ? { rawText: analysis.extractedText } : {}),
          status: 'ROUTING',
        },
      }),
      prisma.processingLog.create({
        data: {
          documentId,
          step: 'quality_analysis',
          status: 'completed',
          details: { analysis, costEstimates },
        },
      }),
    ]);

    return {
      documentId,
      analysis,
      costEstimates,
      recommendation: analysis.recommendation,
    };
  }

  /**
   * Route a document based on user's choice
   */
  async route(documentId, choice) {
    const { method, engine, provider, model } = choice;
    const document = await prisma.document.findUnique({ where: { id: documentId } });
    if (!document) throw new Error('Document not found');

    const startTime = Date.now();
    let result;

    try {
      if (method === 'OCR') {
        // OCR route with fallback chain
        const primaryEngine = engine || 'tesseract';
        // Engine effettivamente usato per il testo finale: se Tesseract scala su Azure DI,
        // il costo va attribuito ad azure_di (altrimenti la spesa fallback resta invisibile).
        let effectiveEngine = primaryEngine;
        await prisma.document.update({
          where: { id: documentId },
          data: { status: 'PROCESSING_OCR', routingMethod: 'OCR', ocrEngine: primaryEngine },
        });

        await this._log(documentId, 'ocr_processing', 'started', { engine: primaryEngine });

        // Fase 4: garantisce il file su disco locale per gli OCR engine (che leggono un
        // path). Fast-path se filePath esiste già (single-host); altrimenti scarica dallo
        // storage condiviso (S3/Azure) in un temp → worker realmente multi-nodo.
        const storage = await getSharedProviderAsync();
        const localFile = await storage.ensureLocal(document);

        try {
          const ocrEngine = createOCREngine(primaryEngine);
          const ocrOpts = { preprocess: true, language: getOcrLanguages() };
          if (primaryEngine === 'azure_di') {
            ocrOpts.modelId = await this._getAzureDIModel();
          }
          result = await ocrEngine.recognize(localFile.path, ocrOpts);

          const isTextGarbage = (text) => {
            if (!text || text.trim().length < 20) return true;
            // Calcola la densità di caratteri non alfanumerici (ignorando spazi, newline e punteggiatura base)
            const specialChars = text.match(/[^a-zA-Z0-9\s.,;:'"()-]/g) || [];
            const specialRatio = specialChars.length / text.length;
            return specialRatio > 0.15; // Se più del 15% del testo sono caratteri strani, è probabile glitch
          };

          const textLooksLikeGarbage = result.text ? isTextGarbage(result.text) : true;

          // Confidence-based escalation OR garbage text escalation
          if ((result.confidence < 0.6 || textLooksLikeGarbage) && primaryEngine === 'tesseract') {
            await this._log(documentId, 'ocr_processing', 'low_confidence_or_garbage', {
              engine: primaryEngine,
              confidence: result.confidence,
              garbageDetected: textLooksLikeGarbage,
              message: 'Riscontrata scarsa confidenza o testo incomprensibile (glitch), scalo su Azure DI',
            });

            try {
              const fallbackEngine = createOCREngine('azure_di');
              const azureModel = await this._getAzureDIModel();
              const fallbackResult = await fallbackEngine.recognize(localFile.path, { language: getOcrLanguages(), modelId: azureModel });

              // Sostituisci il risultato se il fallback va a buon fine, a meno che Azure non dia errori
              if (fallbackResult.text && fallbackResult.text.trim().length > 0) {
                result = fallbackResult;
                effectiveEngine = 'azure_di';
                await this._log(documentId, 'ocr_fallback', 'completed', {
                  engine: 'azure_di',
                  confidence: fallbackResult.confidence,
                  previousConfidence: result.confidence,
                });
              }

            } catch (fallbackErr) {
              // Keep original Tesseract result if Azure DI fails
              await this._log(documentId, 'ocr_fallback', 'failed', {
                engine: 'azure_di',
                error: fallbackErr.message,
              });
            }
          }
        } catch (primaryErr) {
          // Primary engine failed entirely - try fallback
          await this._log(documentId, 'ocr_processing', 'failed', {
            engine: primaryEngine,
            error: primaryErr.message,
          });

          if (primaryEngine !== 'azure_di') {
            try {
              await this._log(documentId, 'ocr_fallback', 'started', { engine: 'azure_di' });
              const fallbackEngine = createOCREngine('azure_di');
              const azureModel = await this._getAzureDIModel();
              result = await fallbackEngine.recognize(localFile.path, { language: getOcrLanguages(), modelId: azureModel });
              effectiveEngine = 'azure_di';
              await this._log(documentId, 'ocr_fallback', 'completed', {
                engine: 'azure_di',
                confidence: result.confidence,
              });
            } catch (fallbackErr) {
              throw new Error(`All OCR engines failed. Primary (${primaryEngine}): ${primaryErr.message}. Fallback (azure_di): ${fallbackErr.message}`);
            }
          } else {
            throw primaryErr;
          }
        } finally {
          // Rimuove l'eventuale copia temporanea scaricata dallo storage remoto
          // (no-op nel fast-path single-host).
          localFile.cleanup();
        }

        await prisma.document.update({
          where: { id: documentId },
          data: {
            rawText: result.text,
            processingTime: Date.now() - startTime,
          },
        });

        // Record cost (attribuito all'engine EFFETTIVO: azure_di se c'è stato escalation)
        const pages = document.pageCount || 1;
        const costData = await costManager.recordCost(
          documentId,
          null, // Fetched inside CostManager
          'ocr',
          effectiveEngine,
          'default',
          pages,
          0
        );

        await this._log(documentId, 'ocr_processing', 'completed', {
          engine: effectiveEngine,
          confidence: result.confidence,
          textLength: result.text.length,
          duration: Date.now() - startTime,
          cost: costData.cost, // Populated by CostManager
        });

      } else if (method === 'LLM') {
        // LLM route (for digital documents)
        await prisma.document.update({
          where: { id: documentId },
          data: { status: 'PROCESSING_LLM', routingMethod: 'LLM', llmProvider: provider, llmModel: model },
        });

        await this._log(documentId, 'llm_processing', 'started', { provider, model });

        // For digital PDFs, use text already extracted during quality analysis
        // It's stored both in qualityDetails.extractedText AND in rawText (since analyzeAndRecommend saves it)
        let text = document.rawText || document.qualityDetails?.extractedText || '';

        if (!text) {
          // Fallback: re-extract from file using pdf-parse
          try {
            const { detectFileType } = await import('../utils/fileDetector.js');
            const fileInfo = await detectFileType(document.filePath, document.mimeType);
            text = fileInfo.extractedText || '';
          } catch (e) {
            log.warn({ err: e.message }, 'Failed to re-extract text from file');
          }
        }

        let llmUsage = null;
        if (!text) {
          // Last resort: use LLM for extraction (unlikely path for digital PDFs)
          const llmProvider = createLLMProvider(provider || 'claude', { model });
          const response = await llmProvider.complete(
            `Extract all text content from this document. Preserve the original formatting and structure as much as possible.`,
            {
              systemPrompt: 'You are a document text extraction assistant. Extract and return all text from the provided document.',
              maxTokens: 8192,
            }
          );
          text = response.content;
          llmUsage = response.usage;
        }

        result = {
          text,
          confidence: 0.95,
          metadata: { engine: 'llm', provider, model },
          usage: llmUsage,
        };

        await prisma.document.update({
          where: { id: documentId },
          data: {
            rawText: text,
            processingTime: Date.now() - startTime,
          },
        });

        const costData = await costManager.recordCost(
          documentId,
          null,
          'text_extraction', // for LLM text extraction
          provider,
          model,
          result.usage?.inputTokens || 0,
          result.usage?.outputTokens || 0
        );

        await this._log(documentId, 'llm_processing', 'completed', {
          provider,
          model,
          textLength: text.length,
          duration: Date.now() - startTime,
          cost: costData.cost, // Populated by CostManager
        });
      }

      return {
        documentId,
        method,
        engine: engine || provider,
        text: result.text,
        confidence: result.confidence,
        processingTime: Date.now() - startTime,
      };

    } catch (err) {
      await prisma.document.update({
        where: { id: documentId },
        data: { status: 'FAILED', processedAt: new Date() },
      });
      await this._log(documentId, `${(method || 'unknown').toLowerCase()}_processing`, 'failed', {
        error: err.message,
      });
      throw err;
    }
  }

  async _log(documentId, step, status, details) {
    await prisma.processingLog.create({
      data: { documentId, step, status, details, duration: details?.duration },
    });
  }
}
