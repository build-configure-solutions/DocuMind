import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { runFullPipeline } from '../services/pipelineOrchestrator.js';
import { tenantContext } from '../context.js';
import { tenantManager } from '../services/tenantManager.js';
import {
  setSharedQueueIO,
  getSharedQueueIO,
  makeQueueEmitStep,
  finalizeDocumentJob,
  failureFinalize,
  cancelFinalize,
} from './queueShared.js';
import { enqueueDocumentFlow } from './queues.js';
import { getLogger } from './logger.js';

const log = getLogger('queue');

// Back-compat: l'API storica setQueueIO vive qui, lo storage è condiviso
// (queueShared) così anche i worker per-stadio emettono sugli stessi canali.
export function setQueueIO(io) { setSharedQueueIO(io); }

// Connection details
const redisConfig = {
  // Try to parse REDIS_URL if provided, else rely on explicitly passed config or defaults
  host: process.env.REDIS_HOST || 'redis',
  port: process.env.REDIS_PORT || 6379,
  maxRetriesPerRequest: null, // Required by bullmq
};

// Se c'è REDIS_URL prevale
const connection = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null })
  : new Redis(redisConfig);

connection.on('error', (err) => {
  log.error({ err: err.message }, 'Redis connection error');
});

export const documentQueue = new Queue('document-processing', { connection });

/**
 * SCALE-3b: selettore di modalità pipeline.
 *   monolith (default) → un job 'process-document' esegue l'intera pipeline
 *   flow              → catena di job per-step su code per-stadio (queues.js)
 */
export function pipelineMode() {
  return (process.env.PIPELINE_MODE || 'monolith').toLowerCase() === 'flow' ? 'flow' : 'monolith';
}

// Funzione generica per incollare un documento in coda
export async function addDocumentToQueue(documentId, opts = {}, priority = 5, tenantSlug) {
  const slug = tenantSlug || tenantContext.getStore()?.tenantSlug;
  try {
    if (pipelineMode() === 'flow') {
      await enqueueDocumentFlow(documentId, opts, priority, slug);
    } else {
      await documentQueue.add('process-document', { documentId, opts, tenantSlug: slug }, { priority, attempts: 3, backoff: { type: 'exponential', delay: 5000 } });
    }
    log.info({ documentId, tenantSlug: slug, mode: pipelineMode() }, 'Document enqueued');
  } catch (err) {
    log.error({ err: err.message, documentId }, 'Failed to enqueue document');
  }
}

// Inizializza il Worker
export function startQueueWorker() {
  log.info('Queue worker starting');

  const worker = new Worker('document-processing', async (job) => {
    const { documentId, opts, tenantSlug, flowParent } = job.data;

    if (!tenantSlug) {
      log.error({ jobId: job.id, documentId }, 'Missing tenantSlug in job data — cannot process');
      throw new Error(`No tenantSlug for document ${documentId}`);
    }

    const { prisma: tenantPrisma, pool: tenantPool, readPrisma: tenantReadPrisma, readPool: tenantReadPool } = await tenantManager.getTenantClient(tenantSlug);

    return tenantContext.run({ prisma: tenantPrisma, pool: tenantPool, readPrisma: tenantReadPrisma, readPool: tenantReadPool, tenantSlug }, async () => {
      const startedAt = Date.now();

      // ── Modalità FLOW: questo job è il PARENT della catena di step ─────────
      // I children hanno già eseguito l'intera pipeline (o si sono fermati per
      // needsReview): qui resta solo la finalize condivisa (output batch,
      // contatori, evento finale) — la stessa del percorso monolitico.
      if (flowParent) {
        log.info({ jobId: job.id, documentId, tenantSlug }, 'Flow parent: finalizing');
        const { status } = await finalizeDocumentJob(documentId);
        log.info({ jobId: job.id, documentId, durationMs: Date.now() - startedAt, status }, 'Pipeline finished');
        return;
      }

      // ── Modalità MONOLITE: pipeline intera in questo job ───────────────────
      log.info({ jobId: job.id, documentId, tenantSlug }, 'Processing job started');
      try {
        const emitStep = makeQueueEmitStep(documentId);
        await runFullPipeline(documentId, { ...(opts || {}), emitStep });
        const { status } = await finalizeDocumentJob(documentId);
        log.info({ jobId: job.id, documentId, durationMs: Date.now() - startedAt, status }, 'Pipeline finished');
      } catch (err) {
        // Stop richiesto dall'utente: NON è un fallimento → niente FAILED, niente retry.
        if (err?.cancelled) {
          log.info({ documentId, jobId: job.id }, 'Pipeline cancellata dall\'utente');
          await cancelFinalize(documentId);
          return;
        }
        log.error({ err: err.message, documentId, jobId: job.id }, 'Document processing failed');
        await failureFinalize(documentId);
        throw err; // fail job → BullMQ retries
      }
    });
  }, {
    connection,
    concurrency: parseInt(process.env.QUEUE_CONCURRENCY) || 3 // 3 files allowed in parallel default
  });

  worker.on('failed', (job, err) => {
    log.warn({ jobId: job?.id, err: err.message }, 'Job failed');
  });

  return worker;
}
