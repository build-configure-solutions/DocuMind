import { LLMProvider } from './LLMProvider.js';

/**
 * MockLLMProvider — provider DETERMINISTICO per test golden-master e load test.
 *
 * Scopo (§C BACKLOG_SCALABILITY): rendere riproducibile l'orchestrazione della
 * pipeline (step eseguiti, stati, scritture DB, eventi socket, costi) eliminando
 * la non-determinismo degli LLM reali. Per un dato input ritorna SEMPRE la stessa
 * risposta; l'usage è derivato dalla lunghezza dei prompt (stabile a parità di input).
 *
 * Attivazione: provider name `mock` (es. runFullPipeline({ provider: 'mock' }) nei
 * test, oppure DEFAULT_LLM_PROVIDER=mock per girare l'intero stack senza costi LLM
 * nei load test k6). Vive in src/ (non in tests/helpers) proprio per quest'ultimo
 * caso d'uso; non viene MAI selezionato se non richiesto esplicitamente.
 *
 * Il dispatch riconosce il call-site dal CONTENUTO del prompt (marker testuali dei
 * servizi). Un prompt non riconosciuto → throw: se un refactor introduce una nuova
 * chiamata LLM, il golden-master fallisce rumorosamente invece di "passare per caso".
 */

const MOCK_MODEL = 'mock-1';

// ── Risposte canoniche (coerenti con la fixture tests/fixtures/golden-fattura.pdf) ──

const CLASSIFY_RESPONSE = {
  category: 'fattura',
  confidence: 0.93,
  reasoning: 'Il documento contiene numero fattura, partita IVA, imponibile e IVA: è una fattura.',
  keyIndicators: ['FATTURA ELETTRONICA', 'Partita IVA', 'Imponibile', 'IVA 22%'],
};

const TEMPLATE_RESPONSE = {
  name: 'Template Fattura (mock)',
  description: 'Template deterministico generato dal MockLLMProvider per i test golden-master.',
  extractionSchema: {
    fields: [
      { name: 'numero_fattura', type: 'string', required: true, description: 'Numero della fattura' },
      { name: 'data_emissione', type: 'date', required: true, description: 'Data di emissione (DD/MM/YYYY)' },
      { name: 'fornitore', type: 'string', required: true, description: 'Ragione sociale del fornitore' },
      { name: 'partita_iva', type: 'string', required: true, description: 'Partita IVA del fornitore (11 cifre)' },
      { name: 'imponibile', type: 'number', required: true, description: 'Imponibile in EUR' },
      { name: 'totale_documento', type: 'number', required: true, description: 'Totale documento in EUR' },
      { name: 'iban', type: 'string', required: false, description: 'IBAN per il pagamento' },
    ],
  },
  validationRules: [
    { field: 'partita_iva', rule: 'length=11', message: 'La Partita IVA deve avere 11 cifre' },
    { field: 'totale_documento', rule: '>0', message: 'Il totale documento deve essere positivo' },
  ],
  promptTemplate: '',
};

const EXTRACT_RESPONSE = {
  numero_fattura: '2026/0042',
  data_emissione: '15/05/2026',
  fornitore: 'ACME Forniture S.r.l.',
  partita_iva: '01234567890',
  cliente: 'Comune di Lecce',
  imponibile: 1690.0,
  iva: 371.8,
  totale_documento: 2061.8,
  iban: 'IT60X0542811101000000123456',
};

const VALIDATE_RESPONSE = {
  passed: true,
  score: 95,
  errors: [],
  warnings: [
    {
      field: 'data_emissione',
      message: 'Verificare che la data non sia futura rispetto alla protocollazione',
      severity: 'low',
    },
  ],
  suggestions: ['Confrontare il totale documento con l\'ordine di acquisto collegato'],
};

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Token deterministici: ~4 caratteri per token (stessa euristica di tokenCounter). */
function tokensOf(text) {
  return Math.ceil(String(text || '').length / 4);
}

function usageFor(prompt, options, dataOut) {
  const inputTokens = tokensOf(prompt) + tokensOf(options?.systemPrompt || '');
  const outputTokens = tokensOf(typeof dataOut === 'string' ? dataOut : JSON.stringify(dataOut));
  return { inputTokens, outputTokens };
}

/** Merge deterministico dei JSON parziali (fase REDUCE del map-reduce). */
function deepMerge(target, source) {
  if (Array.isArray(target) && Array.isArray(source)) return [...target, ...source];
  if (target && source && typeof target === 'object' && typeof source === 'object') {
    const out = { ...target };
    for (const key of Object.keys(source)) {
      out[key] = key in out ? deepMerge(out[key], source[key]) : source[key];
    }
    return out;
  }
  return source ?? target;
}

// ── Provider ─────────────────────────────────────────────────────────────────

export class MockLLMProvider extends LLMProvider {
  constructor(config = {}) {
    super(config);
    this.providerId = 'mock';
    this.model = config.model || MOCK_MODEL;
  }

  /**
   * Dispatch sul contenuto del prompt: i marker corrispondono ai prompt costruiti
   * dai servizi della pipeline (classifier/templateAgent/extractor/validationAgent).
   */
  _dispatch(prompt) {
    const p = String(prompt);

    if (p.includes('Genera un template')) return TEMPLATE_RESPONSE;                    // templateAgent
    if (p.includes('CAMPI ESTRATTI:')) return VALIDATE_RESPONSE;                       // validationAgent
    if (p.includes('JSON PARZIALI DA UNIRE:')) {                                       // extractor REDUCE
      const start = p.indexOf('[');
      const partials = JSON.parse(p.substring(start));
      return partials.reduce((acc, part) => deepMerge(acc, part), {});
    }
    if (p.includes('CAMPI DA ESTRARRE') || p.includes('Estrai tutti i campi')) {       // extractor
      return EXTRACT_RESPONSE;
    }
    if (p.startsWith('TESTO DEL DOCUMENTO:')) return CLASSIFY_RESPONSE;                // classifier

    throw new Error(
      `MockLLMProvider: prompt non riconosciuto (nuovo call-site LLM?). ` +
      `Aggiungi un marker/risposta in mockProvider.js. Inizio prompt: "${p.substring(0, 120)}..."`
    );
  }

  async complete(prompt, options = {}) {
    // Supporta sia stringhe sia array di messaggi (assistant/help usano messages[]).
    const text = Array.isArray(prompt)
      ? prompt.map((m) => (typeof m?.content === 'string' ? m.content : JSON.stringify(m?.content))).join('\n')
      : String(prompt);
    const content = 'Risposta deterministica del MockLLMProvider (testo fisso per i test).';
    return {
      content,
      usage: usageFor(text, options, content),
      model: this.model,
      provider: 'mock',
    };
  }

  async completeJSON(prompt, schema = null, options = {}) {
    const data = this._dispatch(prompt);
    return {
      data,
      usage: usageFor(prompt, options, data),
      model: this.model,
      provider: 'mock',
    };
  }

  async *stream(prompt, options = {}) {
    const { content } = await this.complete(prompt, options);
    yield { chunk: content, done: false };
    yield { chunk: '', done: true };
  }

  getProviderInfo() {
    return {
      name: 'Mock (deterministic)',
      model: this.model,
      isLocal: true,
      privateMode: true,
      pricing: { inputPer1M: 0, outputPer1M: 0 },
    };
  }

  async testConnection() {
    return { ok: true, message: 'Mock provider sempre disponibile', latencyMs: 0 };
  }

  formatToolResults(toolResults) {
    return toolResults.map((r) => ({ role: 'user', content: r.content }));
  }
}
