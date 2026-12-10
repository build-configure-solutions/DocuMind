import { prisma, readPrisma, readPool } from '../config/database.js';
import { LLM_PRICING, OCR_PRICING } from '../utils/constants.js';
import { estimateTokensFromFileSize, calculateCost, estimatePipelineCost } from '../utils/tokenCounter.js';
import { incrementQuota } from '../middleware/quotaEnforcer.js';
import { tenantContext } from '../context.js';

/**
 * Cost Manager - Estimates and tracks processing costs
 */
export class CostManager {
  /**
   * Estimate costs for all processing options
   */
  async estimateAllOptions(document, analysis) {
    const { fileInfo } = analysis;
    const estimates = {};

    // OCR Options
    if (!fileInfo.isDigital || fileInfo.isImage) {
      // Tesseract (free)
      estimates.tesseract = {
        ocrCost: 0,
        label: 'Tesseract.js (Gratuito)',
        isLocal: true,
        estimatedAccuracy: analysis.recommendation?.costComparison?.tesseract?.estimatedAccuracy || 0.75,
      };

      // Azure DI
      const azureCost = (fileInfo.pageCount || 1) * OCR_PRICING.azure_di.read;
      estimates.azure_di = {
        ocrCost: azureCost,
        label: 'Azure Document Intelligence',
        isLocal: false,
        estimatedAccuracy: analysis.recommendation?.costComparison?.azure_di?.estimatedAccuracy || 0.92,
      };
    }

    // LLM pipeline costs (for classification + extraction after OCR)
    const availableModels = Object.keys(LLM_PRICING);

    for (const model of availableModels) {
      const pipelineCost = estimatePipelineCost(model, document.fileSize, fileInfo.isDigital);
      const pricing = LLM_PRICING[model];

      // Combine with OCR costs if applicable
      if (!fileInfo.isDigital) {
        // For non-digital docs: OCR cost + LLM pipeline cost
        if (estimates.tesseract) {
          estimates[`tesseract_${model}`] = {
            ocrCost: 0,
            llmCost: pipelineCost.total,
            totalCost: pipelineCost.total,
            label: `Tesseract + ${model}`,
            breakdown: pipelineCost,
            isLocal: pricing.provider === 'ollama',
          };
        }
        if (estimates.azure_di) {
          const azureCost = estimates.azure_di.ocrCost;
          estimates[`azure_di_${model}`] = {
            ocrCost: azureCost,
            llmCost: pipelineCost.total,
            totalCost: azureCost + pipelineCost.total,
            label: `Azure DI + ${model}`,
            breakdown: pipelineCost,
            isLocal: false,
          };
        }
      } else {
        // For digital docs: only LLM pipeline cost
        estimates[`direct_${model}`] = {
          ocrCost: 0,
          llmCost: pipelineCost.total,
          totalCost: pipelineCost.total,
          label: `Diretto con ${model}`,
          breakdown: pipelineCost,
          isLocal: pricing.provider === 'ollama',
        };
      }
    }

    return estimates;
  }

  /**
   * Record actual cost for a processing operation.
   *
   * @param {string|null} documentId
   * @param {string|null} userId
   * @param {string} operation
   * @param {string} provider
   * @param {string} model
   * @param {number} inputTokens
   * @param {number} outputTokens
   * @param {object} [ctx] - contesto opzionale: { progettoId, dipartimentoId, tenantSlug, pages }
   */
  async recordCost(documentId, userId, operation, provider, model, inputTokens, outputTokens, ctx = {}) {
    let finalUserId = userId;
    let finalProgettoId = ctx.progettoId;
    let finalDipartimentoId = ctx.dipartimentoId;
    let finalTenantSlug = ctx.tenantSlug;

    if (!finalTenantSlug) {
      finalTenantSlug = tenantContext.getStore()?.tenantSlug;
    }

    // Se mancano dati di aggregazione ma abbiamo un documentId, li recuperiamo automaticamente
    if (documentId && (!finalUserId || !finalProgettoId || !finalDipartimentoId)) {
      const doc = await prisma.document.findUnique({
        where: { id: documentId },
        select: { uploadedById: true, progettoId: true, dipartimentoId: true }
      });
      if (doc) {
        if (!finalUserId) finalUserId = doc.uploadedById;
        if (!finalProgettoId) finalProgettoId = doc.progettoId;
        if (!finalDipartimentoId) finalDipartimentoId = doc.dipartimentoId;
      }
    }

    // Calcolo del costo: differenziamo tra OCR e LLM
    let cost = 0;
    const totalTokens = (inputTokens || 0) + (outputTokens || 0);

    if (operation === 'ocr' && provider === 'azure_di') {
      const pages = inputTokens || 1; // Per l'OCR usiamo inputTokens come numero di pagine
      cost = pages * OCR_PRICING.azure_di.read;
    } else {
      const costData = calculateCost(model, inputTokens, outputTokens);
      cost = costData.cost;
    }

    await prisma.costRecord.create({
      data: {
        documentId,
        userId: finalUserId,
        progettoId: finalProgettoId ?? null,
        dipartimentoId: finalDipartimentoId ?? null,
        operation,
        provider: provider || 'unknown',
        model: model || 'default',
        inputTokens,
        outputTokens,
        totalCost: cost,
      },
    });

    // Sprint 3.2: incrementa quota mensile del tenant (fire-and-forget)
    if (finalTenantSlug && (totalTokens > 0 || (operation === 'ocr' && inputTokens > 0))) {
      incrementQuota(finalTenantSlug, {
        tokens: operation === 'ocr' ? 0 : totalTokens,
        pages:  operation === 'ocr' ? inputTokens : (ctx.pages ?? 0),
      });
    }

    return { cost };
  }

