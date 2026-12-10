import http from 'http';
import { LLMProvider } from './LLMProvider.js';

/**
 * Ollama Provider - Local LLM for private/confidential documents
 * No data leaves the organization's infrastructure
 */
export class OllamaProvider extends LLMProvider {
  constructor(config = {}) {
    super(config);
    this.model = config.model || process.env.OLLAMA_DEFAULT_MODEL || 'llama3:8b';
    this.baseUrl = (config.baseUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/$/, '');
  }

  /** Convert Anthropic-format tools → OpenAI/Ollama function tools */
  _toOllamaTools(tools) {
    return tools.map(t => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.input_schema || { type: 'object', properties: {} },
      },
    }));
  }

  async complete(promptOrMessages, options = {}) {
    const { systemPrompt = '', temperature = 0.3, maxTokens = 4096, tools } = options;

    let messages;
    if (Array.isArray(promptOrMessages)) {
      messages = systemPrompt
        ? [{ role: 'system', content: systemPrompt }, ...promptOrMessages]
        : [...promptOrMessages];
    } else {
      messages = [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        { role: 'user', content: promptOrMessages },
      ];
    }

    const body = {
      model: this.model,
      messages,
      stream: false,
      options: { temperature, num_predict: maxTokens, num_ctx: 16384 },
    };

    if (tools && tools.length > 0) {
      body.tools = this._toOllamaTools(tools);
    }

    let response;
    try {
      response = await new Promise((resolve, reject) => {
        // Strip out any trailing slashes from baseUrl for http.request parsing
        const parsedUrl = new URL(this.baseUrl.replace(/\/$/, '') + '/api/chat');
        const req = http.request(parsedUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          timeout: 900000 // 15 minutes socket timeout
        }, (res) => {
          let bodyStr = '';
          res.on('data', chunk => bodyStr += chunk.toString());
          res.on('end', () => {
            resolve({
              ok: res.statusCode >= 200 && res.statusCode < 300,
              status: res.statusCode,
              statusText: res.statusMessage,
              text: async () => bodyStr,
              json: async () => JSON.parse(bodyStr)
            });
          });
        });
        
        req.on('error', reject);
        req.on('timeout', () => {
          req.destroy(new Error('AbortError'));
        });
        
        req.write(JSON.stringify(body));
        req.end();
      });
    } catch (err) {
      if (err.message === 'AbortError') {
        throw new Error(`Ollama timeout: model ${this.model} took too long to respond (>15min)`);
      }
      throw new Error(`Ollama connection failed (${this.baseUrl}): ${err.message}`);
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`Ollama error: ${response.status} ${response.statusText} - ${body}`);
    }

    const data = await response.json();
    const msg = data.message || {};
    const hasToolCalls = msg.tool_calls?.length > 0;

    const normalizedToolCalls = hasToolCalls
      ? msg.tool_calls.map(tc => ({
          id: tc.id || `ollama-${tc.function?.name}-${Date.now()}`,
          name: tc.function?.name,
          input: tc.function?.arguments || {},
        }))
      : undefined;

    const assistantMessage = hasToolCalls
      ? { role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls }
      : { role: 'assistant', content: msg.content || '' };

    return {
      content: msg.content || '',
      toolCalls: normalizedToolCalls,
      stopReason: hasToolCalls ? 'tool_use' : 'end_turn',
      assistantMessage,
      usage: {
        inputTokens: data.prompt_eval_count || 0,
        outputTokens: data.eval_count || 0,
      },
      model: this.model,
      provider: 'ollama',
    };
  }

  formatToolResults(toolResults) {
    // Ollama uses the same format as OpenAI
    return toolResults.map(r => ({
      role: 'tool',
      tool_call_id: r.tool_use_id,
      content: r.content,
    }));
  }

  async completeJSON(prompt, schema = null, options = {}) {
    const { systemPrompt = '', temperature = 0.1, maxTokens = 4096 } = options;

    const jsonInstruction = schema
      ? `\n\nYou MUST respond ONLY with valid JSON matching this schema:\n${JSON.stringify(schema, null, 2)}\nNo explanation, no markdown, just the JSON.`
      : '\n\nYou MUST respond ONLY with valid JSON. No explanation, no markdown, just the JSON object.';

    const result = await this.complete(prompt, {
      ...options,
      systemPrompt: (systemPrompt || 'You are a precise data extraction assistant.') + jsonInstruction,
      temperature,
    });

    let data;
    try {
      const jsonMatch = result.content.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, result.content];
      data = JSON.parse(jsonMatch[1].trim());
    } catch (e) {
      try {
        // Try to find JSON object in the response
        const jsonStart = result.content.indexOf('{');
        const jsonEnd = result.content.lastIndexOf('}');
        if (jsonStart !== -1 && jsonEnd !== -1) {
          data = JSON.parse(result.content.substring(jsonStart, jsonEnd + 1));
        } else {
          data = { raw: result.content, parseError: true };
        }
      } catch (e2) {
        data = { raw: result.content, parseError: true };
      }
    }

    return {
      data,
      usage: result.usage,
      model: this.model,
      provider: 'ollama',
    };
  }

  async *stream(prompt, options = {}) {
    const { systemPrompt = '', temperature = 0.3, maxTokens = 4096 } = options;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 900000);

    let response;
    try {
      response = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          messages: [
            ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
            { role: 'user', content: prompt },
          ],
          stream: true,
          options: { temperature, num_predict: maxTokens, num_ctx: 16384 },
        }),
      });
    } catch (err) {
      clearTimeout(timeout);
      throw new Error(`Ollama stream connection failed: ${err.message}`);
    }
    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`Ollama stream error: ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const lines = decoder.decode(value, { stream: true }).split('\n').filter(Boolean);
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line);
          if (parsed.message?.content) {
            yield { chunk: parsed.message.content, done: parsed.done || false };
          }
          if (parsed.done) {
            yield { chunk: '', done: true };
          }
        } catch (e) {
          // skip unparseable lines
        }
      }
    }
  }

  getProviderInfo() {
    return {
      name: 'Ollama (Local)',
      model: this.model,
      isLocal: true,
      privateMode: true,
      pricing: { inputPer1M: 0, outputPer1M: 0 },
    };
  }

  async testConnection() {
    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, { signal: controller.signal });
      clearTimeout(timer);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const models = (data.models || []).map((m) => m.name);
      const hasModel = models.some((m) => m.startsWith(this.model.split(':')[0]));

      return {
        ok: true,
        message: `Connected. Available models: ${models.join(', ')}`,
        model: this.model,
        modelAvailable: hasModel,
        availableModels: models,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      clearTimeout(timer);
      const msg = err.name === 'AbortError'
        ? `Timeout: Ollama at ${this.baseUrl} non ha risposto entro 5s`
        : `Cannot connect to Ollama at ${this.baseUrl}: ${err.message}`;
      return {
        ok: false,
        message: msg,
        model: this.model,
      };
    }
  }
}
