import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import { app } from '../../src/index.js';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { generateToken } from '../../src/middleware/auth.js';
import { dropSchema } from '../helpers/dropSchema.js';

/**
 * SCALE-5a (v1.2) — POST /api/documents/bulk-export ora streama l'array JSON a blocchi
 * sugli id invece di caricare tutti i documenti (con rawText pesante) in memoria.
 * Verifichiamo array JSON valido, tutti gli id presenti su più batch, e dedup.
 */
describe('SCALE-5a — bulk-export streaming JSON a blocchi', () => {
  let tenantSlug, token, prisma;
  const rand = uuidv4().substring(0, 8);
  const docIds = [];

  beforeAll(async () => {
    tenantSlug = `test_bulk_${rand}`;
    await systemPrisma.tenant.create({ data: { nome: `Bulk ${rand}`, slug: tenantSlug, dbSchema: tenantSlug, isActive: true } });
    await tenantManager.createTenantSchema(tenantSlug, tenantSlug);
    ({ prisma } = await tenantManager.getTenantClient(tenantSlug));

    const user = await prisma.user.create({ data: { username: `bulk_${rand}`, displayName: 'Bulk', role: 'ADMIN' } });
    token = generateToken({ ...user, tenantSlug });

    const data = [];
    for (let i = 0; i < 5; i++) {
      const id = uuidv4();
      docIds.push(id);
      data.push({
        id,
        filename: `f${i}.pdf`,
        originalName: `doc${i}.pdf`,
        mimeType: 'application/pdf',
        fileSize: 100 + i,
        filePath: `/tmp/f${i}.pdf`,
        uploadedById: user.id,
        status: 'COMPLETED',
        rawText: `OCR text ${i}`,
        extractedFields: { n: i },
      });
    }
    await prisma.document.createMany({ data });
    process.env.EXPORT_BATCH_SIZE = '2'; // 5 id / batch 2 = 3 batch
  }, 90000);

  afterAll(async () => {
    delete process.env.EXPORT_BATCH_SIZE;
    await dropSchema(systemPrisma, tenantSlug);
    await systemPrisma.tenant.delete({ where: { slug: tenantSlug } }).catch(() => {});
    await systemPrisma.$disconnect().catch(() => {});
  });

  it('streama un array JSON valido con tutti gli id, su più batch', async () => {
    const res = await request(app)
      .post('/api/documents/bulk-export')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug)
      .send({ ids: docIds });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);

    const arr = Array.isArray(res.body) ? res.body : JSON.parse(res.text);
    expect(Array.isArray(arr)).toBe(true);
    expect(arr).toHaveLength(5);
    expect(arr.map((x) => x.id).sort()).toEqual([...docIds].sort());

    const sample = arr.find((x) => x.id === docIds[0]);
    expect(sample.data).toHaveProperty('ocr_result');
    expect(sample.data).toHaveProperty('final_extraction');
  });

  it('deduplica gli id ripetuti (un elemento per id)', async () => {
    const res = await request(app)
      .post('/api/documents/bulk-export')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug)
      .send({ ids: [docIds[0], docIds[0], docIds[1]] });

    expect(res.status).toBe(200);
    const arr = Array.isArray(res.body) ? res.body : JSON.parse(res.text);
    expect(arr).toHaveLength(2);
  });

  it('ids vuoto → 400', async () => {
    const res = await request(app)
      .post('/api/documents/bulk-export')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug)
      .send({ ids: [] });
    expect(res.status).toBe(400);
  });
});
