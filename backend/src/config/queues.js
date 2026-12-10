import { Queue, Worker, FlowProducer } from 'bullmq';
import Redis from 'ioredis';
import { prisma } from './database.js';
import { tenantContext } from '../context.js';
import { tenantManager } from '../services/tenantManager.js';
import { steps } from '../pipeline/steps/index.js';
import { makeQueueEmitStep, failureFinalize } from './queueShared.js';
import { isCancelRequested, markCancelled } from '../pipeline/cancellation.js';
import { isForensicBlocking } from '../services/forensic/forensicService.js';
import { getLogger } from './logger.js';

/**
 * queues.js — SCALE-3b: pipeline-as-flow (code per-stadio BullMQ).
 *
 * La pipeline-per-documento diventa un FLOW: un job per step, su code separate
 * per RISORSA, così la concorrenza si dimensiona dove serve e un retry ripaga
 * solo lo step fallito (non l'intera pipeline → niente ri-spesa OCR/LLM):
 *
 *   pipeline-ocr    (CPU: quality_analysis, text_extraction/OCR)
 *   pipeline-llm    (rate-limited dal provider: classification, template,
 *                    extraction, validation)
 *   pipeline-embed  (rate embeddings: chunking + embedding)
 *
 * Topologia BullMQ: catena ANNIDATA con parent 'process-document' sulla coda
 * storica document-processing — i children (step) girano dal più profondo
 * (quality_analysis) in su; il parent esegue SOLO la finalize condivisa
 * (output batch, contatori, evento finale), così la logica batch resta dov'era.
 *
 * Ordine degli step (identico al monolite, golden-master come guardiano):
 *   quality_analysis → text_extraction → classification → template →
 *   embedding → extraction → validation
 *
 * Lo stop per revisione umana (needsReview) NON è un errore: gli step a valle
 * della classification si accorgono dello stato REVIEWING e diventano no-op
 * silenziosi (nessun evento), il parent finalizza con pipelineCompleted=false —
 * come nel monolite. Con extractionStrategy FORCED si prosegue comunque.
 *
 * Tuning (env):
 *   PIPELINE_OCR_CONCURRENCY   (default 2)
 *   PIPELINE_LLM_CONCURRENCY   (default 2)
 *   PIPELINE_EMBED_CONCURRENCY (default 2)
 *   PIPELINE_LLM_RPM           (opzionale: limiter max job/minuto sulla coda llm)
 *   PIPELINE_STEP_ATTEMPTS     (default 3, backoff esponenziale 5s)
 */

const log = getLogger('queues');

export const STAGE_QUEUE_NAMES = {
  ocr: 'pipeline-ocr',
  llm: 'pipeline-llm',
  embed: 'pipeline-embed',
};

/** step key → coda di stadio */
export const STEP_STAGE = {
  quality_analysis: 'ocr',
  text_extraction: 'ocr',
  classification: 'llm',
  template: 'llm',
  embedding: 'embed',
  extraction: 'llm',
  validation: 'llm',
};

/** Ordine canonico della catena (il primo è il più profondo nel flow). */
export const STEP_ORDER = [
  'quality_analysis',
  'text_extraction',
  'classification',
  'template',
  'embedding',
  'extraction',
  'validation',
];

function makeConnection() {
  return process.env.REDIS_URL
    ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null })
    : new Redis({
        host: process.env.REDIS_HOST || 'redis',
        port: process.env.REDIS_PORT || 6379,
        maxRetriesPerRequest: null,
      });
}

function intEnv(name, def) {
  const v = parseInt(process.env[name], 10);
  return Number.isFinite(v) && v > 0 ? v : def;
}

// FlowProducer lazy: creato solo se/quando si accoda in modalità flow
let flowProducer = null;
function getFlowProducer() {
  if (!flowProducer) flowProducer = new FlowProducer({ connection: makeConnection() });
  return flowProducer;
}

/**
 * Accoda il flow per-stadio di un documento. Parent 'process-document'
 * (finalize) sulla coda document-processing + catena annidata di step.
 */
export async function enqueueDocumentFlow(documentId, opts = {}, priority = 5, tenantSlug) {
  const attempts = intEnv('PIPELINE_STEP_ATTEMPTS', 3);
  const stepJobOpts = {
    attempts,
    backoff: { type: 'exponential', delay: 5000 },
    // Un step esaurito fa fallire il parent (che NON viene processato):
    // la failure-finalize la fa lo stage worker all'ultimo tentativo.
    failParentOnFailure: true,
  };

  // Catena annidata: il primo step della pipeline è il nodo più profondo.
  let child = null;
  for (const stepKey of STEP_ORDER) {
    child = {
      name: stepKey,
      queueName: STAGE_QUEUE_NAMES[STEP_STAGE[stepKey]],
      data: { documentId, opts, tenantSlug },
      opts: stepJobOpts,
      ...(child ? { children: [child] } : {}),
    };
  }

  const flow = await getFlowProducer().add({
    name: 'process-document',
    queueName: 'document-processing',
    data: { documentId, opts, tenantSlug, flowParent: true },
    opts: { priority, attempts: 1 },
    children: [child],
  });

  log.info({ documentId, tenantSlug, flowId: flow.job.id }, 'Document flow enqueued');
  return flow;
}

/**
 * Processore di un singolo step: contesto tenant + guard needsReview +
 * emitStep condiviso + passaggio del risultato allo step successivo
 * (children values del parent).
 */
