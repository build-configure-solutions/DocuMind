import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { tenantContext } from '../../src/context.js';
import { getSimulationBaseline } from '../../src/services/costSimulator.js';
import { v4 as uuidv4 } from 'uuid';
import { dropSchema } from '../helpers/dropSchema.js';

/**
 * Simulazione costi — consumi medi per documento ricavati dallo storico (CostRecord).
 */
describe('getSimulationBaseline', () => {
  let tenant, client, pool;

  beforeAll(async () => {
    const id = uuidv4().substring(0, 8);
    tenant = await systemPrisma.tenant.create({
      data: { slug: `test-costsim-${id}`, nome: 'Test Cost Sim', dbSchema: `tenant_test_costsim_${id}` },
    });
    await tenantManager.createTenantSchema(tenant.slug, tenant.dbSchema);
    const res = await tenantManager.getTenantClient(tenant.slug);
    client = res.prisma;
    pool = res.pool;

    const now = new Date();
    const old = new Date(Date.now() - 200 * 24 * 60 * 60 * 1000);
    const rec = (documentId, operation, inputTokens, outputTokens, extra = {}) => ({
      documentId, operation, provider: operation === 'ocr' ? 'azure_di' : 'claude',
      model: operation === 'ocr' ? 'default' : 'claude-sonnet-4-6', inputTokens, outputTokens, totalCost: 0.01, createdAt: now, ...extra,
    });
    await client.costRecord.createMany({
      data: [
        // 2 documenti elaborati; D1 con OCR (4 pagine) e estrazione ritentata 2 volte
        rec('D1', 'ocr', 4, 0),
        rec('D1', 'classification', 1000, 100),
        rec('D1', 'extraction', 2000, 400),
        rec('D1', 'extraction', 2000, 400),
        rec('D2', 'classification', 3000, 300),
        rec('D2', 'extraction', 4000, 800),
        rec('D2', 'validation', 1500, 500),
        rec('OLD', 'classification', 99999, 99999, { createdAt: old }), // fuori finestra
      ],
    });
  }, 120000);

  afterAll(async () => {
    if (tenant) {
      await dropSchema(systemPrisma, tenant.dbSchema);
      await systemPrisma.tenant.delete({ where: { id: tenant.id } }).catch(() => {});
    }
    if (client) await client.$disconnect().catch(() => {});
    if (pool) await pool.end().catch(() => {});
    await systemPrisma.$disconnect().catch(() => {});
  });

  it('medie per documento, incidenza delle fasi, OCR e modello proposto', async () => {
    const b = await tenantContext.run(
      { prisma: client, pool, tenantSlug: tenant.slug },
      () => getSimulationBaseline(90),
    );
    expect(b.documents).toBe(2);

    const ph = Object.fromEntries(b.phases.map((p) => [p.operation, p]));
    expect(ph.classification).toMatchObject({ inputTokens: 2000, outputTokens: 200, share: 1, source: 'history' });
    // extraction: D1 = 4000/800 (due esecuzioni), D2 = 4000/800 → media 4000/800
    expect(ph.extraction).toMatchObject({ inputTokens: 4000, outputTokens: 800, share: 1 });
    expect(ph.validation).toMatchObject({ inputTokens: 1500, outputTokens: 500, share: 0.5 });
    expect(ph.template_generation.source).toBe('default');

    expect(b.ocr).toMatchObject({ documents: 1, share: 0.5, pagesPerDocument: 4, engine: 'azure_di_read', source: 'history' });
    expect(b.suggestedModel).toBe('claude-sonnet-4-6');
  });
});
