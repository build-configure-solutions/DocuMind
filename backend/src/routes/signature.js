/**
 * routes/signature.js — firma digitale PAdES on-demand (NIS2 N+2).
 * Ruoli: ADMIN, REVIEWER. Firma avanzata via microservizio pyHanko (cert PKCS#12 dell'ente).
 */
import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { prisma } from '../config/database.js';
import { audit, AUDIT_ACTIONS } from '../services/auditService.js';
import { signPdf, signConfig } from '../services/forensic/signatureClient.js';
import { getStorageProvider } from '../services/storage/index.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('signatureRoute');
const router = Router();

const verifierUrl = () => process.env.SIGNATURE_VERIFIER_URL;

// GET /api/signature/config — stato della firma (cert configurato lato microservizio?)
router.get('/config', authenticate, async (req, res, next) => {
  try {
    res.json(await signConfig({ url: verifierUrl() }));
  } catch (err) { next(err); }
});

// POST /api/signature/documents/:id/sign — firma PAdES del documento (ADMIN/REVIEWER)
router.post('/documents/:id/sign', authenticate, requireRole('ADMIN', 'REVIEWER'), async (req, res, next) => {
  try {
    const url = verifierUrl();
    if (!url) return res.status(503).json({ error: 'Servizio di firma non configurato (SIGNATURE_VERIFIER_URL)' });
    const { reason, location } = req.body || {};

    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { id: true, originalName: true, mimeType: true, filePath: true, blobUrl: true, signedBlobUrl: true },
    });
    if (!doc) return res.status(404).json({ error: 'Documento non trovato' });
    if (doc.mimeType !== 'application/pdf') return res.status(400).json({ error: 'Solo i PDF sono firmabili (PAdES)' });
    if (doc.signedBlobUrl) return res.status(409).json({ error: 'Documento già firmato' });

    const provider = getStorageProvider();
    const local = await provider.ensureLocal(doc); // file in chiaro su disco (decifra se a riposo cifrato)
    try {
      const r = await signPdf(local.path, {
        url, filename: doc.originalName,
        reason: reason || 'Firma documento DocuMind',
        location: location || null,
      });
      if (!r.ok) {
        const code = r.status === 503 ? 503 : 502;
        return res.status(code).json({ error: `Firma fallita: ${r.error}` });
      }
      // Il PDF firmato è un NUOVO artefatto (uploadBuffer cifra a riposo se attivo).
      const base = doc.originalName.replace(/\.pdf$/i, '');
      const key = `signed/${doc.id}-${Date.now()}-${base}.signed.pdf`;
      const ref = await provider.uploadBuffer(key, r.buffer, 'application/pdf');

      const updated = await prisma.document.update({
        where: { id: doc.id },
        data: { signedBlobUrl: ref || key, signedAt: new Date(), signedById: req.user.userId },
        select: { id: true, signedAt: true },
      });
      audit(req, AUDIT_ACTIONS.SIGN_DOCUMENT, 'Document', doc.id, { new: { signedAt: updated.signedAt, reason: reason || null } });
      log.info({ docId: doc.id }, 'Documento firmato (PAdES)');
      res.json({ id: doc.id, signed: true, signedAt: updated.signedAt });
    } finally {
      local.cleanup?.();
    }
  } catch (err) { next(err); }
});

// POST /api/signature/documents/bulk-sign — firma PAdES in blocco (ADMIN/REVIEWER, best-effort)
router.post('/documents/bulk-sign', authenticate, requireRole('ADMIN', 'REVIEWER'), async (req, res, next) => {
  try {
    const url = verifierUrl();
    if (!url) return res.status(503).json({ error: 'Servizio di firma non configurato (SIGNATURE_VERIFIER_URL)' });
    const { ids, reason, location } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'ids must be a non-empty array' });
    if (ids.length > 100) return res.status(400).json({ error: 'Massimo 100 documenti per firma in blocco' });

    const provider = getStorageProvider();
    let signed = 0, skipped = 0, failed = 0;
    // Sequenziale: evita di sovraccaricare il microservizio di firma
    for (const id of ids) {
      try {
        const doc = await prisma.document.findUnique({
          where: { id },
          select: { id: true, originalName: true, mimeType: true, filePath: true, blobUrl: true, signedBlobUrl: true },
        });
        if (!doc || doc.mimeType !== 'application/pdf' || doc.signedBlobUrl) { skipped++; continue; }
        const local = await provider.ensureLocal(doc);
        try {
          const r = await signPdf(local.path, {
            url, filename: doc.originalName,
            reason: reason || 'Firma documento DocuMind', location: location || null,
          });
          if (!r.ok) { failed++; continue; }
          const base = doc.originalName.replace(/\.pdf$/i, '');
          const key = `signed/${doc.id}-${Date.now()}-${base}.signed.pdf`;
          const ref = await provider.uploadBuffer(key, r.buffer, 'application/pdf');
          const updated = await prisma.document.update({
            where: { id: doc.id },
            data: { signedBlobUrl: ref || key, signedAt: new Date(), signedById: req.user.userId },
            select: { id: true, signedAt: true },
          });
          audit(req, AUDIT_ACTIONS.SIGN_DOCUMENT, 'Document', doc.id, { new: { signedAt: updated.signedAt, bulk: true } });
          signed++;
        } finally {
          local.cleanup?.();
        }
      } catch (e) {
        failed++;
        log.warn({ docId: id, err: e.message }, 'bulk-sign: documento fallito');
      }
    }
    const io = req.app.get('io');
    if (io) io.emit('global-document-update', { event: 'bulk-sign' });
    res.json({ signed, skipped, failed, total: ids.length });
  } catch (err) { next(err); }
});

// GET /api/signature/documents/:id/signed — scarica il PDF firmato
router.get('/documents/:id/signed', authenticate, async (req, res, next) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { originalName: true, signedBlobUrl: true },
    });
    if (!doc?.signedBlobUrl) return res.status(404).json({ error: 'Documento non firmato' });
    const provider = getStorageProvider();
    // ref valida sia come filePath (local) sia come blobUrl (azure/s3): il provider sceglie.
    const stream = await provider.getStream({ blobUrl: doc.signedBlobUrl, filePath: doc.signedBlobUrl });
    if (!stream) return res.status(404).json({ error: 'File firmato non trovato' });
    const base = (doc.originalName || 'document').replace(/\.pdf$/i, '');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.signed.pdf"`);
    audit(req, AUDIT_ACTIONS.EXPORT_DATA, 'Document', req.params.id, { new: { artifact: 'signed-pdf' } });
    stream.pipe(res);
  } catch (err) { next(err); }
});

export default router;
