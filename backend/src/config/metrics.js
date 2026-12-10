/**
 * metrics.js — Registro Prometheus per l'osservabilità (SCALE-5a / v1.2).
 *
 * Espone:
 *   - metriche di default del processo Node (CPU, memoria, event-loop lag, GC, handles)
 *   - profondità della coda BullMQ `document-processing` per stato
 *
 * Lo scrape avviene su GET /api/metrics (vedi src/index.js). Pensato per essere
 * raccolto da Prometheus su rete interna/isolata; protezione opzionale via METRICS_TOKEN.
 */
import client from 'prom-client';
import { documentQueue } from './queue.js';
import { getLogger } from './logger.js';

const log = getLogger('metrics');

// Registry dedicato (non il default globale): evita collisioni e rende lo scrape esplicito.
export const register = new client.Registry();
register.setDefaultLabels({ app: 'documind-backend' });

// Metriche di default del processo (process_*, nodejs_*).
client.collectDefaultMetrics({ register });

// Profondità della coda di elaborazione documenti, per stato (waiting/active/...).
const queueJobs = new client.Gauge({
  name: 'documind_queue_jobs',
  help: 'Numero di job nella coda document-processing per stato',
  labelNames: ['state'],
  registers: [register],
});

const QUEUE_STATES = ['waiting', 'active', 'completed', 'failed', 'delayed', 'paused'];

/**
 * Aggiorna i gauge della coda prima di servire lo scrape.
 * Best-effort: se Redis non è raggiungibile non fa fallire /metrics (le metriche di
 * default restano comunque disponibili), si limita a loggare in debug.
 */
export async function refreshQueueMetrics() {
  try {
    const counts = await documentQueue.getJobCounts(...QUEUE_STATES);
    for (const state of QUEUE_STATES) {
      queueJobs.set({ state }, counts[state] ?? 0);
    }
  } catch (err) {
    log.debug({ err: err.message }, 'refreshQueueMetrics: coda non raggiungibile');
  }
}
