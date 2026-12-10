/**
 * Compliance multi-tipologia (2.1): un controllo con `categories` si applica SOLO ai
 * documenti di quelle tipologie; `categories` vuoto = tutte (globale).
 * Richiede: Postgres con pgvector (DATABASE_URL). Redis non serve.
 */
import { v4 as uuidv4 } from 'uuid';

const { systemPrisma, prisma } = await import('../../src/config/database.js');
const { tenantManager } = await import('../../src/services/tenantManager.js');
const { tenantContext } = await import('../../src/context.js');
const { runComplianceChecks } = await import('../../src/services/complianceService.js');
import { dropSchema } from '../helpers/dropSchema.js';

let tenant;
let ctx;

async function makeDoc(userId, finalCategory, fields) {
  return prisma.document.create({
    data: {
      filename: `f-${uuidv4().slice(0, 6)}.pdf`,
      originalName: 'doc.pdf',
      mimeType: 'application/pdf',
      fileSize: 1234,
      filePath: '/tmp/doc.pdf',
      uploadedById: userId,
      status: 'COMPLETED',
      finalCategory,
      extractedFields: fields,
    },
  });
}

beforeAll(async () => {
  const s = uuidv4().substring(0, 8);
  tenant = await systemPrisma.tenant.create({
    data: { slug: `cc-${s}`, nome: 'Compliance Cat', dbSchema: `tenant_cc_${s}` },
  });
  await tenantManager.createTenantSchema(tenant.slug, tenant.dbSchema);
  ctx = await tenantManager.getTenantClient(tenant.slug);
}, 120000);

afterAll(async () => {
  if (tenant) {
    await dropSchema(systemPrisma, tenant.dbSchema);
    await systemPrisma.tenant.delete({ where: { id: tenant.id } }).catch(() => {});
  }
  await systemPrisma.$disconnect();
});

test('controllo categories=[fattura] scatta solo sulle fatture; globale su tutti', async () => {
  await tenantContext.run({ ...ctx, tenantSlug: tenant.slug }, async () => {
    const user = await prisma.user.create({
      data: { username: `u-${uuidv4().slice(0, 6)}`, displayName: 'U', role: 'ADMIN' },
    });

    // Controllo specifico per "fattura" + controllo globale (tutte le tipologie)
    const specifico = await prisma.complianceControl.create({
      data: { name: 'Importo fattura', categories: ['fattura'], fieldPath: 'importo', operator: 'not_null', severity: 'error' },
    });
    const globale = await prisma.complianceControl.create({
      data: { name: 'Mittente presente', categories: [], fieldPath: 'mittente', operator: 'not_null', severity: 'warning' },
    });

    const docFattura   = await makeDoc(user.id, 'fattura',   { importo: 100, mittente: 'ACME' });
    const docContratto = await makeDoc(user.id, 'contratto', { importo: 200, mittente: 'ACME' });

    const resFattura   = await runComplianceChecks(docFattura.id);
    const resContratto = await runComplianceChecks(docContratto.id);

    // La fattura è valutata da ENTRAMBI i controlli (specifico fattura + globale)
    const idsFattura = resFattura.map(r => r.controlId).sort();
    expect(idsFattura).toEqual([specifico.id, globale.id].sort());

    // Il contratto è valutato SOLO dal controllo globale (non da quello fattura)
    const idsContratto = resContratto.map(r => r.controlId);
    expect(idsContratto).toEqual([globale.id]);
  });
});

test('controllo su più tipologie (fattura + nota_credito) copre entrambe, esclude le altre', async () => {
  await tenantContext.run({ ...ctx, tenantSlug: tenant.slug }, async () => {
    const user = await prisma.user.create({
      data: { username: `u-${uuidv4().slice(0, 6)}`, displayName: 'U2', role: 'ADMIN' },
    });
    const multi = await prisma.complianceControl.create({
      data: { name: 'Totale doc fiscali', categories: ['fattura', 'nota_credito'], fieldPath: 'totale', operator: 'not_null' },
    });

    const dF = await makeDoc(user.id, 'fattura', { totale: 1 });
    const dN = await makeDoc(user.id, 'nota_credito', { totale: 2 });
    const dC = await makeDoc(user.id, 'contratto', { totale: 3 });

    expect((await runComplianceChecks(dF.id)).some(r => r.controlId === multi.id)).toBe(true);
    expect((await runComplianceChecks(dN.id)).some(r => r.controlId === multi.id)).toBe(true);
    expect((await runComplianceChecks(dC.id)).some(r => r.controlId === multi.id)).toBe(false);
  });
});
