/**
 * Simulazione costi OCR/LLM (pagina Costi → "Simulazione"): calcolo puro sul listino.
 */
import { simulateCosts, LLM_PHASES, OCR_ENGINES, priceTable } from '../../src/services/costSimulator.js';
import { setCatalogPricing, clearCatalogPricing } from '../../src/utils/pricingRegistry.js';

const PRICES = { 'm-test': { input: 3, output: 15, provider: 'claude' } };

describe('simulateCosts', () => {
  test('OCR: pagine × costo per pagina del motore', () => {
    const r = simulateCosts({ ocr: { documents: 1000, pagesPerDocument: 4, engine: 'azure_di_read' } }, PRICES);
    expect(r.ocr.pages).toBe(4000);
    expect(r.ocr.cost).toBeCloseTo(4000 * OCR_ENGINES.azure_di_read.perPage, 10);
    expect(r.llm.cost).toBe(0);
    expect(r.total).toBeCloseTo(6, 10);
  });

  test('Tesseract è gratuito', () => {
    const r = simulateCosts({ ocr: { documents: 500, pagesPerDocument: 10, engine: 'tesseract' } }, PRICES);
    expect(r.ocr.cost).toBe(0);
  });

  test('LLM: token per fase × incidenza × documenti, prezzi per 1M token', () => {
    const phases = [
      { operation: 'classification', inputTokens: 1000, outputTokens: 100, share: 1 },
      { operation: 'template_generation', inputTokens: 2000, outputTokens: 1000, share: 0.5 },
    ];
    const r = simulateCosts({ llm: { documents: 1000, model: 'm-test', phases } }, PRICES);
    // classification: 1M in, 0.1M out → 3 + 1.5 = 4.5 ; template: 500 run → 1M in, 0.5M out → 3 + 7.5 = 10.5
    expect(r.llm.phases[0].cost).toBeCloseTo(4.5, 10);
    expect(r.llm.phases[1].runs).toBe(500);
    expect(r.llm.phases[1].cost).toBeCloseTo(10.5, 10);
    expect(r.llm.cost).toBeCloseTo(15, 10);
    expect(r.llm.costPerDocument).toBeCloseTo(0.015, 10);
    expect(r.total).toBeCloseTo(15, 10);
  });

  test('senza fasi usa i consumi tipici della pipeline', () => {
    const r = simulateCosts({ llm: { documents: 10, model: 'm-test' } }, PRICES);
    expect(r.llm.phases.map((p) => p.operation)).toEqual(LLM_PHASES.map((p) => p.operation));
    expect(r.llm.cost).toBeGreaterThan(0);
  });

  test('costo per documento sul massimo tra documenti OCR e LLM', () => {
    const r = simulateCosts({
      ocr: { documents: 200, pagesPerDocument: 1, engine: 'azure_di_prebuilt' },
      llm: { documents: 1000, model: 'm-test', phases: [{ operation: 'x', inputTokens: 1000, outputTokens: 0, share: 1 }] },
    }, PRICES);
    expect(r.total).toBeCloseTo(2 + 3, 10);
    expect(r.costPerDocument).toBeCloseTo(5 / 1000, 10);
  });

  test('errori di input → SimulationError 400', () => {
    expect(() => simulateCosts({ ocr: { documents: -1 } }, PRICES)).toThrow(/documenti OCR/);
    expect(() => simulateCosts({ ocr: { documents: 1, engine: 'boh' } }, PRICES)).toThrow(/Motore OCR/);
    expect(() => simulateCosts({ llm: { documents: 5, model: 'sconosciuto' } }, PRICES)).toThrow(/senza prezzo/);
    expect(() => simulateCosts({ llm: { documents: 5 } }, PRICES)).toThrow(/Scegli il modello/);
    try { simulateCosts({ llm: { documents: 'x', model: 'm-test' } }, PRICES); } catch (e) { expect(e.status).toBe(400); }
  });

  test('zero documenti LLM non richiede il modello', () => {
    expect(simulateCosts({ llm: { documents: 0 } }, PRICES).total).toBe(0);
  });
});

describe('priceTable', () => {
  afterEach(() => clearCatalogPricing());
  test('include i modelli del Catalogo, il listino statico ha la precedenza', () => {
    setCatalogPricing([
      { model: 'foundry-custom', inputPer1M: 1, outputPer1M: 2, provider: 'openai' },
      { model: 'gpt-4o', inputPer1M: 999, outputPer1M: 999 },
    ]);
    const t = priceTable();
    expect(t['foundry-custom']).toEqual({ input: 1, output: 2, provider: 'openai' });
    expect(t['gpt-4o'].input).toBe(2.5);
  });
});

describe('aggregati multi-ente (preventivo con la media di tutti gli enti)', () => {
  let mod;
  beforeAll(async () => { mod = await import('../../src/services/costSimulator.js'); });
  test('somma documenti e token tra enti e ricalcola le medie', () => {
    const a = { documents: 2, ops: { classification: { docs: 2, inp: 4000, outp: 400 }, ocr: { docs: 1, inp: 4, outp: 0 } }, models: { 'claude-sonnet-4-6': 3 }, engines: { azure_di: 1 } };
    const b = { documents: 2, ops: { classification: { docs: 2, inp: 2000, outp: 200 }, ocr: { docs: 1, inp: 2, outp: 0 } }, models: { 'gpt-4o': 5 }, engines: { tesseract: 1 } };
    const base = mod.buildBaseline(mod.mergeAggregates([a, b]));
    expect(base.documents).toBe(4);
    const cls = base.phases.find((p) => p.operation === 'classification');
    expect(cls).toMatchObject({ inputTokens: 1500, outputTokens: 150, share: 1, documents: 4, source: 'history' });
    expect(base.ocr).toMatchObject({ documents: 2, share: 0.5, pagesPerDocument: 3 });
    expect(base.suggestedModel).toBe('gpt-4o');
  });
  test('senza storico (valori tipici) tutte le fasi sono "default"', () => {
    const base = mod.buildBaseline(mod.emptyAggregates());
    expect(base.documents).toBe(0);
    expect(base.phases.every((p) => p.source === 'default')).toBe(true);
    expect(base.ocr.share).toBeNull();
    expect(base.suggestedModel).toBeNull();
  });
});
