/**
 * Default GLOBALI per-fase del model tiering — assegnazione modello→fase decisa dal
 * SuperAdmin e valida per TUTTI i tenant (salvo override del singolo tenant).
 *
 * Registry in-memory (no deps): popolato da stepDefaults.js al boot e ad ogni salvataggio,
 * letto da modelTiering.resolveStepProvider (hot path). Niente import circolari.
 */

const STEPS = ['classification', 'template', 'extraction', 'validation'];

let _map = {}; // step → { model, provider }

/** Sostituisce i default globali (replace). Tiene solo le voci con `model` valorizzato. */
export function setGlobalStepModels(map) {
  const next = {};
  for (const step of STEPS) {
    const e = map?.[step];
    const model = (e && typeof e.model === 'string') ? e.model.trim() : '';
    if (model) next[step] = { model, provider: e.provider || undefined };
  }
  _map = next;
}

/** Default globale per uno step, o undefined. */
export function getGlobalStepModel(step) {
  return _map[step];
}

/** Copia di tutti i default globali (per l'UI/diagnostica). */
export function getAllGlobalStepModels() {
  return { ..._map };
}

/** Svuota il registry (usato nei test). */
export function clearGlobalStepModels() {
  _map = {};
}
