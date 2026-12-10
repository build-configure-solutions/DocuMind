import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import { app } from '../../src/index.js';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { dropSchema } from '../helpers/dropSchema.js';

describe('Password Reset Flow', () => {
  let tenantSlug;
  let tPrisma;
  const rand = uuidv4().substring(0, 8);
  const username = `resetuser_${rand}`;
  const email = `${username}@test.com`;

  beforeAll(async () => {
    tenantSlug = `test_reset_${rand}`;
    await systemPrisma.tenant.create({
      data: { nome: `Reset Test ${rand}`, slug: tenantSlug, dbSchema: tenantSlug, isActive: true },
    });
    await tenantManager.createTenantSchema(tenantSlug, tenantSlug);
    const { prisma } = await tenantManager.getTenantClient(tenantSlug);
    tPrisma = prisma;

    // bcrypt hash di "oldPassword1" — cost 10 per velocità nei test
    const { default: bcrypt } = await import('bcryptjs');
    const hash = await bcrypt.hash('oldPassword1', 10);
    await tPrisma.user.create({
      data: { username, displayName: 'Reset User', email, passwordHash: hash, role: 'USER' },
    });
  }, 60000);

  afterAll(async () => {
    await dropSchema(systemPrisma, tenantSlug);
    await systemPrisma.tenant.delete({ where: { slug: tenantSlug } });
    if (tPrisma) await tPrisma.$disconnect();
    await systemPrisma.$disconnect();
  });

  it('POST /api/auth/request-reset — restituisce devToken in NODE_ENV=test', async () => {
    const res = await request(app)
      .post('/api/auth/request-reset')
      .set('x-tenant-slug', tenantSlug)
      .send({ username });

    expect(res.status).toBe(200);
    expect(res.body.sent).toBe(true);
    // In test/dev il token viene restituito nella risposta
    expect(res.body.devToken).toBeDefined();
    expect(typeof res.body.devToken).toBe('string');
    expect(res.body.devToken.length).toBeGreaterThan(10);
  });

  it('POST /api/auth/reset-password — aggiorna la password con token valido', async () => {
    // 1. Richiedi il token
    const resetRes = await request(app)
      .post('/api/auth/request-reset')
      .set('x-tenant-slug', tenantSlug)
      .send({ username });

    const token = resetRes.body.devToken;
    expect(token).toBeDefined();

    // 2. Reimposta la password
    const res = await request(app)
      .post('/api/auth/reset-password')
      .set('x-tenant-slug', tenantSlug)
      .send({ token, newPassword: 'newSecurePass99' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    // 3. Login con la nuova password deve funzionare
    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('x-tenant-slug', tenantSlug)
      .send({ username, password: 'newSecurePass99' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeDefined();
  });

  it('POST /api/auth/reset-password — token già usato → 400', async () => {
    const resetRes = await request(app)
      .post('/api/auth/request-reset')
      .set('x-tenant-slug', tenantSlug)
      .send({ username });

    const token = resetRes.body.devToken;

    // Primo uso — ok
    await request(app)
      .post('/api/auth/reset-password')
      .set('x-tenant-slug', tenantSlug)
      .send({ token, newPassword: 'anotherPass123' });

    // Secondo uso — stesso token → 400
    const res = await request(app)
      .post('/api/auth/reset-password')
      .set('x-tenant-slug', tenantSlug)
      .send({ token, newPassword: 'yetAnotherPass456' });

    expect(res.status).toBe(400);
  });

  it('POST /api/auth/reset-password — password troppo corta → 400', async () => {
    const resetRes = await request(app)
      .post('/api/auth/request-reset')
      .set('x-tenant-slug', tenantSlug)
      .send({ username });

    const res = await request(app)
      .post('/api/auth/reset-password')
      .set('x-tenant-slug', tenantSlug)
      .send({ token: resetRes.body.devToken, newPassword: 'abc' });

    expect(res.status).toBe(400);
  });

  it('POST /api/auth/request-reset — utente sconosciuto → 200 silenzioso (no enum)', async () => {
    const res = await request(app)
      .post('/api/auth/request-reset')
      .set('x-tenant-slug', tenantSlug)
      .send({ username: 'utente_che_non_esiste' });

    // Non deve rivelare se l'utente esiste o meno
    expect(res.status).toBe(200);
    expect(res.body.sent).toBe(true);
    expect(res.body.devToken).toBeUndefined();
  });
});
