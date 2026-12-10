import Anthropic from '@anthropic-ai/sdk';
import { LLMProvider } from './LLMProvider.js';
import { LLM_PRICING } from '../../utils/constants.js';
import { modelOmitsTemperature } from '../../utils/modelCapabilities.js';
import { getPricing as getCatalogPricing } from '../../utils/pricingRegistry.js';
import { getLogger } from '../../config/logger.js';

const log = getLogger('claudeProvider');

/**
 * Claude Provider - via Anthropic API or Azure AI Foundry
 * Default LLM provider for DocuMind AI
 */
export class ClaudeProvider extends LLMProvider {
  constructor(config = {}) {
    super(config);
    this.model = config.model || process.env.DEFAULT_LLM_MODEL || 'claude-sonnet-4-6';

    // Support both direct Anthropic API and Azure AI Foundry
    const useAzure = process.env.AZURE_AI_FOUNDRY_ENDPOINT && process.env.AZURE_AI_FOUNDRY_KEY;

    if (useAzure) {
      this.client = new Anthropic({
        apiKey: process.env.AZURE_AI_FOUNDRY_KEY,
        baseURL: `${process.env.AZURE_AI_FOUNDRY_ENDPOINT}/anthropic`,
      });
      this.via = 'Azure AI Foundry';
    } else {
      this.client = new Anthropic({
        apiKey: process.env.ANTHROPIC_API_KEY,
      });
      this.via = 'Anthropic Direct';
    }
  }

  /**
   * Deployment/modelli che NON accettano il parametro `temperature` (es. Claude Opus 4.8
   * via Azure Foundry → 400 "temperature is deprecated for this model."). Cache per-processo:
   * al primo errore dedicato il modello viene marcato e le chiamate successive lo omettono.
   */
  static _noTemperature = new Set();

  _temperatureUnsupported(err) {
    const msg = String(err?.message || err?.error?.error?.message || '').toLowerCase();
    return msg.includes('temperature');
  }

  /**
   * Prompt caching (cost-opt, OPT-IN via env PROMPT_CACHING_ENABLED): marca il system prompt
   * come cacheable. I system prompt dei servizi sono grandi e identici su ogni doc del batch →
   * dopo la 1ª chiamata i token cached costano ~1/10. Opt-in perché su Azure Foundry il supporto
   * va validato; se il modello/endpoint lo ignora, è un no-op (nessun errore). Sotto la soglia
   * minima di token Anthropic ignora comunque il cache_control.
   */
  _systemParam(systemText) {
    if (!systemText) return undefined;
    if (process.env.PROMPT_CACHING_ENABLED === 'true') {
      return [{ type: 'text', text: systemText, cache_control: { type: 'ephemeral' } }];
    }
    return systemText;
  }

  /**
   * messages.create con self-healing del parametro `temperature`: se il modello lo rifiuta
   * (400 dedicato) lo memorizza e ritenta una volta senza il parametro. Tutti i percorsi
   * (complete/completeJSON, con e senza prefill) passano da qui.
   */
  async _send(args) {
    const payload = { ...args };
    // Omissione PROATTIVA: flag esplicito di catalogo (modelOmitsTemperature) o modello già
    // rilevato in precedenza (self-healing). Altrimenti si prova e si ritenta in catch.
    if (ClaudeProvider._noTemperature.has(this.model) || modelOmitsTemperature(this.model)) {
      delete payload.temperature;
    }
    try {
      return await this.client.messages.create(payload);
    } catch (err) {
      if (payload.temperature !== undefined && this._temperatureUnsupported(err)) {
        ClaudeProvider._noTemperature.add(this.model);
        delete payload.temperature;
        return await this.client.messages.create(payload);
      }
      throw err;
    }
  }

  async complete(promptOrMessages, options = {}) {
    const { systemPrompt = '', temperature = 0.3, maxTokens = 4096, tools } = options;

    let messages = typeof promptOrMessages === 'string'
      ? [{ role: 'user', content: promptOrMessages }]
      : promptOrMessages;

    const reqArgs = {
      model: this.model,
      max_tokens: maxTokens,
      temperature,
      system: this._systemParam(systemPrompt),
      messages,
    };

    if (tools && tools.length > 0) {
      reqArgs.tools = tools;
    }

    const response = await this._send(reqArgs);

    const toolCalls = response.content.filter(c => c.type === 'tool_use');
    const textContent = response.content.find(c => c.type === 'text')?.text || '';

    return {
      content: textContent,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      stopReason: response.stop_reason,
      // assistantMessage: ready-to-push message for multi-turn tool use
      assistantMessage: { role: 'assistant', content: response.content },
      usage: {
        inputTokens: response.usage?.input_tokens || 0,
        outputTokens: response.usage?.output_tokens || 0,
      },
      model: this.model,
      provider: 'claude',
      originalResponse: response,
    };
  }

