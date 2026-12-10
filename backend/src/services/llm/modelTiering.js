import { createLLMProvider } from './providerFactory.js';
import { LLM_PRICING } from '../../utils/constants.js';
import { getGlobalStepModel } from '../../utils/globalStepModels.js';
import { getLogger } from '../../config/logger.js';

const log = getLogger('modelTiering');

/**
 * Model tiering — modello LLM configurabile PER FASE della pipeline.
 *
 * Obiettivo: minimizzare il costo usando un modello forte (es. Sonnet) SOLO dove serve
 * (estrazione) e un modello economico (es. Haiku / gpt-4o-mini) per gli step semplici
 * (classificazione, validazione, generazione template).
 *
 * Configurazione OPT-IN, per-tenant: vive in `tenant.metadata.stepModels`. Se non è
 * configurato nulla, il comportamento resta IDENTICO a prima (modello di default).
 *
 *   tenant.metadata.stepModels = {
 *     classification: { model: 'claude-3-5-haiku-20241022', provider?: 'claude' },
 *     template:       { model: '...' },
 *     extraction:     { model: 'claude-sonnet-4-6' },
 *     validation:     { model: '...' },
 *   }
 *
 * `provider` è opzionale: se omesso viene derivato dal model id (LLM_PRICING).
 */

/** Step della pipeline che effettuano chiamate LLM e supportano il tiering. */
export const TIERABLE_STEPS = ['classification', 'template', 'extraction', 'validation'];

/**
 * Deriva il provider canonico ('claude' | 'openai' | 'ollama') da un model id noto.
 * Per model id non in tabella (es. deployment Foundry con nome custom) ripiega sul
 * provider esplicito / default.
 */
export function providerForModel(model, fallbackProvider) {
  const p = LLM_PRICING[model]?.provider;
  if (p && p !== 'unknown') return p;
  return fallbackProvider || process.env.DEFAULT_LLM_PROVIDER || 'claude';
}

/**
 * Risolve il provider LLM da usare per uno step, applicando il model tiering.
 *
 * Precedenza:
 *   1. Modello esplicito per-run (l'utente ha scelto un modello specifico) → vince sempre
 *      (retrocompatibile: `fallbackProvider` è già costruito con quel modello).
 *   2. Carve-out privacy: se per-run è stato scelto esplicitamente `ollama` (locale),
 *      NON dirottiamo mai i dati verso un modello cloud → si rispetta la scelta locale.
 *   3. Override per-step del TENANT (metadata) → applica modello (+provider).
 *   4. Default GLOBALE per-fase del SuperAdmin (registry runtime) → applica modello (+provider).
 *   5. Nessun override → modello di default (`fallbackProvider`).
 *
 * Funzione PURA rispetto al DB: riceve i `meta` già letti dal servizio chiamante
 * (nessun round-trip aggiuntivo) e ritorna SEMPRE un provider valido (non lancia).
 *
 * @param {object} args
 * @param {string} args.step                  - uno di TIERABLE_STEPS
 * @param {string} [args.explicitProvider]    - provider passato al costruttore del servizio
 * @param {string} [args.explicitModel]       - modello passato al costruttore (scelta per-run)
 * @param {object} [args.meta]                - tenant.metadata già letto dal servizio
 * @param {object} args.fallbackProvider      - provider di default già costruito (this.provider)
 * @returns {object} istanza LLMProvider
 */
export function resolveStepProvider({ step, explicitProvider, explicitModel, meta, fallbackProvider }) {
  // 1. Modello esplicito per-run → vince (comportamento storico invariato)
  if (explicitModel) return fallbackProvider;

  // 2. Privacy: scelta locale esplicita → mai dirottare al cloud
  if (explicitProvider && String(explicitProvider).toLowerCase() === 'ollama') return fallbackProvider;

  // 3. Override per-step del TENANT, altrimenti 4. default GLOBALE del SuperAdmin
  const cfg = meta?.stepModels?.[step] || getGlobalStepModel(step);
  const model = (cfg && typeof cfg.model === 'string') ? cfg.model.trim() : '';
  if (!model) return fallbackProvider; // 5. nessun override → modello di default

  const provider = (cfg.provider && String(cfg.provider).trim())
    ? String(cfg.provider).trim().toLowerCase()
    : providerForModel(model, explicitProvider);

  try {
    const tiered = createLLMProvider(provider, { model });
    log.debug({ step, provider, model }, 'Model tiering: modello per-fase applicato');
    return tiered;
  } catch (err) {
    // Qualsiasi problema nel costruire il provider tiered → fallback sicuro al default
    log.warn({ step, provider, model, err: err.message }, 'Model tiering: build provider fallita, uso default');
    return fallbackProvider;
  }
}

/**
 * Elenco dei modelli LLM selezionabili nell'UI (deriva da LLM_PRICING così resta
 * allineato al codice). Esclude la voce sentinella 'default'.
 * @returns {Array<{ model: string, provider: string, inputPer1M: number, outputPer1M: number }>}
 */
export function availableLLMModels() {
  return Object.entries(LLM_PRICING)
    .filter(([model]) => model !== 'default')
    .map(([model, p]) => ({
      model,
      provider: p.provider,
      inputPer1M: p.input,
      outputPer1M: p.output,
    }));
}

/** Set dei model id validi (per la validazione lato API). */
export function isKnownModel(model) {
  return typeof model === 'string' && model !== 'default' && Object.prototype.hasOwnProperty.call(LLM_PRICING, model);
}
