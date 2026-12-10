/**
 * LLMProvider - Abstract base class for all LLM providers
 */
export class LLMProvider {
  constructor(config = {}) {
    this.config = config;
  }

  /**
   * Generate a text completion
   * @param {string} prompt - System + user prompt
   * @param {Object} options - { temperature, maxTokens, systemPrompt }
   * @returns {{ content: string, usage: { inputTokens, outputTokens }, model: string }}
   */
  async complete(prompt, options = {}) {
    throw new Error('complete() not implemented');
  }

  /**
   * Generate a JSON-structured response
   * @param {string} prompt - The prompt
   * @param {Object} schema - Expected JSON schema
   * @param {Object} options - Additional options
   * @returns {{ data: Object, usage: { inputTokens, outputTokens }, model: string }}
   */
  async completeJSON(prompt, schema = null, options = {}) {
    throw new Error('completeJSON() not implemented');
  }

  /**
   * Stream a response (async generator)
   * @param {string} prompt - The prompt
   * @param {Object} options - Additional options
   * @yields {{ chunk: string, done: boolean }}
   */
  // eslint-disable-next-line require-yield
  async *stream(prompt, options = {}) {
    throw new Error('stream() not implemented');
  }

  /**
   * Get provider info
   * @returns {{ name, model, isLocal, pricing }}
   */
  getProviderInfo() {
    throw new Error('getProviderInfo() not implemented');
  }

  /**
   * Test connection to the provider
   * @returns {{ ok: boolean, message: string, latencyMs: number }}
   */
  async testConnection() {
    throw new Error('testConnection() not implemented');
  }

  /**
   * Format tool results into the provider-specific message(s) for multi-turn tool use.
   * @param {Array<{ tool_use_id: string, content: string }>} toolResults
   * @returns {Array<object>} messages to push to the conversation
   */
  formatToolResults(toolResults) {
    throw new Error('formatToolResults() not implemented');
  }
}
