process.env.ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || 'sk-ant-test-dummy';

import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import { ClaudeProvider } from '../../src/services/llm/claudeProvider.js';
import { setModelCapabilities, clearModelCapabilities } from '../../src/utils/modelCapabilities.js';

/**
 * Gestione del parametro `temperature` per i modelli che lo rifiutano
 * (es. Claude Opus 4.8 via Foundry → 400 "temperature is deprecated for this model."):
 *  - flag esplicito di catalogo (modelOmitsTemperature) → omissione PROATTIVA
 *  - self-healing → rete di sicurezza per i modelli non flaggati
 * Hermetico: il client Anthropic è mockato, nessuna rete.
 */
describe('ClaudeProvider — temperature non supportata', () => {
  beforeEach(() => { ClaudeProvider._noTemperature.clear(); clearModelCapabilities(); });

  /** Client che lancia il 400 dedicato se la richiesta contiene `temperature`. */
  function makeProvider(calls) {
    const p = new ClaudeProvider({ model: 'opus-4-8-foundry' });
    p.client = {
      messages: {
        create: jest.fn(async (args) => {
          calls.push({ ...args }); // snapshot: _send riusa/muta lo stesso oggetto nel retry
          if (args.temperature !== undefined) {
            const err = new Error('temperature is deprecated for this model.');
            err.status = 400;
            throw err;
          }
          return { content: [{ type: 'text', text: '"ok":true}' }], usage: { input_tokens: 5, output_tokens: 2 } };
        }),
      },
    };
    return p;
  }

  test('completeJSON ritenta senza temperature e va a buon fine', async () => {
    const calls = [];
    const p = makeProvider(calls);
    const res = await p.completeJSON('ciao', null, { temperature: 0.1, systemPrompt: 'sys' });

    expect(res.data).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
    expect(calls[0].temperature).toBe(0.1);       // 1° tentativo con temperature → 400
    expect(calls[1].temperature).toBeUndefined(); // retry senza temperature → ok
    expect(ClaudeProvider._noTemperature.has('opus-4-8-foundry')).toBe(true);
  });

  test('flag esplicito di catalogo → omissione PROATTIVA (1 sola chiamata, nessun 400)', async () => {
    setModelCapabilities([{ model: 'opus-4-8-foundry', noTemperature: true }]);
    const calls = [];
    const p = makeProvider(calls);
    const res = await p.completeJSON('ciao', null, { temperature: 0.1, systemPrompt: 'sys' });

    expect(res.data).toEqual({ ok: true });
    expect(calls).toHaveLength(1);                 // nessun tentativo fallito
    expect(calls[0].temperature).toBeUndefined();  // temperature mai inviata
  });

  test('una volta marcato, le chiamate successive omettono subito temperature', async () => {
    const calls = [];
    const p = makeProvider(calls);
    await p.completeJSON('uno', null, { temperature: 0.1 });   // marca il modello (2 chiamate)
    calls.length = 0;
    await p.completeJSON('due', null, { temperature: 0.1 });   // ora 1 sola chiamata, già senza temp

    expect(calls).toHaveLength(1);
    expect(calls[0].temperature).toBeUndefined();
  });

  test('un 400 NON legato a temperature viene propagato (non mascherato)', async () => {
    const p = new ClaudeProvider({ model: 'claude-x' });
    p.client = {
      messages: {
        create: jest.fn(async () => {
          const err = new Error('invalid model id');
          err.status = 400;
          throw err;
        }),
      },
    };
    // completeJSON ha un fallback prefill su 400 → finirà comunque per propagare l'errore
    await expect(p.completeJSON('x', null, { temperature: 0.1 })).rejects.toThrow(/invalid model id/);
  });
});

describe('ClaudeProvider — prompt caching (cost-opt, opt-in)', () => {
  afterEach(() => { delete process.env.PROMPT_CACHING_ENABLED; });

  test('_systemParam: stringa quando disabilitato', () => {
    delete process.env.PROMPT_CACHING_ENABLED;
    const p = new ClaudeProvider({ model: 'claude-x' });
    expect(p._systemParam('SYS')).toBe('SYS');
  });

  test('_systemParam: blocco con cache_control quando abilitato', () => {
    process.env.PROMPT_CACHING_ENABLED = 'true';
    const p = new ClaudeProvider({ model: 'claude-x' });
    expect(p._systemParam('SYS')).toEqual([{ type: 'text', text: 'SYS', cache_control: { type: 'ephemeral' } }]);
  });

  test('completeJSON invia il system come blocco cacheable quando abilitato', async () => {
    process.env.PROMPT_CACHING_ENABLED = 'true';
    const calls = [];
    const p = new ClaudeProvider({ model: 'claude-x' });
    p.client = {
      messages: {
        create: jest.fn(async (args) => {
          calls.push(args);
          return { content: [{ type: 'text', text: '"ok":true}' }], usage: {} };
        }),
      },
    };
    await p.completeJSON('prompt', null, { systemPrompt: 'SYS', temperature: 0.1 });
    expect(Array.isArray(calls[0].system)).toBe(true);
    expect(calls[0].system[0].cache_control).toEqual({ type: 'ephemeral' });
  });
});
