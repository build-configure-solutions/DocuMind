import { systemPrisma } from '../config/database.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('systemConfig');

/**
 * BL-001 — Configurazione runtime dei provider (LLM / OCR / Blob) dal pannello SuperAdmin.
 *
 * Strategia a basso rischio: la config persiste in `SystemSettings` (system schema) ed è
 * IDRATATA in `process.env` (1) al boot e (2) ad ogni salvataggio. I provider/servizi
 * continuano a leggere `process.env` come prima → nessun refactor dei path caldi.
 *
 * Catena di fallback: SystemSettings DB → process.env (.env) → default nel codice.
 * Una config salvata ha quindi precedenza sull'.env; i campi NON valorizzati lasciano in
 * piedi l'env esistente (merge, non replace).
 */

// Mappa dichiarativa: campo logico (usato da API/UI) → variabile d'ambiente + flag secret.
const SCHEMAS = {
  LLM_CONFIG: [
    { key: 'provider', env: 'DEFAULT_LLM_PROVIDER' },
    { key: 'defaultModel', env: 'DEFAULT_LLM_MODEL' },
    { key: 'promptCaching', env: 'PROMPT_CACHING_ENABLED' }, // 'true' → cache_control sui system prompt (Claude)
    { key: 'anthropicKey', env: 'ANTHROPIC_API_KEY', secret: true },
    { key: 'openaiKey', env: 'OPENAI_API_KEY', secret: true },
    { key: 'azureFoundryEndpoint', env: 'AZURE_AI_FOUNDRY_ENDPOINT' },
    { key: 'azureFoundryKey', env: 'AZURE_AI_FOUNDRY_KEY', secret: true },
    { key: 'azureOpenAIEndpoint', env: 'AZURE_OPENAI_ENDPOINT' },
    { key: 'azureOpenAIKey', env: 'AZURE_OPENAI_KEY', secret: true },
  ],
  OCR_CONFIG: [
    { key: 'azureDIEndpoint', env: 'AZURE_DI_ENDPOINT' },
    { key: 'azureDIKey', env: 'AZURE_DI_KEY', secret: true },
    { key: 'azureDIModel', env: 'AZURE_DI_MODEL' },
  ],
  BLOB_CONFIG: [
    { key: 'connectionString', env: 'AZURE_STORAGE_CONNECTION_STRING', secret: true },
    { key: 'containerName', env: 'AZURE_STORAGE_CONTAINER_NAME' },
  ],
};

// Mappa il nome "dominio" dell'API (llm/ocr/blob) alla chiave SystemSettings.
const DOMAIN_KEYS = { llm: 'LLM_CONFIG', ocr: 'OCR_CONFIG', blob: 'BLOB_CONFIG' };

const MASK_PREFIX = '••••';
const maskSecret = (v) => (v ? MASK_PREFIX + String(v).slice(-4) : '');
const isMasked = (v) => typeof v === 'string' && v.startsWith(MASK_PREFIX);

export function settingsKeyFor(domain) {
  const key = DOMAIN_KEYS[String(domain).toLowerCase()];
  if (!key) throw new Error(`Dominio config sconosciuto: "${domain}"`);
  return key;
}

/** Applica i valori presenti (non vuoti) di una config alle relative env var. */
function applyToEnv(settingsKey, cfg) {
  if (!cfg || typeof cfg !== 'object') return;
  for (const f of SCHEMAS[settingsKey]) {
    const v = cfg[f.key];
    if (v !== undefined && v !== null && v !== '') process.env[f.env] = String(v);
  }
}

/**
 * Idrata `process.env` da TUTTE le config salvate in SystemSettings.
 * Chiamata al boot (best-effort): se il DB non è raggiungibile, logga e prosegue
 * (i provider useranno comunque l'.env).
 */
export async function applyAllConfigsToEnv() {
  try {
    for (const settingsKey of Object.keys(SCHEMAS)) {
      const row = await systemPrisma.systemSettings.findUnique({ where: { key: settingsKey } });
      if (row?.value && typeof row.value === 'object') {
        applyToEnv(settingsKey, row.value);
        log.info({ settingsKey }, 'Config provider idratata in process.env');
      }
    }
  } catch (err) {
    log.warn({ err: err.message }, 'applyAllConfigsToEnv: impossibile leggere le config (uso solo .env)');
  }
}

/**
 * Ritorna la config corrente di un dominio per l'UI. I valori effettivi sono: stored (DB)
 * con precedenza, altrimenti l'env attuale (fallback). I secret sono mascherati.
 */
export async function getDomainConfig(domain, { masked = true } = {}) {
  const settingsKey = settingsKeyFor(domain);
  const row = await systemPrisma.systemSettings.findUnique({ where: { key: settingsKey } });
  const stored = (row?.value && typeof row.value === 'object') ? row.value : {};

  const out = {};
  for (const f of SCHEMAS[settingsKey]) {
    let v = stored[f.key];
    if (v === undefined || v === null || v === '') v = process.env[f.env] || '';
    out[f.key] = masked && f.secret ? maskSecret(v) : v;
  }
  return out;
}

/**
 * Salva la config di un dominio: merge con lo stored (i secret lasciati mascherati
 * dall'UI = invariati → si tiene il valore esistente), upsert in SystemSettings, idrata
 * process.env e invalida le cache dei provider. Ritorna la config (mascherata) salvata.
 */
export async function saveDomainConfig(domain, incoming = {}) {
  const settingsKey = settingsKeyFor(domain);
  const row = await systemPrisma.systemSettings.findUnique({ where: { key: settingsKey } });
  const stored = (row?.value && typeof row.value === 'object') ? { ...row.value } : {};

  for (const f of SCHEMAS[settingsKey]) {
    if (!(f.key in incoming)) continue;
    const v = incoming[f.key];
    // Secret lasciato mascherato dall'UI → invariato (mantieni quello esistente).
    if (f.secret && isMasked(v)) continue;
    stored[f.key] = typeof v === 'string' ? v.trim() : v;
  }

  await systemPrisma.systemSettings.upsert({
    where: { key: settingsKey },
    update: { value: stored },
    create: { key: settingsKey, value: stored },
  });

  applyToEnv(settingsKey, stored);
  await resetProviderCaches(settingsKey);
  log.info({ settingsKey }, 'Config provider salvata e applicata');

  return getDomainConfig(domain, { masked: true });
}

/** Invalida le cache in-memory dei provider impattati da un cambio di config. */
async function resetProviderCaches(settingsKey) {
  try {
    if (settingsKey === 'LLM_CONFIG') {
      const { clearProviderCache } = await import('./llm/providerFactory.js');
      clearProviderCache();
      const { embeddingService } = await import('./embeddingService.js');
      embeddingService.resetClient?.();
    } else if (settingsKey === 'BLOB_CONFIG') {
      const { blobStorageService } = await import('./blobStorageService.js');
      blobStorageService.reinit?.();
    }
    // OCR (azureDIEngine) costruisce il client per-chiamata leggendo l'env → nessuna cache.
  } catch (err) {
    log.warn({ err: err.message, settingsKey }, 'resetProviderCaches: invalidazione parziale');
  }
}
