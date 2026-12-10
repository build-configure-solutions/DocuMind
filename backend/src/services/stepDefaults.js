import { systemPrisma } from '../config/database.js';
import { getModelCatalog } from './modelCatalog.js';
import { setGlobalStepModels } from '../utils/globalStepModels.js';
import { TIERABLE_STEPS } from './llm/modelTiering.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('stepDefaults');

/**
 * Default GLOBALI per-fase (model tiering): assegnazione modello→fase decisa dal SuperAdmin,
 * valida per tutti i tenant come default (il singolo tenant può sovrascrivere dalla sua pagina).
 *
 * Persistenza: SystemSettings key `LLM_STEP_MODELS` = { <step>: { model, provider } }.
 * I modelli DEVONO esistere nel Catalogo Modelli (provider preso dalla voce di catalogo).
 */
const SETTINGS_KEY = 'LLM_STEP_MODELS';

/** Mappa corrente { step: { model, provider } } (default {}). */
export async function getGlobalStepDefaults() {
  const row = await systemPrisma.systemSettings.findUnique({ where: { key: SETTINGS_KEY } });
  const v = row?.value;
  return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
}

/**
 * Salva i default globali (merge per fase): model '' → rimuove la fase. Valida che il modello
 * sia a catalogo (provider autorevole dalla voce). Aggiorna il registry runtime.
 */
export async function saveGlobalStepDefaults(incoming) {
  const catalog = await getModelCatalog();
  const byModel = new Map(catalog.map((m) => [m.model, m]));
  const out = { ...(await getGlobalStepDefaults()) };

  for (const step of Object.keys(incoming || {})) {
    if (!TIERABLE_STEPS.includes(step)) throw new Error(`Fase non valida: "${step}". Ammesse: ${TIERABLE_STEPS.join(', ')}`);
    const model = typeof incoming[step]?.model === 'string' ? incoming[step].model.trim() : '';
    if (!model) { delete out[step]; continue; }
    const entry = byModel.get(model);
    if (!entry) throw new Error(`Modello "${model}" non presente nel Catalogo Modelli per "${step}".`);
    out[step] = { model, provider: entry.provider };
  }

  await systemPrisma.systemSettings.upsert({
    where: { key: SETTINGS_KEY },
    update: { value: out },
    create: { key: SETTINGS_KEY, value: out },
  });
  setGlobalStepModels(out);
  log.info({ steps: Object.keys(out) }, 'Default globali per-fase salvati');
  return out;
}

/** Carica i default globali nel registry runtime (boot, best-effort). */
export async function loadGlobalStepDefaults() {
  try {
    const map = await getGlobalStepDefaults();
    setGlobalStepModels(map);
    log.info({ steps: Object.keys(map) }, 'Default globali per-fase caricati');
  } catch (err) {
    log.warn({ err: err.message }, 'loadGlobalStepDefaults: impossibile leggere i default (uso il modello globale)');
  }
}
