process.env.ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || 'sk-ant-test-dummy';

import { jest, describe, test, expect } from '@jest/globals';
import { ClaudeProvider } from '../../src/services/llm/claudeProvider.js';

/** completeJSON: JSON compatto richiesto e risposta troncata (stop_reason=max_tokens) segnalata. */
describe('ClaudeProvider.completeJSON — compattezza e troncamento', () => {
  function makeProvider(reply) {
    const calls = [];
    const p = new ClaudeProvider({ model: 'claude-sonnet-test' });
    p.client = { messages: { create: jest.fn(async (args) => { calls.push(args); return reply; }) } };
    return { p, calls };
  }

  test('chiede JSON compatto nel system prompt', async () => {
    const { p, calls } = makeProvider({ content: [{ type: 'text', text: '"a":1}' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } });
    const res = await p.completeJSON('x', null, { systemPrompt: 'sys' });
    expect(res.data).toEqual({ a: 1 });
    expect(res.truncated).toBe(false);
    const system = JSON.stringify(calls[0].system);
    expect(system).toMatch(/COMPACT JSON/);
  });

  test('stop_reason max_tokens → truncated=true (JSON incompleto marcato come errore di parse)', async () => {
    const { p } = makeProvider({ content: [{ type: 'text', text: '"errors":["campo A mancante","campo B' }], stop_reason: 'max_tokens', usage: { input_tokens: 1, output_tokens: 2048 } });
    const res = await p.completeJSON('x', null, { maxTokens: 2048 });
    expect(res.truncated).toBe(true);
    expect(res.data._parseError).toBe(true);
  });
});
