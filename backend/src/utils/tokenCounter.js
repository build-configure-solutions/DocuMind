import { LLM_PRICING } from './constants.js';
import { getPricing as getCatalogPricing } from './pricingRegistry.js';

/**
 * Estimate token count from text
 * Rule of thumb: ~4 characters per token for English, ~3 for Italian
 */
export function estimateTokenCount(text) {
  if (!text) return 0;
  // Average ~3.5 chars per token for mixed languages
  return Math.ceil(text.length / 3.5);
}

/**
 * Estimate token count from file size (before text extraction)
 * Rough estimate: 1KB of text ≈ 200-300 tokens
 */
export function estimateTokensFromFileSize(fileSizeBytes, isDigital = true) {
  const textRatio = isDigital ? 0.7 : 0.3; // digital PDFs have more extractable text
  const estimatedTextBytes = fileSizeBytes * textRatio;
  return Math.ceil(estimatedTextBytes / 4); // ~4 bytes per token
}

/**
 * Calculate cost for a given model and token counts
 */
export function calculateCost(model, inputTokens, outputTokens) {
  // Listino statico (constants) con fallback al listino runtime del Catalogo Modelli
  // (SuperAdmin): così anche i deployment Foundry con nome custom hanno una stima costi.
  const pricing = LLM_PRICING[model] || getCatalogPricing(model);
  if (!pricing) {
    return { cost: 0, breakdown: { input: 0, output: 0 }, model, error: 'Unknown model' };
  }

  const inputCost = (inputTokens / 1_000_000) * pricing.input;
  const outputCost = (outputTokens / 1_000_000) * pricing.output;

  return {
    cost: inputCost + outputCost,
    breakdown: {
      input: inputCost,
      output: outputCost,
      inputTokens,
      outputTokens,
    },
    model,
    provider: pricing.provider,
  };
}

/**
 * Estimate total pipeline cost for a document
 */
export function estimatePipelineCost(model, fileSizeBytes, isDigital) {
  const tokens = estimateTokensFromFileSize(fileSizeBytes, isDigital);

  // Classification: input (text) + output (~100 tokens)
  const classificationCost = calculateCost(model, tokens, 100);

  // Extraction: input (text + prompt ~500) + output (~500 tokens)
  const extractionCost = calculateCost(model, tokens + 500, 500);

  // Embedding: fixed cost for text-embedding-3-small
  const embeddingCost = (tokens / 1_000_000) * 0.02; // $0.02 per 1M tokens

  return {
    classification: classificationCost,
    extraction: extractionCost,
    embedding: { cost: embeddingCost },
    total: classificationCost.cost + extractionCost.cost + embeddingCost,
    estimatedTokens: tokens,
  };
}
