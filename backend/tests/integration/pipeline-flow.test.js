/**
 * PARITÀ MONOLITE ↔ FLOW attraverso la CODA (SCALE-3b, §C).
 *
 * Esegue la stessa pipeline due volte ATTRAVERSO BullMQ (worker in-process):
 *   1. PIPELINE_MODE=monolith — job unico 'process-document' (storico)
 *   2. PIPELINE_MODE=flow     — catena di job per-step su code per-stadio
 * e asserisce che il comportamento osservabile sia IDENTICO: stato finale del
 * documento, campi estratti, log di servizio, CostRecord, eventi socket,
 * template e chunk.
 *
 * Note di determinismo: via coda l'emitStep è fire-and-forget (scrive il log
 * "specchio" dell'evento e poi emette): l'ordine RELATIVO dei log-specchio
 * rispetto ai log di servizio non è garantito (vale anche per il monolite
 * storico). Qui quindi: log di SERVIZIO confrontati in sequenza; eventi e
 * log-specchio confrontati come multiset con ordinamento canonico. L'ordine
 * stretto degli eventi è già blindato da pipeline-golden (invocazione diretta)
 * e realtime-events.
 *
 * Richiede: Postgres pgvector + Redis.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { dropSchema } from '../helpers/dropSchema.js';

process.env.REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
process.env.EMBEDDING_MOCK = 'true';
delete process.env.EMBEDDING_DISABLED;

const { systemPrisma } = await import('../../src/config/database.js');
const { tenantManager } = await import('../../src/services/tenantManager.js');
const { addDocumentToQueue, startQueueWorker, setQueueIO, documentQueue } = await import('../../src/config/queue.js');
const { startStageWorkers, getStageQueues } = await import('../../src/config/queues.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_PDF = path.join(__dirname, '..', 'fixtures', 'golden-fattura.pdf');

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').substring(0, 16);

/** Attesa a polling con timeout. */
function waitFor(cond, { timeoutMs = 90_000, intervalMs = 100 } = {}) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        if (await cond()) return resolve();
      } catch { /* riprova */ }
      if (Date.now() - start > timeoutMs) return reject(new Error('waitFor: timeout'));
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}

/**
 * Attende che un contatore smetta di crescere per `quietMs`: gli eventi di step sono
 * fire-and-forget (log su ProcessingLog → emit), quindi l'ultimo può arrivare qualche ms
 * DOPO l'evento finale della finalize. Senza questa attesa il conteggio era instabile (13/14).
 */
async function waitForStable(count, { quietMs = 500, timeoutMs = 10_000 } = {}) {
  const start = Date.now();
  let last = count();
  let since = Date.now();
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 50));
    const now = count();
    if (now !== last) { last = now; since = Date.now(); }
    else if (Date.now() - since >= quietMs) return;
  }
}

const VOLATILE_KEY = /(^id$|Id$|At$|^duration$|^processingTime$|^latencyMs$|^responseTime$|^timestamp$)/;
function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);
  if (value instanceof Date) return undefined;
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) {
      if (VOLATILE_KEY.test(key)) continue;
      const v = normalize(value[key]);
      if (v !== undefined) out[key] = v;
    }
    return out;
  }
  if (typeof value === 'string') {
    if (value.length > 120) return `sha256:${sha(value)}`;
    if (/^[A-Za-z]:\\|^\//.test(value)) return `<path>/${path.basename(value)}`;
    return value;
  }
  if (typeof value === 'number' && !Number.isInteger(value)) return Math.round(value * 1e6) / 1e6;
  return value;
}

const CANONICAL = ['quality_analysis', 'text_extraction', 'classification', 'template', 'embedding', 'extraction', 'validation'];
const stepIndex = (s) => { const i = CANONICAL.indexOf(s); return i === -1 ? 99 : i; };
const byCanonical = (a, b) =>
  stepIndex(a.step) - stepIndex(b.step) ||
  String(a.status).localeCompare(String(b.status)) ||
  JSON.stringify(a).localeCompare(JSON.stringify(b));

