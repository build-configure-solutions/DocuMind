/**
 * Pricing registry runtime — listino prezzi LLM aggiuntivo, in memoria.
 *
 * Serve a far stimare il costo anche per i modelli NON presenti nel listino statico
 * `LLM_PRICING` (es. deployment Azure AI Foundry con nome non canonico), il cui prezzo
 * è definito dal SuperAdmin nel "Catalogo Modelli".
 *
 * Modulo volutamente SENZA dipendenze (niente DB/Prisma): è popolato da modelCatalog.js
 * al boot e ad ogni salvataggio, e letto da tokenCounter.calculateCost (hot path, sync).
 * Tenerlo dependency-free evita import circolari con i moduli che fanno I/O.
 */

let _pricing = new Map(); // model(string) → { input:number, output:number, provider?:string }

/**
 * Sostituisce l'intero registry runtime (replace, non merge).
 * @param {Array<{ model:string, inputPer1M:number, outputPer1M:number, provider?:string }>} entries
 */
export function setCatalogPricing(entries) {
  const next = new Map();
  for (const e of Array.isArray(entries) ? entries : []) {
    if (!e || typeof e.model !== 'string') continue;
    const input = Number(e.inputPer1M);
    const output = Number(e.outputPer1M);
    if (!Number.isFinite(input) || !Number.isFinite(output)) continue;
    next.set(e.model, { input, output, provider: e.provider });
  }
  _pricing = next;
}

/** Prezzo runtime per un model id, o undefined se non catalogato. */
export function getPricing(model) {
  return _pricing.get(model);
}

/** Svuota il registry (usato nei test). */
export function clearCatalogPricing() {
  _pricing = new Map();
}

/** Tutte le voci del registry runtime: { model → { input, output, provider } }. */
export function listCatalogPricing() {
  return Object.fromEntries(_pricing);
}
