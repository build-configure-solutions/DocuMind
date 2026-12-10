/**
 * Conversione USD → EUR degli importi mostrati (listini e CostRecord sono in USD).
 */
import { convertCosts, isValidRate } from '../../src/services/currencySettings.js';
import { simulateCosts, pricingInCurrency, ocrEnginesInCurrency, OCR_ENGINES } from '../../src/services/costSimulator.js';

describe('convertCosts', () => {
  test('converte i costi, non token, conteggi e date', () => {
    const out = convertCosts({
      totalCost: 10, totalTokens: 5000, recordCount: 3, period: '30d',
      byProvider: { claude: 4, openai: 6 },
      dailyCosts: [{ date: '2026-11-01', cost: 2 }],
      dipartimentiBreakdown: [{ id: 'd1', nome: 'X', cost: 1 }],
      records: [{ id: 'r', inputTokens: 100, outputTokens: 50, totalCost: 0.5, createdAt: new Date('2026-11-01') }],
      tenants: [{ slug: 't', totalCost: 3, totalTokens: 99, operationCount: 4, byOperation: { extraction: 3 } }],
      platformTotal: 3, platformTokens: 99,
    }, 0.5);
    expect(out.totalCost).toBe(5);
    expect(out.totalTokens).toBe(5000);
    expect(out.recordCount).toBe(3);
    expect(out.byProvider).toEqual({ claude: 2, openai: 3 });
    expect(out.dailyCosts[0]).toEqual({ date: '2026-11-01', cost: 1 });
    expect(out.dipartimentiBreakdown[0].cost).toBe(0.5);
    expect(out.records[0]).toMatchObject({ inputTokens: 100, outputTokens: 50, totalCost: 0.25 });
    expect(out.records[0].createdAt).toBeInstanceOf(Date);
    expect(out.tenants[0]).toMatchObject({ totalCost: 1.5, totalTokens: 99, operationCount: 4, byOperation: { extraction: 1.5 } });
    expect(out.platformTotal).toBe(1.5);
    expect(out.platformTokens).toBe(99);
  });

  test('tasso valido', () => {
    expect(isValidRate(0.86)).toBe(true);
    expect(isValidRate(0)).toBe(false);
    expect(isValidRate(NaN)).toBe(false);
    expect(isValidRate(500)).toBe(false);
  });
});

describe('simulazione e listino nella valuta mostrata', () => {
  const PRICES = { m: { input: 10, output: 20, provider: 'x' } };
  test('simulateCosts applica il cambio a OCR, LLM e prezzi', () => {
    const r = simulateCosts({
      ocr: { documents: 1000, pagesPerDocument: 1, engine: 'azure_di_prebuilt' },
      llm: { documents: 1000, model: 'm', phases: [{ operation: 'x', inputTokens: 1000, outputTokens: 0, share: 1 }] },
    }, PRICES, { rate: 0.5 });
    expect(r.ocr.perPage).toBeCloseTo(OCR_ENGINES.azure_di_prebuilt.perPage * 0.5, 12);
    expect(r.ocr.cost).toBeCloseTo(5, 10);
    expect(r.llm.price.input).toBe(5);
    expect(r.llm.cost).toBeCloseTo(5, 10);
    expect(r.total).toBeCloseTo(10, 10);
  });
  test('listino e motori OCR convertiti', () => {
    const p = pricingInCurrency(2);
    expect(p.ocr.azure_di.read).toBeCloseTo(0.003, 12);
    expect(p.llm['gpt-4o'].input).toBe(5);
    expect(ocrEnginesInCurrency(2).azure_di_read.perPage).toBeCloseTo(0.003, 12);
  });
});
