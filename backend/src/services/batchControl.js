/**
 * batchControl — avvio/arresto dei job batch quando API e watcher sono processi separati.
 *
 * Nello stack a più container (PROCESS_ROLE=api | watcher) le route /api/batch girano nel
 * processo API, ma è il container `watcher` a dover osservare le cartelle. Prima l'API
 * avviava il watcher in sé stessa (fino al riavvio successivo, poi il job passava al
 * container watcher). Ora:
 *   - nel processo che esegue il watcher (ruolo `all` o `watcher`) le route agiscono
 *     direttamente sul folderWatcher locale, come prima;
 *   - negli altri ruoli pubblicano un avviso su Redis; il container watcher lo riceve e
 *     riallinea i job attivi (folderWatcher.reconcile). Il riallineamento gira comunque
 *     anche periodicamente, quindi un messaggio perso viene recuperato.
 */
import { makeRedisClient } from '../config/realtime.js';
import { folderWatcher } from './folderWatcher.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('batchControl');
export const BATCH_CONTROL_CHANNEL = 'documind:batch-control';

const role = () => (process.env.PROCESS_ROLE || 'all').toLowerCase();
/** true se in questo processo gira il folderWatcher (monolite o container watcher). */
export const watcherRunsHere = () => role() === 'all' || role() === 'watcher';

let pubClient = null;
async function publish(payload) {
  try {
    if (!pubClient) {
      pubClient = makeRedisClient();
      pubClient.on('error', (err) => log.error({ err: err.message }, 'Redis batch-control pub error'));
    }
    await pubClient.publish(BATCH_CONTROL_CHANNEL, JSON.stringify(payload));
  } catch (err) {
    // Non bloccante: il riallineamento periodico del watcher recupera comunque il job.
    log.warn({ err: err.message, ...payload }, 'Avviso al watcher non inviato: verrà recuperato al prossimo riallineamento');
  }
}

/** Avvia (o riavvia, se la configurazione è cambiata) il job nel watcher. */
export async function requestStart(job, tenantSlug) {
  if (watcherRunsHere()) return folderWatcher.startWatching(job, tenantSlug);
  return publish({ action: 'start', jobId: job.id, tenantSlug });
}

/** Ferma il job nel watcher. */
export async function requestStop(jobId, tenantSlug) {
  if (watcherRunsHere()) return folderWatcher.stopWatching(jobId);
  return publish({ action: 'stop', jobId, tenantSlug });
}

/** Configurazione cambiata su un job attivo: il watcher lo riavvia per applicarla. */
export async function requestRestart(job, tenantSlug) {
  if (watcherRunsHere()) {
    await folderWatcher.stopWatching(job.id);
    return folderWatcher.startWatching(job, tenantSlug);
  }
  return publish({ action: 'restart', jobId: job.id, tenantSlug });
}

/**
 * Nel container watcher: ascolta gli avvisi dell'API e riallinea i job. Restituisce una
 * funzione di stop (per lo shutdown).
 */
export function subscribeBatchControl({ reconcile = () => folderWatcher.reconcile() } = {}) {
  const sub = makeRedisClient();
  sub.on('error', (err) => log.error({ err: err.message }, 'Redis batch-control sub error'));
  let timer = null;
  sub.subscribe(BATCH_CONTROL_CHANNEL).then(
    () => log.info({ channel: BATCH_CONTROL_CHANNEL }, 'In ascolto degli avvisi batch dall\'API'),
    (err) => log.error({ err: err.message }, 'Sottoscrizione batch-control fallita: resta il riallineamento periodico'),
  );
  sub.on('message', (channel, raw) => {
    if (channel !== BATCH_CONTROL_CHANNEL) return;
    let msg = {};
    try { msg = JSON.parse(raw); } catch { /* ignora */ }
    log.info({ action: msg.action, jobId: msg.jobId, tenantSlug: msg.tenantSlug }, 'Avviso batch ricevuto');
    // Debounce: più avvisi ravvicinati → un solo riallineamento
    clearTimeout(timer);
    timer = setTimeout(() => {
      reconcile().catch((err) => log.error({ err: err.message }, 'Riallineamento job batch fallito'));
    }, 250);
  });
  return async () => { clearTimeout(timer); try { await sub.quit(); } catch { /* noop */ } };
}
