import { systemPrisma } from '../config/database.js';
import { setCatalogPricing } from '../utils/pricingRegistry.js';
import { setModelCapabilities } from '../utils/modelCapabilities.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('modelCatalog');

/**
 * Catalogo Modelli LLM — lista curata dal SuperAdmin di coppie provider+modello
 * selezionabili dai tenant per il model tiering (un modello per fase della pipeline).
 *
 * Ogni voce: { provider, model, label, inputPer1M, outputPer1M }.
 *  - `model` è l'id da inviare al provider: id canonico OPPURE nome del deployment
 *    Azure AI Foundry (spesso diverso dall'id standard).
 *  - `inputPer1M`/`outputPer1M` ($ per 1M token) alimentano il pricingRegistry runtime
 *    → la stima costi funziona anche per i deployment fuori dal listino statico.
 *
 * Persistenza: SystemSettings key `LLM_MODEL_CATALOG` (schema di sistema, condiviso tra
 * i tenant — è una scelta del vendor/operatore). NON idratato in env (è dato, non credenziali).
 */

const SETTINGS_KEY = 'LLM_MODEL_CATALOG';
export const CATALOG_PROVIDERS = ['claude', 'openai', 'azure_openai', 'azureopenai', 'ollama'];
const MODEL_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;

/** Normalizza+valida una voce; lancia Error con messaggio chiaro se invalida. */
function sanitizeEntry(raw, idx) {
  const where = `voce #${idx + 1}`;
  if (!raw || typeof raw !== 'object') throw new Error(`${where}: formato non valido`);

  const provider = String(raw.provider || '').trim().toLowerCase();
  if (!CATALOG_PROVIDERS.includes(provider)) {
    throw new Error(`${where}: provider non valido ("${raw.provider}"). Ammessi: ${CATALOG_PROVIDERS.join(', ')}`);
  }

  const model = String(raw.model || '').trim();
  if (!MODEL_ID_RE.test(model)) {
    throw new Error(`${where}: modello "${raw.model}" non valido (lettere, cifre, . _ : -, max 100)`);
  }

  const label = String(raw.label || '').trim().slice(0, 80) || model;

  const inputPer1M = Number(raw.inputPer1M);
  const outputPer1M = Number(raw.outputPer1M);
  if (!Number.isFinite(inputPer1M) || inputPer1M < 0 || !Number.isFinite(outputPer1M) || outputPer1M < 0) {
    throw new Error(`${where}: prezzi non validi (devono essere numeri ≥ 0)`);
  }

  // Flag: il modello rifiuta il parametro `temperature` (es. Claude Opus 4.8 / reasoning OpenAI)
  const noTemperature = raw.noTemperature === true || raw.noTemperature === 'true';

  return { provider, model, label, inputPer1M, outputPer1M, noTemperature };
}

/** Lista del catalogo (array, default []). */
export async function getModelCatalog() {
  const row = await systemPrisma.systemSettings.findUnique({ where: { key: SETTINGS_KEY } });
  const val = row?.value;
  if (Array.isArray(val)) return val;
  if (val && Array.isArray(val.models)) return val.models;
  return [];
}

/**
 * Salva il catalogo (replace completo). Valida ogni voce, deduplica per `model`
 * (l'ultimo vince), upserta in SystemSettings e ricarica il pricingRegistry runtime.
 * @param {Array} list
 * @returns {Promise<Array>} catalogo salvato (normalizzato)
 */
export async function saveModelCatalog(list) {
  if (!Array.isArray(list)) throw new Error('Il catalogo deve essere una lista');

  const byModel = new Map();
  list.forEach((raw, idx) => {
    const entry = sanitizeEntry(raw, idx);
    byModel.set(entry.model, entry); // dedup per model id (ultimo vince)
  });
  const models = Array.from(byModel.values());

  await systemPrisma.systemSettings.upsert({
    where: { key: SETTINGS_KEY },
    update: { value: { models } },
    create: { key: SETTINGS_KEY, value: { models } },
  });

  setCatalogPricing(models);
  setModelCapabilities(models);
  log.info({ count: models.length }, 'Catalogo modelli salvato; pricing+capabilities aggiornati');
  return models;
}

/**
 * Carica il catalogo nel pricingRegistry runtime. Da chiamare al boot (best-effort:
 * se il DB non è raggiungibile, logga e prosegue col solo listino statico).
 */
export async function loadModelCatalog() {
  try {
    const models = await getModelCatalog();
    setCatalogPricing(models);
    setModelCapabilities(models);
    log.info({ count: models.length }, 'Catalogo modelli caricato (pricing+capabilities)');
  } catch (err) {
    log.warn({ err: err.message }, 'loadModelCatalog: impossibile leggere il catalogo (uso solo il listino statico)');
  }
}
