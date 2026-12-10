/**
 * Redesign 4.0 — Fase 5: RBAC own-uploads + Cestino (soft-delete, restore, purge) e
 * Fase 1: categorie dinamiche del banco. Integration (Postgres + tenant dinamico).
 */
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { generateToken } from '../../src/middleware/auth.js';
import request from 'supertest';
import { app } from '../../src/index.js';
import { v4 as uuidv4 } from 'uuid';
import { dropSchema } from '../helpers/dropSchema.js';

describe('Cestino & RBAC own-uploads (4.0 Fase 5)', () => {
  let tenantSlug, tPrisma;
  let userA, userB, admin;
  let tokenA, tokenB, tokenAdmin;
  let docA, docB, docA2;

  const api = (method, url, token) =>
    request(app)[method](url).set('Authorization', `Bearer ${token}`).set('x-tenant-slug', tenantSlug);

  const mkDoc = (name, uploadedById, extra = {}) => tPrisma.document.create({
    data: {
      filename: `${name}.pdf`, originalName: `${name}.pdf`, mimeType: 'application/pdf',
      fileSize: 1000, filePath: `/tmp/${name}.pdf`, isDigital: true, status: 'COMPLETED',
      uploadedById, ...extra,
    },
  });

  beforeAll(async () => {
    const rand = uuidv4().substring(0, 8);
    tenantSlug = `test_trash_${rand}`;
    await systemPrisma.tenant.create({
      data: { nome: `Test Trash ${rand}`, slug: tenantSlug, dbSchema: tenantSlug, isActive: true },
    });
    await tenantManager.createTenantSchema(tenantSlug, tenantSlug);
    tPrisma = (await tenantManager.getTenantClient(tenantSlug)).prisma;

    userA = await tPrisma.user.create({ data: { username: `ua_${rand}`, displayName: 'A', role: 'USER', canViewAllDocuments: false } });
    userB = await tPrisma.user.create({ data: { username: `ub_${rand}`, displayName: 'B', role: 'USER', canViewAllDocuments: false } });
    admin = await tPrisma.user.create({ data: { username: `ad_${rand}`, displayName: 'Admin', role: 'ADMIN', canViewAllDocuments: true } });
    tokenA = generateToken({ ...userA, tenantSlug });
    tokenB = generateToken({ ...userB, tenantSlug });
    tokenAdmin = generateToken({ ...admin, tenantSlug });

    docA = await mkDoc('a1', userA.id, { finalCategory: 'durc' });
    docA2 = await mkDoc('a2', userA.id, { finalCategory: 'dgue' });
    docB = await mkDoc('b1', userB.id, { finalCategory: 'fattura' });
  }, 60000);

  afterAll(async () => {
    if (tPrisma) {
      await dropSchema(tPrisma, tenantSlug);
      await tPrisma.$disconnect();
    }
    await systemPrisma.tenant.deleteMany({ where: { slug: tenantSlug } });
    await systemPrisma.$disconnect();
  });

  it('categorie dinamiche: USER vede solo quelle dei propri upload, ADMIN tutte', async () => {
    const resA = await api('get', '/api/documents/categories', tokenA);
    expect(resA.status).toBe(200);
    const catsA = JSON.stringify(resA.body);
    expect(catsA).toContain('durc');
    expect(catsA).toContain('dgue');
    expect(catsA).not.toContain('fattura');

    const resAdmin = await api('get', '/api/documents/categories', tokenAdmin);
    expect(resAdmin.status).toBe(200);
    expect(JSON.stringify(resAdmin.body)).toContain('fattura');
  });

  it('USER non può eliminare il documento di un altro utente', async () => {
    const res = await api('delete', `/api/documents/${docB.id}`, tokenA);
    expect(res.status).toBe(403);
  });

  it('USER elimina (soft) il proprio documento → finisce nel Cestino', async () => {
    const res = await api('delete', `/api/documents/${docA.id}`, tokenA);
    expect(res.status).toBe(200);
    expect(res.body.softDeleted).toBe(true);

    const row = await tPrisma.document.findFirst({ where: { id: docA.id, deletedAt: { not: null } } });
    expect(row).not.toBeNull();
    expect(row.deletedById).toBe(userA.id);

    const list = await api('get', '/api/documents', tokenA);
    expect(list.body.documents.map(d => d.id)).not.toContain(docA.id);
  });

  it('Cestino: USER vede solo i propri, ADMIN tutti', async () => {
    await api('delete', `/api/documents/${docB.id}`, tokenB).expect(200);

    const trashA = await api('get', '/api/documents/trash', tokenA);
    expect(trashA.status).toBe(200);
    const idsA = JSON.stringify(trashA.body);
    expect(idsA).toContain(docA.id);
    expect(idsA).not.toContain(docB.id);

    const trashAdmin = await api('get', '/api/documents/trash', tokenAdmin);
    const idsAdmin = JSON.stringify(trashAdmin.body);
    expect(idsAdmin).toContain(docA.id);
    expect(idsAdmin).toContain(docB.id);
  });

  it('USER non può ripristinare il documento di un altro utente', async () => {
    const res = await api('post', `/api/documents/${docB.id}/restore`, tokenA);
    expect(res.status).toBe(403);
  });

  it('USER ripristina il proprio documento dal Cestino', async () => {
    const res = await api('post', `/api/documents/${docA.id}/restore`, tokenA);
    expect(res.status).toBe(200);
    const row = await tPrisma.document.findUnique({ where: { id: docA.id } });
    expect(row.deletedAt).toBeNull();
  });

  it('restore di un documento non nel Cestino → 404', async () => {
    const res = await api('post', `/api/documents/${docA2.id}/restore`, tokenA);
    expect(res.status).toBe(404);
  });

  it('eliminazione definitiva (purge) vietata a USER, consentita ad ADMIN', async () => {
    const asUser = await api('delete', `/api/documents/${docB.id}/purge`, tokenB);
    expect(asUser.status).toBe(403);

    const asAdmin = await api('delete', `/api/documents/${docB.id}/purge`, tokenAdmin);
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.purged).toBe(true);
    const gone = await tPrisma.document.findFirst({ where: { id: docB.id, deletedAt: { not: null } } });
    expect(gone).toBeNull();
  });

  it('svuota Cestino solo ADMIN', async () => {
    await api('delete', `/api/documents/${docA2.id}`, tokenA).expect(200);
    const asUser = await api('post', '/api/documents/trash/empty', tokenA);
    expect(asUser.status).toBe(403);
    const asAdmin = await api('post', '/api/documents/trash/empty', tokenAdmin);
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.count).toBeGreaterThanOrEqual(1);
  });
});