  async completeJSON(prompt, schema = null, options = {}) {
    const { systemPrompt = '', temperature = 0.1, maxTokens = 4096 } = options;

    const jsonInstruction = schema
      ? `\n\nIMPORTANT: You MUST respond with ONLY a valid JSON object matching this schema — no markdown fences, no explanation, no text before or after the JSON. Write COMPACT JSON (no indentation, no line breaks):\n${JSON.stringify(schema, null, 2)}`
      : `\n\nIMPORTANT: You MUST respond with ONLY a valid JSON object.
Rules:
- Do NOT wrap the JSON in markdown code fences (\`\`\`).
- Do NOT include any text, explanation, or commentary before or after the JSON.
- Each distinct piece of information MUST be its own named field (never put everything into a single generic field).
- Use nested objects and arrays to structure the data logically.
- The very first character of your response must be "{".
- Write COMPACT JSON: no indentation, no line breaks, no spaces outside string values (faster to generate).`;

    // Build messages — try prefill with "{" for pure JSON output,
    // but fall back to simple user message if the endpoint doesn't support it (Azure AI Foundry)
    const fullSystem = (systemPrompt || 'You are a precise data extraction assistant.') + jsonInstruction;
    let rawText;
    let stopReason;

    try {
      const response = await this._send({
        model: this.model,
        max_tokens: maxTokens,
        temperature,
        system: this._systemParam(fullSystem),
        messages: [
          { role: 'user', content: prompt },
          { role: 'assistant', content: '{' },
        ],
      });
      // Reconstruct full JSON: prepend the "{" we prefilled
      rawText = '{' + (response.content[0]?.text || '}');
      this._lastUsage = response.usage;
      stopReason = response.stop_reason;
    } catch (prefillErr) {
      // Azure AI Foundry doesn't support assistant prefill — retry without it
      if (prefillErr.message?.includes('prefill') || prefillErr.status === 400) {
        const response = await this._send({
          model: this.model,
          max_tokens: maxTokens,
          temperature,
          system: fullSystem,
          messages: [
            { role: 'user', content: prompt + '\n\nRispondi ESCLUSIVAMENTE con il JSON. La tua risposta deve iniziare con { e terminare con }.' },
          ],
        });
        rawText = response.content[0]?.text || '{}';
        this._lastUsage = response.usage;
        stopReason = response.stop_reason;
      } else {
        throw prefillErr;
      }
    }

    const data = this._parseJSONRobust(rawText);
    // Risposta interrotta dal limite max_tokens: il JSON è incompleto (spesso illeggibile).
    // Lo segnaliamo invece di lasciarlo passare in silenzio.
    const truncated = stopReason === 'max_tokens';
    if (truncated) {
      log.warn({ model: this.model, maxTokens, outputTokens: this._lastUsage?.output_tokens, parseError: !!data?._parseError },
        'Risposta JSON troncata dal limite max_tokens');
    }

    return {
      data,
      truncated,
      usage: {
        inputTokens: this._lastUsage?.input_tokens || 0,
        outputTokens: this._lastUsage?.output_tokens || 0,
      },
      model: this.model,
      provider: 'claude',
    };
  }

  /**
   * Robust JSON parser: handles markdown fences, trailing text, and nested extraction.
   */
  _parseJSONRobust(text) {
    // 1. Try direct parse (ideal case — prefill should produce clean JSON)
    try {
      return JSON.parse(text.trim());
    } catch (_) { /* continue */ }

    // 2. Strip markdown code fences if present
    const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenceMatch) {
      try {
        return JSON.parse(fenceMatch[1].trim());
      } catch (_) { /* continue */ }
    }

    // 3. Find first { and last } to extract the JSON object
    const firstBrace = text.indexOf('{');
    const lastBrace = text.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(text.substring(firstBrace, lastBrace + 1));
      } catch (_) { /* continue */ }
    }

    // 4. Last resort
    return { _raw: text, _parseError: true };
  }

  async *stream(prompt, options = {}) {
    const { systemPrompt = '', temperature = 0.3, maxTokens = 4096 } = options;

    const stream = this.client.messages.stream({
      model: this.model,
      max_tokens: maxTokens,
      temperature,
      system: systemPrompt || undefined,
      messages: [{ role: 'user', content: prompt }],
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta?.text) {
        yield { chunk: event.delta.text, done: false };
      }
    }

    yield { chunk: '', done: true };
  }

  getProviderInfo() {
    // Listino statico → catalogo runtime (prezzi del SuperAdmin) → ripiego
    const pricing = LLM_PRICING[this.model] || getCatalogPricing(this.model) || { input: 3.0, output: 15.0 };
    return {
      name: 'Anthropic Claude',
      model: this.model,
      via: this.via,
      isLocal: false,
      pricing: {
        inputPer1M: pricing.input,
        outputPer1M: pricing.output,
      },
    };
  }

  formatToolResults(toolResults) {
    // Anthropic format: single user message with array of tool_result blocks
    return [{
      role: 'user',
      content: toolResults.map(r => ({
        type: 'tool_result',
        tool_use_id: r.tool_use_id,
        content: r.content,
      })),
    }];
  }

  async testConnection() {
    const start = Date.now();
    try {
      const response = await this.complete('Respond with just: OK', {
        maxTokens: 10,
        temperature: 0,
      });
      return {
        ok: true,
        message: `Connected via ${this.via}`,
        model: this.model,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      return {
        ok: false,
        message: err.message,
        model: this.model,
        latencyMs: Date.now() - start,
      };
    }
  }
}
