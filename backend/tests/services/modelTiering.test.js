// Chiavi dummy PRIMA di qualunque costruzione provider: i provider istanziano il client
// SDK (Anthropic/OpenAI) che richiede una apiKey, ma NON fa chiamate di rete alla costruzione.
process.env.ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || 'sk-ant-test-dummy';
process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY || 'sk-test-dummy';

import {
  resolveStepProvider,
  providerForModel,
  availableLLMModels,
  isKnownModel,
  TIERABLE_STEPS,
} from '../../src/services/llm/modelTiering.js';
import { setGlobalStepModels, clearGlobalStepModels } from '../../src/utils/globalStepModels.js';

/**
 * Model tiering — precedenza di risoluzione del provider per fase.
 * Hermetico: nessun DB, nessuna rete. `meta` viene passato esplicitamente.
 */
describe('modelTiering.resolveStepProvider', () => {
  // Sentinella riconoscibile per i casi "deve tornare il fallback" (identity check).
  const fallback = { __fallback: true, model: 'fallback-model' };
  const HAIKU = 'claude-3-5-haiku-20241022';

  test('nessun override e nessuna scelta esplicita → ritorna il fallback (invariato)', () => {
    const out = resolveStepProvider({ step: 'classification', meta: null, fallbackProvider: fallback });
    expect(out).toBe(fallback);
  });

  test('modello esplicito per-run → vince sempre (anche con override nei metadata)', () => {
    const meta = { stepModels: { classification: { model: HAIKU } } };
    const out = resolveStepProvider({
      step: 'classification',
      explicitModel: 'claude-sonnet-4-6',
      meta,
      fallbackProvider: fallback,
    });
    expect(out).toBe(fallback); // il fallback è già costruito col modello esplicito
  });

  test('privacy: provider per-run = ollama → mai dirottato al cloud, ritorna il fallback', () => {
    const meta = { stepModels: { classification: { model: HAIKU } } };
    const out = resolveStepProvider({
      step: 'classification',
      explicitProvider: 'ollama',
      meta,
      fallbackProvider: fallback,
    });
    expect(out).toBe(fallback);
  });

  test('override per-step nei metadata → costruisce un provider col modello tiered', () => {
    const meta = { stepModels: { classification: { model: HAIKU } } };
    const out = resolveStepProvider({ step: 'classification', meta, fallbackProvider: fallback });
    expect(out).not.toBe(fallback);
    expect(out.model).toBe(HAIKU);
  });

  test('override applicato solo alla fase giusta (le altre restano sul fallback)', () => {
    const meta = { stepModels: { classification: { model: HAIKU } } };
    const extractionOut = resolveStepProvider({ step: 'extraction', meta, fallbackProvider: fallback });
    expect(extractionOut).toBe(fallback);
  });

  test('modello override vuoto/whitespace → ritorna il fallback', () => {
    const meta = { stepModels: { validation: { model: '   ' } } };
    const out = resolveStepProvider({ step: 'validation', meta, fallbackProvider: fallback });
    expect(out).toBe(fallback);
  });

  test('provider esplicito nell\'override → onorato', () => {
    const meta = { stepModels: { extraction: { model: 'gpt-4o-mini', provider: 'openai' } } };
    const out = resolveStepProvider({ step: 'extraction', meta, fallbackProvider: fallback });
    expect(out).not.toBe(fallback);
    expect(out.model).toBe('gpt-4o-mini');
  });
});

describe('resolveStepProvider — default GLOBALE per-fase (SuperAdmin)', () => {
  const fallback = { __fallback: true, model: 'fallback-model' };
  const HAIKU = 'claude-3-5-haiku-20241022';

  afterEach(() => clearGlobalStepModels());

  test('default globale applicato quando manca l\'override del tenant', () => {
    setGlobalStepModels({ classification: { model: HAIKU, provider: 'claude' } });
    const out = resolveStepProvider({ step: 'classification', meta: null, fallbackProvider: fallback });
    expect(out).not.toBe(fallback);
    expect(out.model).toBe(HAIKU);
  });

  test('override del tenant vince sul default globale', () => {
    setGlobalStepModels({ classification: { model: HAIKU, provider: 'claude' } });
    const meta = { stepModels: { classification: { model: 'gpt-4o-mini', provider: 'openai' } } };
    const out = resolveStepProvider({ step: 'classification', meta, fallbackProvider: fallback });
    expect(out.model).toBe('gpt-4o-mini');
  });

  test('default globale applicato solo alla fase giusta', () => {
    setGlobalStepModels({ classification: { model: HAIKU, provider: 'claude' } });
    const out = resolveStepProvider({ step: 'extraction', meta: null, fallbackProvider: fallback });
    expect(out).toBe(fallback);
  });

  test('privacy: per-run ollama ignora anche il default globale', () => {
    setGlobalStepModels({ classification: { model: HAIKU, provider: 'claude' } });
    const out = resolveStepProvider({ step: 'classification', explicitProvider: 'ollama', meta: null, fallbackProvider: fallback });
    expect(out).toBe(fallback);
  });
});

describe('modelTiering.providerForModel', () => {
  test('deriva il provider da un model id noto', () => {
    expect(providerForModel('claude-3-5-haiku-20241022')).toBe('claude');
    expect(providerForModel('gpt-4o-mini')).toBe('openai');
    expect(providerForModel('llama3:8b')).toBe('ollama');
  });

  test('model id sconosciuto → usa il provider di fallback fornito', () => {
    expect(providerForModel('deployment-custom-xyz', 'claude')).toBe('claude');
  });
});

describe('modelTiering.availableLLMModels / isKnownModel', () => {
  test('availableLLMModels esclude la sentinella "default" ed espone il pricing', () => {
    const models = availableLLMModels();
    expect(models.find((m) => m.model === 'default')).toBeUndefined();
    const haiku = models.find((m) => m.model === 'claude-3-5-haiku-20241022');
    expect(haiku).toMatchObject({ provider: 'claude' });
    expect(typeof haiku.inputPer1M).toBe('number');
    expect(typeof haiku.outputPer1M).toBe('number');
  });

  test('isKnownModel riconosce i modelli noti e rifiuta default/ignoti', () => {
    expect(isKnownModel('gpt-4o-mini')).toBe(true);
    expect(isKnownModel('default')).toBe(false);
    expect(isKnownModel('modello-inventato')).toBe(false);
    expect(isKnownModel('')).toBe(false);
  });
});

describe('modelTiering.TIERABLE_STEPS', () => {
  test('contiene le 4 fasi LLM della pipeline', () => {
    expect(TIERABLE_STEPS).toEqual(['classification', 'template', 'extraction', 'validation']);
  });
});
