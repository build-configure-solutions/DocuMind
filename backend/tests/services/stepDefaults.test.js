import { jest, describe, test, expect, beforeEach } from '@jest/globals';

/**
 * Default GLOBALI modello→fase (SuperAdmin). Hermetico: systemPrisma key-aware in memoria,
 * logger mockato. Il catalogo è seminato via saveModelCatalog (stessa mock-store).
 */
let _store = {}; // key → value

jest.unstable_mockModule('../../src/config/database.js', () => ({
  systemPrisma: {
    systemSettings: {
      findUnique: jest.fn(async ({ where }) => (_store[where.key] == null ? null : { key: where.key, value: _store[where.key] })),
      upsert: jest.fn(async ({ where, update }) => { _store[where.key] = update.value; return { value: _store[where.key] }; }),
    },
  },
}));

jest.unstable_mockModule('../../src/config/logger.js', () => ({
  getLogger: () => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }),
}));

const { saveModelCatalog } = await import('../../src/services/modelCatalog.js');
const { getGlobalStepDefaults, saveGlobalStepDefaults, loadGlobalStepDefaults } = await import('../../src/services/stepDefaults.js');
const { getGlobalStepModel, clearGlobalStepModels } = await import('../../src/utils/globalStepModels.js');

async function seedCatalog() {
  await saveModelCatalog([
    { provider: 'claude', model: 'haiku-x', label: 'Haiku', inputPer1M: 0.25, outputPer1M: 1.25 },
    { provider: 'claude', model: 'sonnet-x', label: 'Sonnet', inputPer1M: 3, outputPer1M: 15 },
  ]);
}

beforeEach(() => { _store = {}; clearGlobalStepModels(); });

describe('stepDefaults.saveGlobalStepDefaults', () => {
  test('assegna modelli a catalogo e prende il provider dalla voce', async () => {
    await seedCatalog();
    const out = await saveGlobalStepDefaults({
      classification: { model: 'haiku-x' },
      extraction: { model: 'sonnet-x' },
    });
    expect(out).toEqual({
      classification: { model: 'haiku-x', provider: 'claude' },
      extraction: { model: 'sonnet-x', provider: 'claude' },
    });
  });

  test('popola il registry runtime (getGlobalStepModel)', async () => {
    await seedCatalog();
    await saveGlobalStepDefaults({ classification: { model: 'haiku-x' } });
    expect(getGlobalStepModel('classification')).toEqual({ model: 'haiku-x', provider: 'claude' });
    expect(getGlobalStepModel('extraction')).toBeUndefined();
  });

  test('modello non a catalogo → throw', async () => {
    await seedCatalog();
    await expect(saveGlobalStepDefaults({ classification: { model: 'inesistente' } }))
      .rejects.toThrow(/non presente nel Catalogo/i);
  });

  test('fase non valida → throw', async () => {
    await seedCatalog();
    await expect(saveGlobalStepDefaults({ pippo: { model: 'haiku-x' } })).rejects.toThrow(/Fase non valida/i);
  });

  test('model vuoto → rimuove la fase', async () => {
    await seedCatalog();
    await saveGlobalStepDefaults({ classification: { model: 'haiku-x' } });
    const out = await saveGlobalStepDefaults({ classification: { model: '' } });
    expect(out.classification).toBeUndefined();
  });

  test('loadGlobalStepDefaults ricarica il registry dal persistito', async () => {
    await seedCatalog();
    await saveGlobalStepDefaults({ validation: { model: 'haiku-x' } });
    clearGlobalStepModels();
    expect(getGlobalStepModel('validation')).toBeUndefined();
    await loadGlobalStepDefaults();
    expect(getGlobalStepModel('validation')).toEqual({ model: 'haiku-x', provider: 'claude' });
  });

  test('getGlobalStepDefaults default {} se assente', async () => {
    expect(await getGlobalStepDefaults()).toEqual({});
  });
});
