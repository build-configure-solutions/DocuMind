process.env.ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || 'sk-ant-test-dummy';

import { describe, test, expect, afterEach } from '@jest/globals';
import { ClaudeProvider } from '../../src/services/llm/claudeProvider.js';
import { setCatalogPricing, clearCatalogPricing } from '../../src/utils/pricingRegistry.js';

/**
 * getProviderInfo() espone il prezzo del modello per la card "Provider LLM":
 * listino statico → prezzo del Catalogo Modelli (runtime) → ripiego hardcoded.
 */
describe('ClaudeProvider.getProviderInfo — prezzo dal catalogo', () => {
  afterEach(() => clearCatalogPricing());

  test('modello a listino statico → prezzo statico', () => {
    const p = new ClaudeProvider({ model: 'claude-3-5-haiku-20241022' });
    expect(p.getProviderInfo().pricing).toEqual({ inputPer1M: 0.25, outputPer1M: 1.25 });
  });

  test('modello fuori listino ma a catalogo → prezzo del catalogo', () => {
    setCatalogPricing([{ model: 'opus-4-8-foundry', inputPer1M: 5, outputPer1M: 25, provider: 'claude' }]);
    const p = new ClaudeProvider({ model: 'opus-4-8-foundry' });
    expect(p.getProviderInfo().pricing).toEqual({ inputPer1M: 5, outputPer1M: 25 });
  });

  test('modello né a listino né a catalogo → ripiego hardcoded ($3/$15)', () => {
    const p = new ClaudeProvider({ model: 'modello-sconosciuto' });
    expect(p.getProviderInfo().pricing).toEqual({ inputPer1M: 3.0, outputPer1M: 15.0 });
  });
});
