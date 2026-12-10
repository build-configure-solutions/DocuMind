import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { generateToken } from '../../src/middleware/auth.js';
import request from 'supertest';
import { app } from '../../src/index.js'; // Assuming express app is exported
import { v4 as uuidv4 } from 'uuid';
import { dropSchema } from '../helpers/dropSchema.js';

describe('RBAC & Document Visibility Integration Tests', () => {
  let tenantSlug;
  let tPrisma;
  let userA, userB, adminC;
  let tokenA, tokenA_Global, tokenB, tokenAdmin;
  let docA, docB;

  beforeAll(async () => {
    // 1. Create a dynamic tenant for this test
    const rand = uuidv4().substring(0, 8);
    tenantSlug = `test_rbac_${rand}`;
    const dbSchema = tenantSlug;

    await systemPrisma.tenant.create({
      data: {
        nome: `Test RBAC Tenant ${rand}`,
        slug: tenantSlug,
        dbSchema,
        isActive: true,
      },
    });

    await tenantManager.createTenantSchema(tenantSlug, dbSchema);

    // Get the tenant-specific Prisma Client
    const clients = await tenantManager.getTenantClient(tenantSlug);
    tPrisma = clients.prisma;

    // 2. Create mock users
    userA = await tPrisma.user.create({
      data: { username: `usera_${rand}`, displayName: 'User A', role: 'USER', canViewAllDocuments: false }
    });
    userB = await tPrisma.user.create({
      data: { username: `userb_${rand}`, displayName: 'User B', role: 'USER', canViewAllDocuments: false }
    });
    adminC = await tPrisma.user.create({
      data: { username: `admin_${rand}`, displayName: 'Admin C', role: 'ADMIN', canViewAllDocuments: true }
    });

    // Generate tokens (mimicking authService behavior)
    tokenA = generateToken({ ...userA, tenantSlug });
    tokenB = generateToken({ ...userB, tenantSlug });
    tokenAdmin = generateToken({ ...adminC, tenantSlug });

    // 3. Create mock documents manually
    docA = await tPrisma.document.create({
      data: {
        filename: 'fileA.pdf',
        originalName: 'File_A_User.pdf',
        mimeType: 'application/pdf',
        fileSize: 1000,
        filePath: '/tmp/fileA.pdf',
        isDigital: true,
        status: 'COMPLETED',
        uploadedById: userA.id,
      }
    });

    docB = await tPrisma.document.create({
      data: {
        filename: 'fileB.pdf',
        originalName: 'File_B_Confidential.pdf',
        mimeType: 'application/pdf',
        fileSize: 2000,
        filePath: '/tmp/fileB.pdf',
        isDigital: true,
        status: 'COMPLETED',
        uploadedById: userB.id,
      }
    });
  }, 30000); // Give it time to provision schema

  afterAll(async () => {
    if (tPrisma) {
      await dropSchema(tPrisma, tenantSlug);
      await tPrisma.$disconnect();
    }
    await systemPrisma.tenant.deleteMany({ where: { slug: tenantSlug } });
    await systemPrisma.$disconnect();
  });

  describe('Document Visibility (GET /api/documents)', () => {
    it('USER without global read (User A) should only see their own document', async () => {
      const res = await request(app)
        .get('/api/documents')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('x-tenant-slug', tenantSlug);

      expect(res.status).toBe(200);
      expect(res.body.documents.length).toBe(1);
      expect(res.body.documents[0].id).toBe(docA.id);
      expect(res.body.documents[0].originalName).toBe('File_A_User.pdf');
    });

    it('USER without global read (User A) cannot FETCH direct document ID of somebody else', async () => {
      const res = await request(app)
        .get(`/api/documents/${docB.id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .set('x-tenant-slug', tenantSlug);

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/Accesso negato/);
    });

    it('ADMIN should see all documents in the tenant', async () => {
      const res = await request(app)
        .get('/api/documents')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .set('x-tenant-slug', tenantSlug);

      expect(res.status).toBe(200);
      expect(res.body.documents.length).toBe(2);
    });

    it('USER with canViewAllDocuments=true should see all documents', async () => {
      // Admin modifies User A
      await tPrisma.user.update({
        where: { id: userA.id },
        data: { canViewAllDocuments: true }
      });
      // Need a fresh token for User A
      const updatedUserA = await tPrisma.user.findUnique({ where: { id: userA.id } });
      tokenA_Global = generateToken({ ...updatedUserA, tenantSlug });

      const res = await request(app)
        .get('/api/documents')
        .set('Authorization', `Bearer ${tokenA_Global}`)
        .set('x-tenant-slug', tenantSlug);

      expect(res.status).toBe(200);
      expect(res.body.documents.length).toBe(2);
    });
  });

  describe('Catalog Assignment (PUT /api/catalog/documents/:id/assign)', () => {
    it('Simple USER can assign a document to the catalog now', async () => {
      // First create a department
      const dipartimento = await tPrisma.dipartimento.create({
        data: { codice: `DIP_${Date.now()}`, nome: 'Finanze' }
      });

      // User A assigns their document (downgrade test from reviewerOrAdmin to authenticate)
      const res = await request(app)
        .put(`/api/catalog/documents/${docA.id}/assign`)
        .set('Authorization', `Bearer ${tokenA}`) // standard user token
        .set('x-tenant-slug', tenantSlug)
        .send({ dipartimentoId: dipartimento.id });

      expect(res.status).toBe(200);
      expect(res.body.dipartimentoId).toBe(dipartimento.id);
    });
  });
});
