import OpenAI, { AzureOpenAI } from 'openai';
import { LLMProvider } from './LLMProvider.js';
import { LLM_PRICING } from '../../utils/constants.js';
import { modelOmitsTemperature } from '../../utils/modelCapabilities.js';
import { getPricing as getCatalogPricing } from '../../utils/pricingRegistry.js';

/**
 * OpenAI Provider — supporta Azure AI Foundry, Azure OpenAI Service o OpenAI direct.
 *
 * Priorità di lookup (analoga a embeddingService per coerenza):
 *   1. Azure AI Foundry  (AZURE_AI_FOUNDRY_ENDPOINT + AZURE_AI_FOUNDRY_KEY)
 *      → endpoint OpenAI-compatible; model = nome del deployment GPT sul Foundry
 *      → override deployment via AZURE_AI_FOUNDRY_OPENAI_DEPLOYMENT
 *   2. Azure OpenAI Service (AZURE_OPENAI_ENDPOINT + AZURE_OPENAI_KEY/API_KEY)
 *   3. OpenAI Direct (OPENAI_API_KEY)
 */
export class OpenAIProvider extends LLMProvider {
  constructor(config = {}) {
    super(config);

    const foundryEndpoint = process.env.AZURE_AI_FOUNDRY_ENDPOINT;
    const foundryKey      = process.env.AZURE_AI_FOUNDRY_KEY;
    const azureEndpoint   = process.env.AZURE_OPENAI_ENDPOINT;
    const azureApiKey     = process.env.AZURE_OPENAI_KEY || process.env.AZURE_OPENAI_API_KEY;
    const apiVersion      = process.env.AZURE_OPENAI_API_VERSION || '2025-04-01-preview';

    if (foundryEndpoint && foundryKey) {
      // Foundry: model = nome del deployment GPT. Override via
      // AZURE_AI_FOUNDRY_OPENAI_DEPLOYMENT (utile se il deployment ha un nome
      // custom diverso dal nome modello standard).
      this.model = config.model
                || process.env.AZURE_AI_FOUNDRY_OPENAI_DEPLOYMENT
                || process.env.OPENAI_MODEL
                || 'gpt-4o-mini';
      this.client = new AzureOpenAI({
        endpoint:   foundryEndpoint,
        apiKey:     foundryKey,
        apiVersion,
      });
      this.via = 'Azure AI Foundry';
    } else if (azureEndpoint && azureApiKey) {
      this.model = config.model || process.env.OPENAI_MODEL || 'gpt-4o-mini';
      this.client = new AzureOpenAI({
        endpoint:   azureEndpoint,
        apiKey:     azureApiKey,
        apiVersion,
      });
      this.via = 'Azure OpenAI';
    } else {
      this.model = config.model || process.env.OPENAI_MODEL || 'gpt-4o-mini';
      this.client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      this.via = 'OpenAI Direct';
    }
  }

  /**
   * Build token limit parameter based on model compatibility
   * Newer models (gpt-4.1+, gpt-5+) use max_completion_tokens
   * Older models (gpt-4o, gpt-4o-mini) use max_tokens
   */
  _tokenParam(maxTokens) {
    const useNew = /gpt-(4\.1|5)/.test(this.model);
    return useNew
      ? { max_completion_tokens: maxTokens }
      : { max_tokens: maxTokens };
  }

