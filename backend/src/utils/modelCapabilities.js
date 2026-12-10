/**
 * Model capabilities runtime — flag per-modello definiti nel "Catalogo Modelli" (SuperAdmin).
 *
 * Attualmente: `noTemperature` — alcuni modelli rifiutano il parametro `temperature`
 * (es. Claude Opus 4.8 via Foundry, reasoning OpenAI). Il flag lo rende ESPLICITO e
 * controllabile dall'operatore: i provider LLM lo omettono PROATTIVAMENTE (nessuna
 * chiamata fallita), oltre al self-healing che resta come rete di sicurezza.
 *
 * Modulo SENZA dipendenze (come pricingRegistry): popolato da modelCatalog.js, letto
 * dai provider — niente import circolari.
 */

let _caps = new Map(); // model(string) → { noTemperature:boolean }

/**
 * Sostituisce l'intero registry (replace).
 * @param {Array<{ model:string, noTemperature?:boolean }>} entries
 */
export function setModelCapabilities(entries) {
  const next = new Map();
  for (const e of Array.isArray(entries) ? entries : []) {
    if (!e || typeof e.model !== 'string') continue;
    next.set(e.model, { noTemperature: e.noTemperature === true });
  }
  _caps = next;
}

/** true se il modello è marcato come "senza temperature" nel catalogo. */
export function modelOmitsTemperature(model) {
  return _caps.get(model)?.noTemperature === true;
}

/** Svuota il registry (usato nei test). */
export function clearModelCapabilities() {
  _caps = new Map();
}
