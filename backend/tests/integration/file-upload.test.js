import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { writeFileSync, unlinkSync, mkdirSync } from 'fs';
import { app } from '../../src/index.js';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { generateToken } from '../../src/middleware/auth.js';
import { dropSchema } from '../helpers/dropSchema.js';

describe('File Upload — MIME validation e limiti', () => {
  let tenantSlug;
  let token;
  const rand = uuidv4().substring(0, 8);
  const tmpDir = path.resolve('tests/tmp');

  beforeAll(async () => {
    tenantSlug = `test_upload_${rand}`;
    await systemPrisma.tenant.create({
      data: { nome: `Upload Test ${rand}`, slug: tenantSlug, dbSchema: tenantSlug, isActive: true },
    });
    await tenantManager.createTenantSchema(tenantSlug, tenantSlug);
    const { prisma } = await tenantManager.getTenantClient(tenantSlug);

    const user = await prisma.user.create({
      data: { username: `uploader_${rand}`, displayName: 'Uploader', role: 'USER' },
    });
    token = generateToken({ ...user, tenantSlug });

    mkdirSync(tmpDir, { recursive: true });
  }, 60000);

  afterAll(async () => {
    await dropSchema(systemPrisma, tenantSlug);
    await systemPrisma.tenant.delete({ where: { slug: tenantSlug } });
    await systemPrisma.$disconnect();
    // Rimuovi file temporanei
    try { unlinkSync(path.join(tmpDir, 'test.exe')); } catch {}
    try { unlinkSync(path.join(tmpDir, 'test.pdf')); } catch {}
  });

  it('upload con MIME non consentito (.exe) → 400', async () => {
    const filePath = path.join(tmpDir, 'test.exe');
    writeFileSync(filePath, Buffer.from('MZ fake exe content'));

    const res = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug)
      .attach('files', filePath, { contentType: 'application/octet-stream', filename: 'test.exe' });

    expect(res.status).toBe(400);
  });

  it('upload senza token → 401', async () => {
    const filePath = path.join(tmpDir, 'test.pdf');
    writeFileSync(filePath, Buffer.from('%PDF-1.4 fake pdf'));

    const res = await request(app)
      .post('/api/documents/upload')
      .set('x-tenant-slug', tenantSlug)
      .attach('files', filePath, { contentType: 'application/pdf', filename: 'test.pdf' });

    expect(res.status).toBe(401);
  });

  it('upload senza file allegato → 400', async () => {
    const res = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${token}`)
      .set('x-tenant-slug', tenantSlug)
      .set('Content-Type', 'multipart/form-data');

    expect([400, 422]).toContain(res.status);
  });
});