  /** Convert Anthropic-format tools → OpenAI function tools */
  _toOpenAITools(tools) {
    return tools.map(t => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.input_schema || { type: 'object', properties: {} },
      },
    }));
  }

  /**
   * Modelli che NON accettano `temperature` (es. reasoning o1/o3/gpt-5: "Only the default (1)
   * value is supported"). Cache per-processo: al primo 400 dedicato il modello viene marcato
   * e le chiamate successive omettono il parametro (self-healing).
   */
  static _noTemperature = new Set();

  _temperatureUnsupported(err) {
    const msg = String(err?.message || err?.error?.message || '').toLowerCase();
    return msg.includes('temperature');
  }

  /** chat.completions.create con self-healing + flag esplicito del parametro `temperature`. */
  async _send(args) {
    const payload = { ...args };
    if (OpenAIProvider._noTemperature.has(this.model) || modelOmitsTemperature(this.model)) {
      delete payload.temperature;
    }
    try {
      return await this.client.chat.completions.create(payload);
    } catch (err) {
      if (payload.temperature !== undefined && this._temperatureUnsupported(err)) {
        OpenAIProvider._noTemperature.add(this.model);
        delete payload.temperature;
        return await this.client.chat.completions.create(payload);
      }
      throw err;
    }
  }

  async complete(promptOrMessages, options = {}) {
    const { systemPrompt = '', temperature = 0.3, maxTokens = 4096, tools } = options;

    let messages;
    if (Array.isArray(promptOrMessages)) {
      messages = systemPrompt
        ? [{ role: 'system', content: systemPrompt }, ...promptOrMessages]
        : [...promptOrMessages];
    } else {
      messages = [];
      if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
      messages.push({ role: 'user', content: promptOrMessages });
    }

    const reqArgs = {
      model: this.model,
      messages,
      temperature,
      ...this._tokenParam(maxTokens),
    };

    if (tools && tools.length > 0) {
      reqArgs.tools = this._toOpenAITools(tools);
      reqArgs.tool_choice = 'auto';
    }

    const response = await this._send(reqArgs);
    const choice = response.choices[0];
    const msg = choice.message;

    const hasToolCalls = choice.finish_reason === 'tool_calls' && msg.tool_calls?.length > 0;

    const normalizedToolCalls = hasToolCalls
      ? msg.tool_calls.map(tc => ({
          id: tc.id,
          name: tc.function.name,
          input: (() => { try { return JSON.parse(tc.function.arguments); } catch { return {}; } })(),
        }))
      : undefined;

    // assistantMessage in OpenAI format for multi-turn tool use
    const assistantMessage = hasToolCalls
      ? { role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls }
      : { role: 'assistant', content: msg.content || '' };

    return {
      content: msg.content || '',
      toolCalls: normalizedToolCalls,
      stopReason: hasToolCalls ? 'tool_use' : 'end_turn',
      assistantMessage,
      usage: {
        inputTokens: response.usage?.prompt_tokens || 0,
        outputTokens: response.usage?.completion_tokens || 0,
      },
      model: this.model,
      provider: 'openai',
    };
  }

  formatToolResults(toolResults) {
    // OpenAI format: one message per tool result with role 'tool'
    return toolResults.map(r => ({
      role: 'tool',
      tool_call_id: r.tool_use_id,
      content: r.content,
    }));
  }

  async completeJSON(prompt, schema = null, options = {}) {
    const { systemPrompt = '', temperature = 0.1, maxTokens = 4096 } = options;

    const messages = [];
    messages.push({
      role: 'system',
      content: (systemPrompt || 'You are a precise data extraction assistant.') +
        '\nAlways respond with valid JSON only. No markdown, no explanation.',
    });
    messages.push({ role: 'user', content: prompt });

    const requestOptions = {
      model: this.model,
      messages,
      temperature,
      ...this._tokenParam(maxTokens),
      response_format: { type: 'json_object' },
    };

    const response = await this._send(requestOptions);
    const text = response.choices[0]?.message?.content || '{}';

    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      data = { raw: text, parseError: true };
    }

    return {
      data,
      usage: {
        inputTokens: response.usage?.prompt_tokens || 0,
        outputTokens: response.usage?.completion_tokens || 0,
      },
      model: this.model,
      provider: 'openai',
    };
  }

  async *stream(prompt, options = {}) {
    const { systemPrompt = '', temperature = 0.3, maxTokens = 4096 } = options;

    const messages = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: prompt });

    const stream = await this.client.chat.completions.create({
      model: this.model,
      messages,
      temperature,
      ...this._tokenParam(maxTokens),
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        yield { chunk: content, done: false };
      }
    }
    yield { chunk: '', done: true };
  }

  getProviderInfo() {
    // Listino statico → catalogo runtime (prezzi del SuperAdmin) → ripiego
    const pricing = LLM_PRICING[this.model] || getCatalogPricing(this.model) || { input: 0.15, output: 0.60 };
    return {
      name: 'OpenAI',
      model: this.model,
      via: this.via,
      isLocal: false,
      pricing: { inputPer1M: pricing.input, outputPer1M: pricing.output },
    };
  }

  async testConnection() {
    const start = Date.now();
    try {
      await this.complete('Respond with just: OK', { maxTokens: 10, temperature: 0 });
      return { ok: true, message: `Connected via ${this.via}`, model: this.model, latencyMs: Date.now() - start };
    } catch (err) {
      return { ok: false, message: err.message, model: this.model, latencyMs: Date.now() - start };
    }
  }
}
