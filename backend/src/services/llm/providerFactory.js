import { ClaudeProvider } from './claudeProvider.js';
import { OpenAIProvider } from './openaiProvider.js';
import { OllamaProvider } from './ollamaProvider.js';
import { MockLLMProvider } from './mockProvider.js';

const providers = new Map();

/**
 * Create or retrieve an LLM provider instance
 * @param {string} providerName - 'claude' | 'openai' | 'ollama'
 * @param {Object} options - { model, ... }
 * @returns {LLMProvider}
 */
export function createLLMProvider(providerName, options = {}) {
  const normalizedName = String(providerName).toLowerCase();
  
  // Ollama is NOT cached: its baseUrl may change via env/settings and caching causes stale duplicates
  if (normalizedName === 'ollama') {
    return new OllamaProvider(options);
  }

  const key = `${normalizedName}-${options.model || 'default'}`;
  if (providers.has(key)) {
    return providers.get(key);
  }

  let provider;
  switch (normalizedName) {
    case 'claude':
      provider = new ClaudeProvider(options);
      break;
    case 'openai':
    case 'azure_openai':
    case 'azureopenai':
      provider = new OpenAIProvider(options);
      break;
    case 'mock':
      // Provider deterministico per golden-master test e load test (mai di default)
      provider = new MockLLMProvider(options);
      break;
    default:
      provider = new ClaudeProvider(options);
      break;
  }

  providers.set(key, provider);
  return provider;
}

/**
 * BL-001: svuota la cache delle istanze provider. Da chiamare dopo un cambio di config
 * (es. nuova API key dal pannello SuperAdmin) così la prossima createLLMProvider ricostruisce
 * con i nuovi valori di process.env. Ollama non è in cache (già sempre fresco).
 */
export function clearProviderCache() {
  providers.clear();
}

/**
 * Get the default LLM provider based on environment config
 */
export function getDefaultProvider() {
  const providerName = process.env.DEFAULT_LLM_PROVIDER || 'claude';
  const model = process.env.DEFAULT_LLM_MODEL || undefined;
  return createLLMProvider(providerName, { model });
}

/**
 * Determina se un provider ha credenziali configurate nell'env.
 * Restituisce { configured, providerVia } per dare contesto all'UI.
 */
function isClaudeConfigured() {
  const foundry  = !!(process.env.AZURE_AI_FOUNDRY_ENDPOINT && process.env.AZURE_AI_FOUNDRY_KEY);
  const direct   = !!(process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_API_KEY.startsWith('sk-ant-your-') && !process.env.ANTHROPIC_API_KEY.startsWith('sk-your-'));
  return {
    configured: foundry || direct,
    via: foundry ? 'Azure AI Foundry' : (direct ? 'Anthropic Direct' : null),
  };
}

function isOpenAIConfigured() {
  // Stesso pattern dell'openaiProvider: Foundry → Azure OpenAI → OpenAI direct.
  // Foundry conta come configurato anche per OpenAI perché l'endpoint hosta deployment GPT.
  const foundry   = !!(process.env.AZURE_AI_FOUNDRY_ENDPOINT && process.env.AZURE_AI_FOUNDRY_KEY);
  const azureOpen = !!(process.env.AZURE_OPENAI_ENDPOINT && (process.env.AZURE_OPENAI_KEY || process.env.AZURE_OPENAI_API_KEY));
  const direct    = !!(process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.startsWith('sk-your-'));
  return {
    configured: foundry || azureOpen || direct,
    via: foundry ? 'Azure AI Foundry' : (azureOpen ? 'Azure OpenAI' : (direct ? 'OpenAI Direct' : null)),
  };
}

/**
 * Get all available providers info.
 *
 * Per provider non configurati, ritorna stato `not_configured` invece di
 * tentare una testConnection (che farebbe 401 chiamando l'API senza chiave).
 * Questo evita l'errore confondente "You didn't provide an API key" nel pannello
 * Settings quando il cliente ha scelto un solo provider (es. solo Claude/Foundry).
 *
 * @param {Object} options
 * @param {string} [options.ollamaBaseUrl] - Override the Ollama base URL (tenant-specific setting)
 */
export async function getAvailableProviders(options = {}) {
  const results = [];

  // Claude
  const claudeStatus = isClaudeConfigured();
  if (claudeStatus.configured) {
    try {
      const claude = createLLMProvider('claude');
      const test = await claude.testConnection();
      results.push({ ...claude.getProviderInfo(), status: test });
    } catch (e) {
      results.push({ name: 'Anthropic Claude', status: { ok: false, message: e.message } });
    }
  } else {
    results.push({
      name: 'Anthropic Claude',
      via: 'non configurato',
      isLocal: false,
      pricing: { inputPer1M: 3.0, outputPer1M: 15.0 },
      status: { ok: false, configured: false, message: 'Provider non configurato. Imposta AZURE_AI_FOUNDRY_ENDPOINT+KEY (per Foundry) oppure ANTHROPIC_API_KEY (per Anthropic Direct) nel file .env.' },
    });
  }

  // OpenAI
  const openaiStatus = isOpenAIConfigured();
  if (openaiStatus.configured) {
    try {
      const openai = createLLMProvider('openai');
      const test = await openai.testConnection();
      results.push({ ...openai.getProviderInfo(), status: test });
    } catch (e) {
      results.push({ name: 'OpenAI', status: { ok: false, message: e.message } });
    }
  } else {
    results.push({
      name: 'OpenAI',
      via: 'non configurato',
      isLocal: false,
      pricing: { inputPer1M: 2.5, outputPer1M: 10.0 },
      status: { ok: false, configured: false, message: 'Provider non configurato. Imposta AZURE_AI_FOUNDRY_ENDPOINT+KEY (con deployment GPT), AZURE_OPENAI_ENDPOINT+KEY oppure OPENAI_API_KEY nel file .env.' },
    });
  }

  // Ollama — always fresh instance; use tenant-specific URL if provided
  try {
    const ollamaOpts = options.ollamaBaseUrl ? { baseUrl: options.ollamaBaseUrl } : {};
    const ollama = createLLMProvider('ollama', ollamaOpts);
    const test = await ollama.testConnection();
    results.push({ ...ollama.getProviderInfo(), status: test });
  } catch (e) {
    // Use same name as getProviderInfo() to avoid frontend duplicates
    results.push({ name: 'Ollama (Local)', isLocal: true, privateMode: true, pricing: { inputPer1M: 0, outputPer1M: 0 }, status: { ok: false, message: e.message } });
  }

  // Deduplicate by name (safety net)
  const seen = new Set();
  return results.filter(p => {
    if (seen.has(p.name)) return false;
    seen.add(p.name);
    return true;
  });
}
