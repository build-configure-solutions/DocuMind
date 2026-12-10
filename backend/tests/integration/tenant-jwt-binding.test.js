import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import jwt from 'jsonwebtoken';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { generateToken } from '../../src/middleware/auth.js';
import request from 'supertest';
import { app } from '../../src/index.js';
import { v4 as uuidv4 } from 'uuid';
import { dropSchema } from '../helpers/dropSchema.js';

/**
 * Dimostra che un token valido emesso per il Tenant A NON può essere usato per
 * accedere ai dati del Tenant B cambiando l'header x-tenant-slug (Fix #1).
 * Prima del fix questa richiesta restituiva 200 con i documenti del Tenant B.
 */
describe('Cross-tenant JWT binding (Fix #1)', () => {
  let slugA, slugB, prismaA, prismaB;
  let adminA, adminB, tokenAdminA;
  let confidentialDocB;

  beforeAll(async () => {
    const rand = uuidv4().substring(0, 8);
    slugA = `test_bind_a_${rand}`;
    slugB = `test_bind_b_${rand}`;

    await systemPrisma.tenant.create({ data: { nome: 'Bind A', slug: slugA, dbSchema: slugA, isActive: true } });
    await systemPrisma.tenant.create({ data: { nome: 'Bind B', slug: slugB, dbSchema: slugB, isActive: true } });
    await tenantManager.createTenantSchema(slugA, slugA);
    await tenantManager.createTenantSchema(slugB, slugB);

    prismaA = (await tenantManager.getTenantClient(slugA)).prisma;
    prismaB = (await tenantManager.getTenantClient(slugB)).prisma;

    adminA = await prismaA.user.create({
      data: { username: `admin_a_${rand}`, displayName: 'Admin A', role: 'ADMIN', canViewAllDocuments: true },
    });
    adminB = await prismaB.user.create({
      data: { username: `admin_b_${rand}`, displayName: 'Admin B', role: 'ADMIN', canViewAllDocuments: true },
    });

    // Token legittimo dell'admin del Tenant A (come lo emette authService.login)
    tokenAdminA = generateToken({ ...adminA, tenantSlug: slugA });

    // Documento riservato che vive SOLO nel Tenant B
    confidentialDocB = await prismaB.document.create({
      data: {
        filename: 'segreto.pdf',
        originalName: 'Documento_Riservato_B.pdf',
        mimeType: 'application/pdf',
        fileSize: 4096,
        filePath: '/tmp/segreto.pdf',
        isDigital: true,
        status: 'COMPLETED',
        uploadedById: adminB.id,
      },
    });
  }, 60000);

  afterAll(async () => {
    if (prismaA) { await dropSchema(prismaA, slugA); await prismaA.$disconnect(); }
    if (prismaB) { await dropSchema(prismaB, slugB); await prismaB.$disconnect(); }
    await systemPrisma.tenant.deleteMany({ where: { slug: { in: [slugA, slugB] } } });
    await systemPrisma.$disconnect();
  });

  it('il token del Tenant A funziona sul Tenant A (sanity)', async () => {
    const res = await request(app)
      .get('/api/documents')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .set('x-tenant-slug', slugA);

    expect(res.status).toBe(200);
    // Il Tenant A non contiene il documento riservato di B
    const ids = (res.body.documents || []).map((d) => d.id);
    expect(ids).not.toContain(confidentialDocB.id);
  });

  it('il token del Tenant A NON può leggere i documenti del Tenant B (403)', async () => {
    const res = await request(app)
      .get('/api/documents')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .set('x-tenant-slug', slugB);

    expect(res.status).toBe(403);
    // E soprattutto: nessun dato del Tenant B nel corpo della risposta
    expect(JSON.stringify(res.body)).not.toContain('Documento_Riservato_B.pdf');
  });

  it('un token legacy senza claim tenantSlug viene rifiutato con 401 (re-login)', async () => {
    const legacyToken = jwt.sign(
      { userId: adminA.id, username: adminA.username, role: 'ADMIN' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const res = await request(app)
      .get('/api/documents')
      .set('Authorization', `Bearer ${legacyToken}`)
      .set('x-tenant-slug', slugA);

    expect(res.status).toBe(401);
  });
});