async function processStepJob(job) {
  const { documentId, opts, tenantSlug } = job.data;
  if (!tenantSlug) throw new Error(`No tenantSlug for step ${job.name} of document ${documentId}`);

  const stepModule = steps[job.name];
  if (!stepModule) throw new Error(`Unknown pipeline step: ${job.name}`);

  const { prisma: tenantPrisma, pool: tenantPool, readPrisma: tenantReadPrisma, readPool: tenantReadPool } = await tenantManager.getTenantClient(tenantSlug);

  return tenantContext.run({ prisma: tenantPrisma, pool: tenantPool, readPrisma: tenantReadPrisma, readPool: tenantReadPool, tenantSlug }, async () => {
    // Guard cancellazione: stop richiesto dall'utente → marca CANCELLED e no-op
    // (niente throw: evita retry e failure-finalize). Gli step a valle no-op a loro volta.
    if (await isCancelRequested(documentId)) {
      await markCancelled(documentId);
      try { await makeQueueEmitStep(documentId)('cancelled', 'cancelled', {}); } catch { /* noop */ }
      return { halted: 'cancelled' };
    }

    // Guard needsReview: dopo lo stop in classification (status REVIEWING e
    // strategia non FORCED) gli step a valle sono no-op SILENZIOSI, come nel
    // monolite dove semplicemente non venivano eseguiti.
    const downstreamOfClassify = !['quality_analysis', 'text_extraction', 'classification'].includes(job.name);
    if (downstreamOfClassify) {
      const doc = await tenantPrisma.document.findUnique({
        where: { id: documentId },
        select: { status: true, forensicStatus: true },
      });
      if (doc?.status === 'REVIEWING' && opts?.extractionStrategy !== 'FORCED') {
        log.info({ documentId, step: job.name }, 'Pipeline in revisione umana — step saltato (no-op)');
        return { halted: 'needsReview' };
      }
      // Gate forense (firma obbligatoria per categoria): NON aggirabile da FORCED.
      if (isForensicBlocking(doc?.forensicStatus)) {
        log.info({ documentId, step: job.name, forensicStatus: doc.forensicStatus }, 'Pipeline bloccata dal forense — step saltato (no-op)');
        return { halted: 'forensicBlocked' };
      }
    }

    const emitStep = makeQueueEmitStep(documentId);

    // Risultato dello step precedente (children values del job corrente)
    const childValues = await job.getChildrenValues();
    const prev = Object.values(childValues)[0] || {};

    const stepOpts = { ...(opts || {}) };
    if (job.name === 'template') stepOpts.applyForcedTemplate = true; // parità col full pipeline

    const result = await stepModule.run({
      documentId,
      opts: stepOpts,
      emitStep,
      recommendation: prev.recommendation,
    });

    // Ritorno SLIM (finisce in Redis): solo ciò che serve allo step successivo
    if (job.name === 'quality_analysis') {
      return { recommendation: result?.analysis?.recommendation || null };
    }
    if (job.name === 'classification') {
      return { needsReview: result?.needsReview === true };
    }
    return {};
  });
}

/**
 * Avvia i worker per-stadio (ruolo `worker`, PIPELINE_MODE=flow).
 * Concorrenza per coda + limiter opzionale sulla coda LLM (RPM).
 */
export function startStageWorkers() {
  const attempts = intEnv('PIPELINE_STEP_ATTEMPTS', 3);
  const workers = [];

  const stageConfig = {
    ocr: { concurrency: intEnv('PIPELINE_OCR_CONCURRENCY', 2) },
    llm: {
      concurrency: intEnv('PIPELINE_LLM_CONCURRENCY', 2),
      ...(intEnv('PIPELINE_LLM_RPM', 0) > 0
        ? { limiter: { max: intEnv('PIPELINE_LLM_RPM', 0), duration: 60_000 } }
        : {}),
    },
    embed: { concurrency: intEnv('PIPELINE_EMBED_CONCURRENCY', 2) },
  };

  for (const [stage, queueName] of Object.entries(STAGE_QUEUE_NAMES)) {
    const worker = new Worker(queueName, processStepJob, {
      connection: makeConnection(),
      ...stageConfig[stage],
    });

    worker.on('failed', async (job, err) => {
      log.warn({ jobId: job?.id, step: job?.name, err: err.message, attemptsMade: job?.attemptsMade }, 'Step job failed');
      // Ultimo tentativo esaurito → finalize di fallimento (evento FAILED +
      // contatore batch), come il catch del worker monolitico. Il parent
      // fallisce via failParentOnFailure senza essere processato.
      if (job && job.attemptsMade >= (job.opts?.attempts ?? attempts)) {
        try {
          const { documentId, tenantSlug } = job.data;
          const { prisma: tenantPrisma, pool: tenantPool, readPrisma: tenantReadPrisma, readPool: tenantReadPool } = await tenantManager.getTenantClient(tenantSlug);
          await tenantContext.run({ prisma: tenantPrisma, pool: tenantPool, readPrisma: tenantReadPrisma, readPool: tenantReadPool, tenantSlug }, () => failureFinalize(documentId));
        } catch (e) {
          log.error({ err: e.message, jobId: job?.id }, 'Failure finalize failed');
        }
      }
    });

    workers.push(worker);
    log.info({ queueName, ...stageConfig[stage] }, 'Stage worker started');
  }

  return workers;
}

// Esposte per osservabilità/metrics (profondità coda per stadio)
export function getStageQueues() {
  const connection = makeConnection();
  return Object.values(STAGE_QUEUE_NAMES).map((name) => new Queue(name, { connection }));
}