/** Esegue una pipeline completa via coda nella modalità indicata e fotografa il risultato. */
async function runViaQueue(mode) {
  process.env.PIPELINE_MODE = mode;

  // Tenant + dati freschi per la modalità
  const suffix = uuidv4().substring(0, 8);
  const tenant = await systemPrisma.tenant.create({
    data: { slug: `flow-${mode}-${suffix}`, nome: `Flow ${mode}`, dbSchema: `tenant_flow_${mode}_${suffix}` },
  });
  await tenantManager.createTenantSchema(tenant.slug, tenant.dbSchema);
  const { prisma: client } = await tenantManager.getTenantClient(tenant.slug);

  const user = await client.user.create({ data: { username: `flow-${mode}`, displayName: 'Flow User', role: 'ADMIN' } });
  const doc = await client.document.create({
    data: {
      filename: 'golden-fattura.pdf',
      originalName: 'golden-fattura.pdf',
      mimeType: 'application/pdf',
      fileSize: fs.statSync(FIXTURE_PDF).size,
      filePath: FIXTURE_PDF,
      uploadedById: user.id,
    },
  });

  // Collector degli eventi socket (stessa interfaccia di io/emitter)
  const stepEvents = [];
  const globalEvents = [];
  setQueueIO({
    to: () => ({ emit: (name, payload) => { if (name === 'pipeline-step-update') stepEvents.push(payload); } }),
    emit: (name, payload) => { if (name === 'global-document-update') globalEvents.push(payload); },
  });

  // Worker in-process per la modalità
  const workers = [startQueueWorker()];
  if (mode === 'flow') workers.push(...startStageWorkers());

  try {
    await addDocumentToQueue(doc.id, { provider: 'mock' }, 5, tenant.slug);

    // La finalize emette SEMPRE l'evento finale ricco (status COMPLETED/REVIEWING/...)
    await waitFor(() => globalEvents.some((g) => g.docId === doc.id && g.reviewStatus !== undefined));
    // Lascia arrivare gli eventi di step ancora in volo (emitStep è fire-and-forget)
    await waitForStable(() => stepEvents.length + globalEvents.length);

    const finalDoc = await client.document.findUnique({ where: { id: doc.id } });
    const logs = await client.processingLog.findMany({ where: { documentId: doc.id }, orderBy: { createdAt: 'asc' } });
    const costs = await client.costRecord.findMany({ where: { documentId: doc.id }, orderBy: { createdAt: 'asc' } });
    const template = finalDoc.templateId
      ? await client.documentTemplate.findUnique({ where: { id: finalDoc.templateId } })
      : null;
    const chunkCount = await client.documentChunk.count({ where: { documentId: doc.id } });

    // Log di servizio (sequenziali, deterministici) vs log-specchio degli
    // eventi (fire-and-forget): i secondi hanno `progress` nei details o
    // status 'running'.
    const isMirror = (l) => l.status === 'running' || (l.details && Object.prototype.hasOwnProperty.call(l.details, 'progress'));
    const serviceLogs = logs.filter((l) => !isMirror(l));
    const mirrorLogs = logs.filter(isMirror);

    return {
      document: normalize({
        status: finalDoc.status,
        routingMethod: finalDoc.routingMethod,
        autoCategory: finalDoc.autoCategory,
        autoConfidence: finalDoc.autoConfidence,
        finalCategory: finalDoc.finalCategory,
        lastExtractionStrategy: finalDoc.lastExtractionStrategy,
        validationStatus: finalDoc.validationStatus,
        tokenCount: finalDoc.tokenCount,
        hasTemplate: !!finalDoc.templateId,
        rawTextSha256: sha(finalDoc.rawText || ''),
        extractedFields: finalDoc.extractedFields,
        validationResults: finalDoc.validationResults,
      }),
      // Ordine canonico (passo della pipeline, stato, contenuto) e non per orario: due log dello
      // stesso passo scritti nello stesso millisecondo potevano uscire in ordine diverso tra
      // monolite e flow, facendo fallire il test a caso.
      serviceLogs: normalize(
        serviceLogs.map((l) => ({ step: l.step, status: l.status, details: l.details })).sort(byCanonical),
      ),
      mirrorLogs: normalize(
        mirrorLogs.map((l) => ({ step: l.step, status: l.status, details: l.details })).sort(byCanonical),
      ),
      stepEvents: normalize(
        stepEvents
          .map((e) => ({ step: e.step, status: e.status, ...(e.progress !== undefined ? { progress: e.progress } : {}), ...(e.needsReview !== undefined ? { needsReview: e.needsReview } : {}) }))
          .sort(byCanonical),
      ),
      costRecords: normalize(
        costs.map((c) => ({ operation: c.operation, provider: c.provider, model: c.model, inputTokens: c.inputTokens, outputTokens: c.outputTokens, totalCost: c.totalCost })),
      ),
      template: normalize(template && {
        name: template.name,
        category: template.category,
        isAutoGenerated: template.isAutoGenerated,
        version: template.version,
        fieldCount: template.extractionSchema?.fields?.length ?? 0,
      }),
      chunkCount,
      finalGlobalEvent: normalize(globalEvents.find((g) => g.docId === doc.id && g.reviewStatus !== undefined)),
    };
  } finally {
    for (const w of workers) await w.close().catch(() => {});
    await dropSchema(systemPrisma, tenant.dbSchema);
    await systemPrisma.tenant.delete({ where: { id: tenant.id } });
    await client.$disconnect();
  }
}

describe('Pipeline via coda: parità monolith ↔ flow (SCALE-3b)', () => {
  beforeAll(async () => {
    // Pulizia code da run precedenti (richiede nessun worker attivo)
    await documentQueue.obliterate({ force: true }).catch(() => {});
    for (const q of getStageQueues()) {
      await q.obliterate({ force: true }).catch(() => {});
      await q.close();
    }
  }, 60_000);

  afterAll(async () => {
    await documentQueue.close().catch(() => {});
    await systemPrisma.$disconnect();
  });

  it('il flow per-stadio produce ESATTAMENTE il comportamento del monolite', async () => {
    const monolith = await runViaQueue('monolith');
    const flow = await runViaQueue('flow');

    // Sanity: la pipeline è arrivata in fondo in entrambe le modalità
    expect(monolith.document.status).toBe('COMPLETED');
    expect(monolith.stepEvents.length).toBeGreaterThanOrEqual(14);

    expect(flow.document).toEqual(monolith.document);
    expect(flow.serviceLogs).toEqual(monolith.serviceLogs);
    expect(flow.mirrorLogs).toEqual(monolith.mirrorLogs);
    expect(flow.stepEvents).toEqual(monolith.stepEvents);
    expect(flow.costRecords).toEqual(monolith.costRecords);
    expect(flow.template).toEqual(monolith.template);
    expect(flow.chunkCount).toBe(monolith.chunkCount);
    expect(flow.finalGlobalEvent).toEqual(monolith.finalGlobalEvent);
  }, 240_000);
});
