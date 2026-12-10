/**
 * GOLDEN-MASTER della pipeline monolitica (§C BACKLOG_SCALABILITY).
 *
 * Fotografa il comportamento OSSERVABILE di runFullPipeline con provider LLM ed
 * embedding deterministici (MockLLMProvider + EMBEDDING_MOCK): sequenza eventi
 * emitStep, transizioni di stato del documento, ProcessingLog, CostRecord,
 * template generato, chunk creati. Il refactor SCALE-3b (pipeline-as-flow) DEVE
 * riprodurre esattamente questa baseline: il test resta invariato, prima e dopo.
 *
 * Richiede: Postgres con pgvector (DATABASE_URL). Redis NON serve (il worker
 * BullMQ non è coinvolto: si invoca l'orchestratore direttamente) ma il modulo
 * quotaEnforcer può aprire una connessione lazy → eseguire con --forceExit.
 *
 * Rigenerare la baseline (SOLO quando un cambio di comportamento è INTENZIONALE):
 *   UPDATE_GOLDEN=1 npm run test:integration:ci -- tests/integration/pipeline-golden.test.js
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { tenantContext } from '../../src/context.js';
import { runFullPipeline } from '../../src/services/pipelineOrchestrator.js';
import { dropSchema } from '../helpers/dropSchema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_PDF = path.join(__dirname, '..', 'fixtures', 'golden-fattura.pdf');
const GOLDEN_FILE = path.join(__dirname, '..', 'fixtures', 'pipeline-golden.json');

// Embedding deterministici (vettori derivati dall'hash del testo, no rete)
process.env.EMBEDDING_MOCK = 'true';
delete process.env.EMBEDDING_DISABLED; // lo step embedding deve risultare 'completed'

// ── Normalizzazione: rimuove il volatile, conserva il comportamento ──────────

const VOLATILE_KEY = /(^id$|Id$|^createdAt$|^updatedAt$|At$|^duration$|^durations?$|^processingTime$|^latencyMs$|^responseTime$|^timestamp$)/;

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').substring(0, 16);

/**
 * Normalizza ricorsivamente un valore per il confronto golden:
 * - chiavi volatili (id/uuid, date, durate) → rimosse
 * - stringhe lunghe (testi estratti/prompt) → impronta sha256 troncata
 * - numeri float → arrotondati a 6 decimali (stabilità FP cross-platform)
 */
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
    // path assoluti (filePath della fixture) → solo basename
    if (/^[A-Za-z]:\\|^\//.test(value)) return `<path>/${path.basename(value)}`;
    return value;
  }
  if (typeof value === 'number' && !Number.isInteger(value)) {
    return Math.round(value * 1e6) / 1e6;
  }
  return value;
}

describe('Pipeline golden-master (monolite, provider mock)', () => {
  let tenant, client, pool, user, doc;
  const events = [];

  beforeAll(async () => {
    const suffix = uuidv4().substring(0, 8);
    tenant = await systemPrisma.tenant.create({
      data: {
        slug: `golden-${suffix}`,
        nome: 'Golden Master Tenant',
        dbSchema: `tenant_golden_${suffix}`,
      },
    });
    await tenantManager.createTenantSchema(tenant.slug, tenant.dbSchema);
    const res = await tenantManager.getTenantClient(tenant.slug);
    client = res.prisma;
    pool = res.pool;

    user = await client.user.create({
      data: { username: 'golden-user', displayName: 'Golden User', role: 'ADMIN' },
    });

    doc = await client.document.create({
      data: {
        filename: 'golden-fattura.pdf',
        originalName: 'golden-fattura.pdf',
        mimeType: 'application/pdf',
        fileSize: fs.statSync(FIXTURE_PDF).size,
        filePath: FIXTURE_PDF,
        uploadedById: user.id,
      },
    });
  }, 120000);

  afterAll(async () => {
    if (tenant) {
      await dropSchema(systemPrisma, tenant.dbSchema);
      await systemPrisma.tenant.delete({ where: { id: tenant.id } });
    }
    if (client) await client.$disconnect();
    await systemPrisma.$disconnect();
  });

  it('riproduce esattamente la baseline registrata', async () => {
    const emitStep = (step, status, data = {}) => {
      const { progress, needsReview, reason, error } = data;
      events.push({
        step,
        status,
        ...(progress !== undefined ? { progress } : {}),
        ...(needsReview !== undefined ? { needsReview } : {}),
        ...(reason !== undefined ? { reason } : {}),
        ...(error !== undefined ? { error } : {}),
      });
    };

    // Esecuzione nel contesto tenant (stesso meccanismo del worker BullMQ)
    const result = await tenantContext.run(
      { prisma: client, pool, tenantSlug: tenant.slug },
      () => runFullPipeline(doc.id, { provider: 'mock', emitStep }),
    );

    // ── Stato osservabile post-pipeline ──────────────────────────────────────
    const finalDoc = await client.document.findUnique({ where: { id: doc.id } });
    const logs = await client.processingLog.findMany({
      where: { documentId: doc.id },
      orderBy: { createdAt: 'asc' },
    });
    const costs = await client.costRecord.findMany({
      where: { documentId: doc.id },
      orderBy: { createdAt: 'asc' },
    });
    const template = finalDoc.templateId
      ? await client.documentTemplate.findUnique({ where: { id: finalDoc.templateId } })
      : null;
    const chunkCount = await client.documentChunk.count({ where: { documentId: doc.id } });

    const actual = {
      pipelineResult: normalize({
        needsReview: result.needsReview,
        classificationCategory: result.classification?.category,
        classificationConfidence: result.classification?.confidence,
        recommendation: result.analysis?.recommendation?.primaryRoute,
      }),
      events: normalize(events),
      document: normalize({
        status: finalDoc.status,
        routingMethod: finalDoc.routingMethod,
        isDigital: finalDoc.isDigital,
        pageCount: finalDoc.pageCount,
        qualityScore: finalDoc.qualityScore,
        complexityLevel: finalDoc.complexityLevel,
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
      // Ordinati per (createdAt, step, status): il tiebreak rende stabile
      // l'ordinamento anche con timestamp identici al millisecondo
      processingLogs: normalize(
        logs
          .map((l) => ({ step: l.step, status: l.status, details: l.details, _t: l.createdAt.getTime() }))
          .sort((a, b) => a._t - b._t || a.step.localeCompare(b.step) || a.status.localeCompare(b.status))
          .map(({ _t, ...rest }) => rest),
      ),
      costRecords: normalize(
        costs.map((c) => ({
          operation: c.operation,
          provider: c.provider,
          model: c.model,
          inputTokens: c.inputTokens,
          outputTokens: c.outputTokens,
          totalCost: c.totalCost,
        })),
      ),
      template: normalize(
        template && {
          name: template.name,
          category: template.category,
          isAutoGenerated: template.isAutoGenerated,
          version: template.version,
          fieldCount: template.extractionSchema?.fields?.length ?? 0,
          rulesCount: Array.isArray(template.validationRules) ? template.validationRules.length : 0,
        },
      ),
      chunkCount,
    };

    if (process.env.UPDATE_GOLDEN === '1') {
      fs.writeFileSync(GOLDEN_FILE, JSON.stringify(actual, null, 2) + '\n');
      console.warn(`[golden] Baseline RIGENERATA in ${GOLDEN_FILE} — verifica il diff prima di committare.`);
      return;
    }

    expect(fs.existsSync(GOLDEN_FILE)).toBe(true);
    const golden = JSON.parse(fs.readFileSync(GOLDEN_FILE, 'utf-8'));
    expect(actual).toEqual(golden);
  }, 120000);
});
