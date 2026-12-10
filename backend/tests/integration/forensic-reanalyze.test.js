/**
 * POST /api/forensic/:id/reanalyze — rianalisi forense di un documento già caricato (ADMIN).
 * Integration (Postgres + tenant dinamico + file PDF sintetico su disco).
 */
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { generateToken } from '../../src/middleware/auth.js';
import request from 'supertest';
import { app } from '../../src/index.js';
import { v4 as uuidv4 } from 'uuid';
import { dropSchema } from '../helpers/dropSchema.js';

const rev = (producer, modDate) =>
  `1 0 obj << /Producer (${producer}) /ModDate (D:${modDate}) >> endobj\nstartxref\n0\n%%EOF\n`;

describe('Rianalisi forense (POST /api/forensic/:id/reanalyze)', () => {
  let tenantSlug, tPrisma, admin, user, tokenAdmin, tokenUser, doc, pdfPath;

  const api = (token) => request(app).post(`/api/forensic/${doc.id}/reanalyze`)
    .set('Authorization', `Bearer ${token}`).set('x-tenant-slug', tenantSlug);

  beforeAll(async () => {
    const rand = uuidv4().substring(0, 8);
    tenantSlug = `test_freana_${rand}`;
    await systemPrisma.tenant.create({
      data: { nome: `Test Forense ${rand}`, slug: tenantSlug, dbSchema: tenantSlug, isActive: true,
        metadata: { forensic: { enabled: true } } },
    });
    await tenantManager.createTenantSchema(tenantSlug, tenantSlug);
    tPrisma = (await tenantManager.getTenantClient(tenantSlug)).prisma;

    admin = await tPrisma.user.create({ data: { username: `ad_${rand}`, displayName: 'Admin', role: 'ADMIN', canViewAllDocuments: true } });
    user = await tPrisma.user.create({ data: { username: `us_${rand}`, displayName: 'User', role: 'USER', canViewAllDocuments: false } });
    tokenAdmin = generateToken({ ...admin, tenantSlug });
    tokenUser = generateToken({ ...user, tenantSlug });

    // PDF alterato: tre revisioni salvate con software diversi (ReportLab → Foxit → iLovePDF)
    pdfPath = path.join(os.tmpdir(), `freana-${rand}.pdf`);
    fs.writeFileSync(pdfPath, '%PDF-1.4\n' + rev('ReportLab PDF Library', '20260910110000')
      + rev('Foxit PDF Editor 13\\0560', '20261002093000') + rev('iLovePDF', '20261118231500'), 'latin1');

    // Documento caricato PRIMA del fix: esito salvato CLEAN
    doc = await tPrisma.document.create({
      data: { filename: 'alterato.pdf', originalName: 'alterato.pdf', mimeType: 'application/pdf', fileSize: 500,
        filePath: pdfPath, isDigital: true, status: 'UPLOADED', uploadedById: user.id,
        forensicStatus: 'CLEAN', forensicReport: { type: 'pdf', findings: [] } },
    });
  }, 60000);

  afterAll(async () => {
    try { fs.unlinkSync(pdfPath); } catch { /* noop */ }
    if (tPrisma) {
      await dropSchema(tPrisma, tenantSlug);
      await tPrisma.$disconnect();
    }
    await systemPrisma.tenant.deleteMany({ where: { slug: tenantSlug } });
    await systemPrisma.$disconnect();
  });

  it('USER non può rianalizzare (403)', async () => {
    const res = await api(tokenUser);
    expect(res.status).toBe(403);
  });

  it('ADMIN rianalizza: CLEAN → WARNING con i nuovi controlli sulle revisioni', async () => {
    const res = await api(tokenAdmin);
    expect(res.status).toBe(200);
    expect(res.body.prevStatus).toBe('CLEAN');
    expect(res.body.forensicStatus).toBe('WARNING');
    expect(res.body.resumed).toBe(false);
    const codes = res.body.forensicReport.findings.map(f => f.code);
    expect(codes).toEqual(expect.arrayContaining(['producer_changed', 'edited_with_pdf_editor']));
    expect(res.body.forensicReport.reanalyzed).toMatchObject({ by: admin.id, prevStatus: 'CLEAN' });

    const row = await tPrisma.document.findUnique({ where: { id: doc.id } });
    expect(row.forensicStatus).toBe('WARNING');
  });

  it('documento inesistente → 404', async () => {
    const res = await request(app).post(`/api/forensic/${uuidv4()}/reanalyze`)
      .set('Authorization', `Bearer ${tokenAdmin}`).set('x-tenant-slug', tenantSlug);
    expect(res.status).toBe(404);
  });

  it('forense disattivato per il tenant → 409', async () => {
    await systemPrisma.tenant.update({ where: { slug: tenantSlug }, data: { metadata: { forensic: { enabled: false } } } });
    const res = await api(tokenAdmin);
    expect(res.status).toBe(409);
  });
});