  /**
   * Get cost summary for dashboard
   */
  async getCostSummary(period = '30d') {
    const daysMap = { '7d': 7, '30d': 30, '90d': 90, '365d': 365 };
    const days = daysMap[period] || 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const where = { createdAt: { gte: since } };

    // SCALE-5a: aggregazione lato DB — niente più caricamento di TUTTI i CostRecord in
    // memoria (con migliaia di doc/giorno × ~6 op la tabella cresce a milioni di righe).
    // groupBy per le dimensioni categoriche + aggregate per i totali, in parallelo;
    // il breakdown giornaliero usa raw SQL (date_trunc, non esprimibile via groupBy Prisma).
    // Lo schema del tenant per qualificare il $queryRaw: il query engine Prisma NON ha il
    // search_path del tenant (a differenza del pool raw), e con PgBouncer una tabella non
    // qualificata ("CostRecord") non viene trovata. Lo schema è validato (allowlist).
    const schema = readPool.dbSchema;
    if (!schema || !/^[a-zA-Z0-9_]+$/.test(schema)) {
      throw new Error(`getCostSummary: schema tenant assente o non valido ("${schema}")`);
    }

    // Fase 5: letture analitiche pesanti → read-replica (readPrisma); tollerano il lag.
    const [totals, provRows, opRows, progRows, dipRows, dailyRows, areaRows, catRows] = await Promise.all([
      readPrisma.costRecord.aggregate({
        where,
        _sum: { totalCost: true, inputTokens: true, outputTokens: true },
        _count: true,
      }),
      readPrisma.costRecord.groupBy({ by: ['provider'], where, _sum: { totalCost: true } }),
      readPrisma.costRecord.groupBy({ by: ['operation'], where, _sum: { totalCost: true } }),
      readPrisma.costRecord.groupBy({ by: ['progettoId'], where: { ...where, progettoId: { not: null } }, _sum: { totalCost: true } }),
      readPrisma.costRecord.groupBy({ by: ['dipartimentoId'], where: { ...where, dipartimentoId: { not: null } }, _sum: { totalCost: true } }),
      readPrisma.$queryRawUnsafe(
        `SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, SUM("totalCost") AS cost
         FROM "${schema}"."CostRecord"
         WHERE "createdAt" >= $1
         GROUP BY 1 ORDER BY 1`,
        since,
      ),
      // Area/Tipologia non sono su CostRecord → join a Document (vale anche sui dati esistenti).
      readPrisma.$queryRawUnsafe(
        `SELECT d."areaId" AS id, SUM(c."totalCost") AS cost
         FROM "${schema}"."CostRecord" c JOIN "${schema}"."Document" d ON d.id = c."documentId"
         WHERE c."createdAt" >= $1 AND d."areaId" IS NOT NULL
         GROUP BY d."areaId"`,
        since,
      ),
      readPrisma.$queryRawUnsafe(
        `SELECT d."finalCategory" AS cat, SUM(c."totalCost") AS cost
         FROM "${schema}"."CostRecord" c JOIN "${schema}"."Document" d ON d.id = c."documentId"
         WHERE c."createdAt" >= $1 AND d."finalCategory" IS NOT NULL
         GROUP BY d."finalCategory"`,
        since,
      ),
    ]);

    const toMap = (rows, key) => {
      const out = {};
      for (const r of rows) out[r[key]] = r._sum.totalCost || 0;
      return out;
    };

    return {
      totalCost: totals._sum.totalCost || 0,
      totalTokens: (totals._sum.inputTokens || 0) + (totals._sum.outputTokens || 0),
      recordCount: totals._count,
      byProvider: toMap(provRows, 'provider'),
      byOperation: toMap(opRows, 'operation'),
      byProgetto: toMap(progRows, 'progettoId'),
      byDipartimento: toMap(dipRows, 'dipartimentoId'),
      byArea: Object.fromEntries(areaRows.map((r) => [r.id, Number(r.cost)])),
      byTipologia: Object.fromEntries(catRows.map((r) => [r.cat, Number(r.cost)])),
      dailyCosts: Object.fromEntries(dailyRows.map((r) => [r.day, Number(r.cost)])),
      period,
    };
  }

  /**
   * Get cost history with pagination
   */
  async getCostHistory(page = 1, limit = 20) {
    const skip = (page - 1) * limit;

    const [records, total] = await Promise.all([
      readPrisma.costRecord.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      readPrisma.costRecord.count(),
    ]);

    return {
      records,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}
