import { jest, describe, it, expect, beforeAll } from '@jest/globals';

// Mock dipendenze esterne prima dell'import
jest.unstable_mockModule('../../src/config/database.js', () => ({
  prisma: { costRecord: { create: jest.fn().mockResolvedValue({}) } },
  // Fase 5: costManager importa anche readPrisma (routing letture su replica) e readPool
  // (raw pool, usato per readPool.dbSchema nelle cost SQL schema-qualified).
  readPrisma: {
    costRecord: {
      aggregate: jest.fn().mockResolvedValue({ _sum: {}, _count: 0 }),
      groupBy: jest.fn().mockResolvedValue([]),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $queryRawUnsafe: jest.fn().mockResolvedValue([]),
  },
  // Fase 5: costManager importa anche readPool (schema tenant per il $queryRaw del summary).
  readPool: { dbSchema: 'public', query: jest.fn().mockResolvedValue({ rows: [] }) },
}));

jest.unstable_mockModule('../../src/middleware/quotaEnforcer.js', () => ({
  incrementQuota: jest.fn().mockResolvedValue(undefined),
}));

jest.unstable_mockModule('../../src/config/logger.js', () => ({
  getLogger: () => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }),
}));

let CostManager;
let OCR_PRICING;
let LLM_PRICING;

beforeAll(async () => {
  const mod = await import('../../src/services/costManager.js');
  CostManager = mod.CostManager;
  const constants = await import('../../src/utils/constants.js');
  OCR_PRICING = constants.OCR_PRICING;
  LLM_PRICING = constants.LLM_PRICING;
});

describe('CostManager — estimateAllOptions', () => {
  const manager = () => new CostManager();

  it('documento digitale → solo costi LLM, nessun OCR', async () => {
    const doc = { id: 'doc-1', fileSize: 50000 };
    const analysis = {
      fileInfo: { isDigital: true, isImage: false, pageCount: 1 },
      recommendation: {},
    };

    const estimates = await manager().estimateAllOptions(doc, analysis);

    // Nessuna chiave OCR per documenti digitali
    expect(Object.keys(estimates).every(k => !k.startsWith('tesseract') && !k.startsWith('azure_di_')
      || k.startsWith('direct_'))).toBe(true);

    // Almeno una stima LLM
    const directKeys = Object.keys(estimates).filter(k => k.startsWith('direct_'));
    expect(directKeys.length).toBeGreaterThan(0);

    // ocrCost sempre 0 per digitale
    directKeys.forEach(k => expect(estimates[k].ocrCost).toBe(0));
  });

  it('documento immagine → include stima Tesseract (costo 0) e Azure DI', async () => {
    const doc = { id: 'doc-2', fileSize: 200000 };
    const analysis = {
      fileInfo: { isDigital: false, isImage: true, pageCount: 3 },
      recommendation: {},
    };

    const estimates = await manager().estimateAllOptions(doc, analysis);

    expect(estimates.tesseract).toBeDefined();
    expect(estimates.tesseract.ocrCost).toBe(0);
    expect(estimates.tesseract.isLocal).toBe(true);

    expect(estimates.azure_di).toBeDefined();
    const expectedAzureCost = 3 * OCR_PRICING.azure_di.read;
    expect(estimates.azure_di.ocrCost).toBeCloseTo(expectedAzureCost, 6);
  });

  it('i modelli ollama hanno costo LLM (classificazione+estrazione) = 0', async () => {
    const doc = { id: 'doc-3', fileSize: 100000 };
    const analysis = {
      fileInfo: { isDigital: true, isImage: false, pageCount: 1 },
      recommendation: {},
    };

    const estimates = await manager().estimateAllOptions(doc, analysis);

    const ollamaModels = Object.entries(LLM_PRICING)
      .filter(([, v]) => v.provider === 'ollama')
      .map(([k]) => k);

    ollamaModels.forEach(model => {
      const key = `direct_${model}`;
      if (estimates[key]) {
        // Gli step LLM (classificazione + estrazione) sono gratuiti con ollama.
        // NB: totalCost NON è 0 perché la pipeline include un costo fisso di embedding
        // (text-embedding-3-small, cloud) indipendente dal modello LLM scelto.
        expect(estimates[key].breakdown.classification.cost).toBe(0);
        expect(estimates[key].breakdown.extraction.cost).toBe(0);
        expect(estimates[key].isLocal).toBe(true);
      }
    });
  });

  it('totalCost = ocrCost + llmCost per documenti non digitali', async () => {
    const doc = { id: 'doc-4', fileSize: 150000 };
    const analysis = {
      fileInfo: { isDigital: false, isImage: true, pageCount: 2 },
      recommendation: {},
    };

    const estimates = await manager().estimateAllOptions(doc, analysis);

    Object.entries(estimates).forEach(([key, est]) => {
      if (est.llmCost !== undefined && est.ocrCost !== undefined) {
        expect(est.totalCost).toBeCloseTo(est.ocrCost + est.llmCost, 8);
      }
    });
  });
});
