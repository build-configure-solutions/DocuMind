/**
 * Integration tests — GET /api/catalog/tree (plan 1.1)
 *
 * Verifica:
 * 1. okCount e koCount corretti per dipartimento e progetto
 * 2. Documenti BATCH_ANOMALY conteggiati in koCount
 * 3. Documenti non-BATCH_ANOMALY conteggiati in okCount
 * 4. Nodo senza documenti → okCount=0, koCount=0
 * 5. unassignedKO e unassignedOK calcolati correttamente
 */

import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import { app } from '../../src/index.js';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { generateToken } from '../../src/middleware/auth.js';
import { dropSchema } from '../helpers/dropSchema.js';

describe('GET /api/catalog/tree — okCount / koCount', () => {
  let tenantSlug;
  let tPrisma;
  let token;
  let dept, proj;
  let adminUser;
  let fascicoloId;

  beforeAll(async () => {
    const rand = uuidv4().substring(0, 8);
    tenantSlug = `test_catalog_${rand}`;

    await systemPrisma.tenant.create({
      data: { nome: `Test Catalog ${rand}`, slug: tenantSlug, dbSchema: tenantSlug, isActive: true },
    });

    await tenantManager.createTenantSchema(tenantSlug, tenantSlug);
    const { prisma } = await tenantManager.getTenantClient(tenantSlug);
    tPrisma = prisma;

    adminUser = await tPrisma.user.create({
      data: { username: `admin_${rand}`, displayName: 'Admin', role: 'ADMIN' },
    });
    token = generateToken({ ...adminUser, tenantSlug });

    // Struttura catalogo: 1 dipartimento → 1 progetto
    dept = await tPrisma.dipartimento.create({
      data: { codice: `DEPT-${rand}`, nome: 'Dipartimento Test' },
    });
    proj = await tPrisma.progetto.create({
      data: { codice: `PROJ-${rand}`, nome: 'Progetto Test', dipartimentoId: dept.id },
    });

    // Documento OK (UNDER_EVALUATION) nel dipartimento/progetto
    await tPrisma.document.create({
      data: {
        filename: 'ok1.pdf', originalName: 'ok1.pdf', mimeType: 'application/pdf',
        fileSize: 100, filePath: '/tmp/ok1.pdf', status: 'COMPLETED',
        reviewStatus: 'UNDER_EVALUATION',
        dipartimentoId: dept.id, progettoId: proj.id,
        uploadedById: adminUser.id,
      },
    });

    // Documento KO (BATCH_ANOMALY) nel dipartimento/progetto
    await tPrisma.document.create({
      data: {
        filename: 'ko1.pdf', originalName: 'ko1.pdf', mimeType: 'application/pdf',
        fileSize: 100, filePath: '/tmp/ko1.pdf', status: 'COMPLETED',
        reviewStatus: 'BATCH_ANOMALY',
        dipartimentoId: dept.id, progettoId: proj.id,
        uploadedById: adminUser.id,
      },
    });

    // Documento nel Cestino nello stesso dipartimento/progetto: NON deve essere contato
    await tPrisma.document.create({
      data: {
        filename: 'trashed.pdf', originalName: 'trashed.pdf', mimeType: 'application/pdf',
        fileSize: 100, filePath: '/tmp/trashed.pdf', status: 'COMPLETED',
        reviewStatus: 'UNDER_EVALUATION', deletedAt: new Date(),
        dipartimentoId: dept.id, progettoId: proj.id,
        uploadedById: adminUser.id,
      },
    });

    // Documento non assegnato BATCH_ANOMALY
    await tPrisma.document.create({
      data: {
        filename: 'unassigned_ko.pdf', originalName: 'unassigned_ko.pdf',
        mimeType: 'application/pdf', fileSize: 100, filePath: '/tmp/unassigned_ko.pdf',
        status: 'COMPLETED', reviewStatus: 'BATCH_ANOMALY',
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

  it('risponde 200 con la struttura tree', async () => {
    const res = await request(app)
      .get('/api/catalog/tree')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('tree');
    expect(res.body).toHaveProperty('unassignedCount');
  });

  it('dipartimento ha okCount=1 e koCount=1', async () => {
    const res = await request(app)
      .get('/api/catalog/tree')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    const deptNode = res.body.tree.find(d => d.id === dept.id);
    expect(deptNode).toBeDefined();
    expect(deptNode.okCount).toBe(1);
    expect(deptNode.koCount).toBe(1);
  });

  it('progetto ha okCount=1 e koCount=1', async () => {
    const res = await request(app)
      .get('/api/catalog/tree')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    const deptNode = res.body.tree.find(d => d.id === dept.id);
    const projNode = deptNode.progetti.find(p => p.id === proj.id);
    expect(projNode).toBeDefined();
    expect(projNode.okCount).toBe(1);
    expect(projNode.koCount).toBe(1);
  });

  it('unassignedKO=1 e unassignedOK=0', async () => {
    const res = await request(app)
      .get('/api/catalog/tree')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    expect(res.body.unassignedKO).toBe(1);
    expect(res.body.unassignedOK).toBe(0);
  });

  it('nodo senza documenti → okCount=0 e koCount=0', async () => {
    const rand2 = uuidv4().substring(0, 8);
    await tPrisma.dipartimento.create({
      data: { codice: `EMPTY-${rand2}`, nome: 'Dipartimento Vuoto' },
    });

    const res = await request(app)
      .get('/api/catalog/tree')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);

    const empty = res.body.tree.find(d => d.nome === 'Dipartimento Vuoto');
    expect(empty).toBeDefined();
    expect(empty.okCount).toBe(0);
    expect(empty.koCount).toBe(0);
  });

  it('crea un fascicolo con template attesi e lo restituisce nella lista del progetto', async () => {
    const tpl = await tPrisma.documentTemplate.create({
      data: { name: 'Tpl Fascicolo', category: 'fattura', extractionSchema: {}, validationRules: {}, promptTemplate: 'x' },
    });
    const created = await request(app)
      .post('/api/catalog/fascicoli')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug)
      .send({ codice: 'FASC-1', nome: 'Liquidazione SAL 3', progettoId: proj.id, templateIds: [tpl.id] });
    expect(created.status).toBe(201);
    expect(created.body.templates).toHaveLength(1);
    fascicoloId = created.body.id;

    const list = await request(app)
      .get(`/api/catalog/progetti/${proj.id}/fascicoli`)
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);
    expect(list.status).toBe(200);
    expect(list.body.find(f => f.id === fascicoloId)).toBeDefined();
  });

  it('assegna un documento al fascicolo derivando progetto e dipartimento', async () => {
    const doc = await tPrisma.document.create({
      data: {
        filename: 'fasc.pdf', originalName: 'fasc.pdf', mimeType: 'application/pdf',
        fileSize: 1, filePath: '/tmp/fasc.pdf', status: 'COMPLETED', reviewStatus: 'UNDER_EVALUATION',
        uploadedById: adminUser.id,
      },
    });
    const res = await request(app)
      .put(`/api/catalog/documents/${doc.id}/assign`)
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug)
      .send({ fascicoloId });
    expect(res.status).toBe(200);
    expect(res.body.fascicoloId).toBe(fascicoloId);
    expect(res.body.progettoId).toBe(proj.id);
    expect(res.body.dipartimentoId).toBe(dept.id);
  });

  it('il tree include il fascicolo sotto il progetto con okCount=1', async () => {
    const res = await request(app)
      .get('/api/catalog/tree')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);
    const projNode = res.body.tree.find(d => d.id === dept.id).progetti.find(p => p.id === proj.id);
    expect(Array.isArray(projNode.fascicoli)).toBe(true);
    const fNode = projNode.fascicoli.find(f => f.id === fascicoloId);
    expect(fNode).toBeDefined();
    expect(fNode.okCount).toBe(1);
  });
  it('documenti solo nel Cestino: contatore 0 e DELETE spiega il motivo', async () => {
    const rand3 = uuidv4().substring(0, 8);
    const d2 = await tPrisma.dipartimento.create({ data: { codice: `TRASH-${rand3}`, nome: 'Dipartimento Cestino' } });
    await tPrisma.document.create({
      data: {
        filename: 't2.pdf', originalName: 't2.pdf', mimeType: 'application/pdf',
        fileSize: 1, filePath: '/tmp/t2.pdf', status: 'COMPLETED', deletedAt: new Date(),
        dipartimentoId: d2.id, uploadedById: adminUser.id,
      },
    });

    const tree = await request(app)
      .get('/api/catalog/tree')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);
    const node = tree.body.tree.find(d => d.id === d2.id);
    expect(node._count.documents).toBe(0);
    expect(node.okCount).toBe(0);

    const del = await request(app)
      .delete(`/api/catalog/dipartimenti/${d2.id}`)
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug);
    expect(del.status).toBe(400);
    expect(del.body.error).toMatch(/Cestino/);
  });
});
