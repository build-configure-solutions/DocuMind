/**
 * Factory dello storage documenti (Fase 4).
 *
 * Backend attivo da STORAGE_BACKEND ('local' | 'azure' | 's3'). Default
 * retro-compatibile: se STORAGE_BACKEND non è impostato ma esiste una connection
 * string Azure → 'azure' (comportamento storico); altrimenti 'local'.
 *
 * Override per-tenant: meta.storageBackend === 'local' forza il filesystem per quel
 * tenant, qualunque sia il backend condiviso. Se il backend condiviso scelto non è
 * configurato, si ripiega su 'local' (come faceva `isConfigured ? 'blob' : 'local'`).
 */
import { LocalProvider } from './localProvider.js';
import { AzureProvider } from './azureProvider.js';
import { getLogger } from '../../config/logger.js';

const log = getLogger('storage');

let _local = null;
let _azure = null;
let _s3 = null;

function localSingleton() { return (_local ??= new LocalProvider()); }
function azureSingleton() { return (_azure ??= new AzureProvider()); }

/** S3 è caricato pigramente (dipendenza @aws-sdk). Al primo uso crea il bucket se manca. */
async function s3Singleton() {
  if (_s3) return _s3;
  const { S3Provider } = await import('./s3Provider.js');
  _s3 = new S3Provider();
  if (_s3.isConfigured) {
    try { await _s3.initialize(); } catch (err) { log.warn({ err: err.message }, 'init bucket S3 fallita'); }
  }
  return _s3;
}

/** Nome del backend condiviso attivo, risolvendo il default retro-compatibile. */
export function activeBackendName() {
  const explicit = (process.env.STORAGE_BACKEND || '').toLowerCase().trim();
  if (explicit) return explicit;
  return process.env.AZURE_STORAGE_CONNECTION_STRING ? 'azure' : 'local';
}

/**
 * Provider del backend condiviso (sincrono per local/azure). Per 's3' usare
 * getSharedProviderAsync(); la versione sync ripiega su local se s3 non è ancora
 * istanziato (i call-site sincroni non lo usano in modalità s3).
 */
export function getSharedProvider() {
  const name = activeBackendName();
  if (name === 'azure') {
    const p = azureSingleton();
    return p.isConfigured ? p : localSingleton();
  }
  if (name === 's3') {
    if (_s3 && _s3.isConfigured) return _s3;
    log.warn('Backend s3 richiesto ma non ancora inizializzato in contesto sync → local');
    return localSingleton();
  }
  return localSingleton();
}

/** Versione async che inizializza S3 on-demand. */
export async function getSharedProviderAsync() {
  const name = activeBackendName();
  if (name === 's3') {
    const p = await s3Singleton();
    return p.isConfigured ? p : localSingleton();
  }
  return getSharedProvider();
}

/**
 * Provider da usare per un documento/tenant.
 * @param {{tenantBackend?:string}} [opts] - tenantBackend==='local' forza il filesystem.
 */
export function getStorageProvider(opts = {}) {
  if (opts.tenantBackend === 'local') return localSingleton();
  return getSharedProvider();
}

export async function getStorageProviderAsync(opts = {}) {
  if (opts.tenantBackend === 'local') return localSingleton();
  return getSharedProviderAsync();
}

/** Label compatibile con l'UI/DB storica: 'local' | 'blob' | 's3'. */
export function storageBackendLabel() {
  const name = activeBackendName();
  if (name === 'azure') return azureSingleton().isConfigured ? 'blob' : 'local';
  if (name === 's3') return (_s3 && _s3.isConfigured) ? 's3' : 'local';
  return 'local';
}

/** BL-001: dopo un salvataggio config, ricostruisce i client di tutti i provider. */
export function reinitStorage() {
  _azure?.reinit();
  _s3?.reinit();
}

export { localSingleton, azureSingleton };
