import { jest, describe, it, test, expect, beforeEach, afterEach } from '@jest/globals';

/**
 * Catalogo Modelli + pricingRegistry runtime.
 * Hermetico: systemPrisma e logger mockati; nessun DB reale.
 */

// Stato SystemSettings simulato in memoria.
let _stored = null; // value della key LLM_MODEL_CATALOG

jest.unstable_mockModule('../../src/config/database.js', () => ({
  systemPrisma: {
    systemSettings: {
      findUnique: jest.fn(async () => (_stored == null ? null : { key: 'LLM_MODEL_CATALOG', value: _stored })),
      upsert: jest.fn(async ({ update }) => { _stored = update.value; return { value: _stored }; }),
    },
  },
}));

jest.unstable_mockModule('../../src/config/logger.js', () => ({
  getLogger: () => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }),
}));

const { getModelCatalog, saveModelCatalog, loadModelCatalog } = await import('../../src/services/modelCatalog.js');
const { getPricing, clearCatalogPricing } = await import('../../src/utils/pricingRegistry.js');
const { modelOmitsTemperature, clearModelCapabilities } = await import('../../src/utils/modelCapabilities.js');
const { calculateCost } = await import('../../src/utils/tokenCounter.js');

beforeEach(() => { _stored = null; clearCatalogPricing(); clearModelCapabilities(); });
afterEach(() => { _stored = null; clearCatalogPricing(); clearModelCapabilities(); });

describe('modelCatalog.saveModelCatalog — validazione', () => {
  test('salva e normalizza una voce valida', async () => {
    const out = await saveModelCatalog([
      { provider: 'CLAUDE', model: 'haiku-prod', label: '  Haiku  ', inputPer1M: 0.25, outputPer1M: 1.25 },
    ]);
    expect(out).toEqual([
      { provider: 'claude', model: 'haiku-prod', label: 'Haiku', inputPer1M: 0.25, outputPer1M: 1.25, noTemperature: false },
    ]);
  });

  test('flag noTemperature: accetta true (bool e stringa)', async () => {
    const a = await saveModelCatalog([{ provider: 'claude', model: 'opus', label: 'O', inputPer1M: 5, outputPer1M: 25, noTemperature: true }]);
    expect(a[0].noTemperature).toBe(true);
    const b = await saveModelCatalog([{ provider: 'claude', model: 'opus2', label: 'O2', inputPer1M: 5, outputPer1M: 25, noTemperature: 'true' }]);
    expect(b[0].noTemperature).toBe(true);
  });

  test('label vuota → default al model id', async () => {
    const out = await saveModelCatalog([{ provider: 'openai', model: 'gpt-4o-mini', inputPer1M: 0.15, outputPer1M: 0.6 }]);
    expect(out[0].label).toBe('gpt-4o-mini');
  });

  test('provider non valido → throw', async () => {
    await expect(saveModelCatalog([{ provider: 'pippo', model: 'x', inputPer1M: 1, outputPer1M: 1 }]))
      .rejects.toThrow(/provider non valido/i);
  });

  test('model con caratteri illegali → throw', async () => {
    await expect(saveModelCatalog([{ provider: 'claude', model: 'bad name!', inputPer1M: 1, outputPer1M: 1 }]))
      .rejects.toThrow(/non valido/i);
  });

  test('prezzo negativo o non numerico → throw', async () => {
    await expect(saveModelCatalog([{ provider: 'claude', model: 'm', inputPer1M: -1, outputPer1M: 1 }]))
      .rejects.toThrow(/prezzi non validi/i);
    await expect(saveModelCatalog([{ provider: 'claude', model: 'm', inputPer1M: 'x', outputPer1M: 1 }]))
      .rejects.toThrow(/prezzi non validi/i);
  });

  test('dedup per model id (ultimo vince)', async () => {
    const out = await saveModelCatalog([
      { provider: 'claude', model: 'dup', label: 'A', inputPer1M: 1, outputPer1M: 2 },
      { provider: 'openai', model: 'dup', label: 'B', inputPer1M: 3, outputPer1M: 4 },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ provider: 'openai', label: 'B', inputPer1M: 3 });
  });
});

describe('modelCatalog ↔ pricingRegistry', () => {
  test('saveModelCatalog popola il pricingRegistry runtime', async () => {
    await saveModelCatalog([{ provider: 'claude', model: 'haiku-prod', label: 'Haiku', inputPer1M: 0.25, outputPer1M: 1.25 }]);
    expect(getPricing('haiku-prod')).toEqual({ input: 0.25, output: 1.25, provider: 'claude' });
  });

  test('loadModelCatalog ricarica il registry dal persistito', async () => {
    _stored = { models: [{ provider: 'openai', model: 'gpt-x', label: 'X', inputPer1M: 1, outputPer1M: 2 }] };
    clearCatalogPricing();
    expect(getPricing('gpt-x')).toBeUndefined();
    await loadModelCatalog();
    expect(getPricing('gpt-x')).toEqual({ input: 1, output: 2, provider: 'openai' });
  });

  test('saveModelCatalog popola le capabilities (noTemperature)', async () => {
    await saveModelCatalog([
      { provider: 'claude', model: 'opus-4-8', label: 'Opus', inputPer1M: 5, outputPer1M: 25, noTemperature: true },
      { provider: 'claude', model: 'sonnet', label: 'Sonnet', inputPer1M: 3, outputPer1M: 15 },
    ]);
    expect(modelOmitsTemperature('opus-4-8')).toBe(true);
    expect(modelOmitsTemperature('sonnet')).toBe(false);
    expect(modelOmitsTemperature('non-esiste')).toBe(false);
  });

  test('getModelCatalog legge sia il formato {models:[...]} sia l\'array nudo', async () => {
    _stored = { models: [{ provider: 'claude', model: 'a', label: 'a', inputPer1M: 1, outputPer1M: 1 }] };
    expect(await getModelCatalog()).toHaveLength(1);
    _stored = [{ provider: 'claude', model: 'b', label: 'b', inputPer1M: 1, outputPer1M: 1 }];
    expect(await getModelCatalog()).toHaveLength(1);
  });
});

describe('tokenCounter.calculateCost — fallback al catalogo', () => {
  test('modello del listino statico → prezzo statico', () => {
    const { cost } = calculateCost('gpt-4o-mini', 1_000_000, 1_000_000);
    expect(cost).toBeCloseTo(0.15 + 0.6, 6);
  });

  test('modello catalogato (non a listino) → usa il prezzo runtime', async () => {
    await saveModelCatalog([{ provider: 'claude', model: 'haiku-foundry', label: 'H', inputPer1M: 0.25, outputPer1M: 1.25 }]);
    const { cost } = calculateCost('haiku-foundry', 1_000_000, 1_000_000);
    expect(cost).toBeCloseTo(0.25 + 1.25, 6);
  });

  test('modello sconosciuto (né listino né catalogo) → costo 0', () => {
    const { cost, error } = calculateCost('inesistente-xyz', 1_000_000, 1_000_000);
    expect(cost).toBe(0);
    expect(error).toBe('Unknown model');
  });
});
