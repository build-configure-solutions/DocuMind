/**
 * Integration tests — GET /api/documents?reviewStatus=BATCH_ANOMALY (plan 1.1)
 *
 * Verifica:
 * 1. Filtro reviewStatus=BATCH_ANOMALY restituisce solo documenti anomali
 * 2. Senza filtro vengono restituiti tutti i documenti
 * 3. Filtro reviewStatus=APPROVED restituisce solo approvati
 * 4. Tab "Da Perfezionare": combinazione con altri filtri (dipartimentoId)
 */

import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import { app } from '../../src/index.js';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { generateToken } from '../../src/middleware/auth.js';
import { dropSchema } from '../helpers/dropSchema.js';

describe('GET /api/documents — filtro reviewStatus', () => {
  let tenantSlug;
  let tPrisma;
  let token;
  let adminUser;
  let dept;
  let docOK, docKO, docApproved;

  beforeAll(async () => {
    const rand = uuidv4().substring(0, 8);
    tenantSlug = `test_docs_filter_${rand}`;

    await systemPrisma.tenant.create({
      data: { nome: `Test Docs Filter ${rand}`, slug: tenantSlug, dbSchema: tenantSlug, isActive: true },
    });

    await tenantManager.createTenantSchema(tenantSlug, tenantSlug);
    const { prisma } = await tenantManager.getTenantClient(tenantSlug);
    tPrisma = prisma;

    adminUser = await tPrisma.user.create({
      data: { username: `admin_${rand}`, displayName: 'Admin', role: 'ADMIN' },
    });
    token = generateToken({ ...adminUser, tenantSlug });

    dept = await tPrisma.dipartimento.create({
      data: { codice: `DEPT-${rand}`, nome: 'Dipartimento Test' },
    });

    // 1 documento OK (UNDER_EVALUATION)
    docOK = await tPrisma.document.create({
      data: {
        filename: 'ok.pdf', originalName: 'Documento OK.pdf',
        mimeType: 'application/pdf', fileSize: 100, filePath: '/tmp/ok.pdf',
        status: 'COMPLETED', reviewStatus: 'UNDER_EVALUATION',
        dipartimentoId: dept.id, uploadedById: adminUser.id,
      },
    });

    // 1 documento KO (BATCH_ANOMALY)
    docKO = await tPrisma.document.create({
      data: {
        filename: 'ko.pdf', originalName: 'Documento KO.pdf',
        mimeType: 'application/pdf', fileSize: 100, filePath: '/tmp/ko.pdf',
        status: 'COMPLETED', reviewStatus: 'BATCH_ANOMALY',
        dipartimentoId: dept.id, uploadedById: adminUser.id,
      },
    });

    // 1 documento APPROVED (senza dipartimento)
    docApproved = await tPrisma.document.create({
      data: {
        filename: 'approved.pdf', originalName: 'Documento Approved.pdf',
        mimeType: 'application/pdf', fileSize: 100, filePath: '/tmp/approved.pdf',
        status: 'COMPLETED', reviewStatus: 'APPROVED',
        uploadedById: adminUser.id,
      },
    });
  }, 30000);

  afterAll(async () => {
    if (tPrisma) {
      await dropSchema(tPrisma, tenantSlug);
      await tPrisma.$disconnect();
    }
    await systemPrisma.tenant.deleteMany({ where: { slug: tenantSlug } });
    await systemPrisma.$disconnect();
  });

  it('senza filtro → restituisce tutti e 3 i documenti', async () => {
    const res = await request(app)
      .get('/api/documents')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(3);
  });

  it('reviewStatus=BATCH_ANOMALY → solo il documento KO', async () => {
    const res = await request(app)
      .get('/api/documents?reviewStatus=BATCH_ANOMALY')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.documents[0].id).toBe(docKO.id);
    expect(res.body.documents[0].reviewStatus).toBe('BATCH_ANOMALY');
  });

  it('reviewStatus=APPROVED → solo il documento approvato', async () => {
    const res = await request(app)
      .get('/api/documents?reviewStatus=APPROVED')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.documents[0].id).toBe(docApproved.id);
  });

  it('reviewStatus=UNDER_EVALUATION → solo il documento OK', async () => {
    const res = await request(app)
      .get('/api/documents?reviewStatus=UNDER_EVALUATION')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.documents[0].id).toBe(docOK.id);
  });

  it('reviewStatus=BATCH_ANOMALY + dipartimentoId → intersezione corretta', async () => {
    // docKO è nel dipartimento, docApproved no → deve tornare solo docKO
    const res = await request(app)
      .get(`/api/documents?reviewStatus=BATCH_ANOMALY&dipartimentoId=${dept.id}`)
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(1);
    expect(res.body.documents[0].id).toBe(docKO.id);
  });

  it('reviewStatus inesistente → array vuoto (nessun documento)', async () => {
    const res = await request(app)
      .get('/api/documents?reviewStatus=NONEXISTENT')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    // Prisma ignora valori enum non validi o restituisce 0 risultati
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(0);
  });
});
