import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import { app } from '../../src/index.js';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { generateToken } from '../../src/middleware/auth.js';
import { dropSchema } from '../helpers/dropSchema.js';

/**
 * SCALE-5a (v1.2) — GET /api/documents/export-csv ora streama a cursore invece di
 * caricare tutti i documenti in memoria. Verifichiamo che il loop a batch produca
 * tutte le righe senza duplicati né salti (regressione di paginazione a cursore).
 */
describe('SCALE-5a — export-csv streaming a cursore', () => {
  let tenantSlug, token, templateId, prisma;
  const rand = uuidv4().substring(0, 8);
  const docIds = [];

  beforeAll(async () => {
    tenantSlug = `test_export_${rand}`;
    await systemPrisma.tenant.create({ data: { nome: `Export ${rand}`, slug: tenantSlug, dbSchema: tenantSlug, isActive: true } });
    await tenantManager.createTenantSchema(tenantSlug, tenantSlug);
    ({ prisma } = await tenantManager.getTenantClient(tenantSlug));

    const user = await prisma.user.create({ data: { username: `exp_${rand}`, displayName: 'Exporter', role: 'USER' } });
    token = generateToken({ ...user, tenantSlug });

    const template = await prisma.documentTemplate.create({
      data: {
        name: `Fatture ${rand}`,
        category: 'finance',
        extractionSchema: { fields: [
          { name: 'importo', type: 'number', description: 'Importo' },
          { name: 'fornitore', type: 'string', description: 'Fornitore' },
        ] },
        validationRules: {},
        promptTemplate: '',
      },
    });
    templateId = template.id;

    // 5 documenti COMPLETED, valori distinti + createdAt decrescente
    const base = Date.now();
    const data = [];
    for (let i = 0; i < 5; i++) {
      const id = uuidv4();
      docIds.push(id);
      data.push({
        id,
        filename: `f${i}.pdf`,
        originalName: `doc${i}.pdf`,
        mimeType: 'application/pdf',
        fileSize: 1000 + i,
        filePath: `/tmp/f${i}.pdf`,
        uploadedById: user.id,
        status: 'COMPLETED',
        templateId,
        extractedFields: { importo: i * 10, fornitore: `F${i}` },
        createdAt: new Date(base - i * 60000),
      });
    }
    await prisma.document.createMany({ data });

    // Forza più batch per esercitare il loop a cursore (5 doc / batch 2 = 3 batch)
    process.env.EXPORT_BATCH_SIZE = '2';
  }, 90000);

  afterAll(async () => {
    delete process.env.EXPORT_BATCH_SIZE;
    await dropSchema(systemPrisma, tenantSlug);
    await systemPrisma.tenant.delete({ where: { slug: tenantSlug } }).catch(() => {});
    await systemPrisma.$disconnect().catch(() => {});
  });

  it('streama tutte le righe su più batch senza duplicati né salti', async () => {
    const res = await request(app)
      .get(`/api/documents/export-csv?templateId=${templateId}`)
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);

    const lines = res.text.trim().split('\n');
    expect(lines).toHaveLength(6); // header + 5 righe dati
    expect(lines[0]).toMatch(/_id/);
    expect(lines[0]).toMatch(/importo/);
    expect(lines[0]).toMatch(/fornitore/);

    // Ogni doc id compare ESATTAMENTE una volta (no duplicati/salti tra i batch)
    for (const id of docIds) {
      const occurrences = res.text.split(id).length - 1;
      expect(occurrences).toBe(1);
    }
    expect(res.text).toMatch(/F3/); // un valore estratto noto è presente
  });

  it('template senza documenti → nessuna riga dati (solo header, nessun crash)', async () => {
    const empty = await prisma.documentTemplate.create({
      data: { name: `Vuoto ${rand}`, category: 'x', extractionSchema: { fields: [{ name: 'a', type: 'string' }] }, validationRules: {}, promptTemplate: '' },
    });
    const res = await request(app)
      .get(`/api/documents/export-csv?templateId=${empty.id}`)
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    expect(res.status).toBe(200);
    const lines = res.text.trim().split('\n').filter(Boolean);
    expect(lines.length).toBeLessThanOrEqual(1); // al massimo la riga di header, zero dati
    for (const id of docIds) expect(res.text).not.toMatch(id);
  });
});
