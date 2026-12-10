/**
 * routes/acn.js — export strutturato pre-notifica ACN (NIS2 art. 23).
 * Ruoli: ADMIN, REVIEWER, AUDITOR.
 */
import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { prisma } from '../config/database.js';
import { auditSync, AUDIT_ACTIONS } from '../services/auditService.js';
import { buildAcnNotification, isIncidentReport, ACN_INCIDENT_CATEGORY } from '../services/acnExportService.js';

const router = Router();

// GET /api/acn/incident/:id/export — pre-notifica ACN da un incident report
router.get('/incident/:id/export', authenticate, requireRole('ADMIN', 'REVIEWER', 'AUDITOR'), async (req, res, next) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { id: true, originalName: true, finalCategory: true, autoCategory: true, extractedFields: true },
    });
    if (!doc) return res.status(404).json({ error: 'Documento non trovato' });
    if (!isIncidentReport(doc)) {
      return res.status(400).json({ error: `Il documento non è un incident report (categoria attesa: ${ACN_INCIDENT_CATEGORY})` });
    }

    const notification = buildAcnNotification(doc);

    // L'export è un accesso a dati di sicurezza → tracciato in audit (entra nella catena).
    await auditSync(req, AUDIT_ACTIONS.ACN_EXPORT, 'Document', doc.id, {
      new: { complete: notification.complete, missing: notification.missing },
    });

    if (req.query.download === '1') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="acn-prenotifica-${doc.id}.json"`);
      return res.send(JSON.stringify({ generatedAt: new Date().toISOString(), ...notification }, null, 2));
    }
    return res.json(notification);
  } catch (err) {
    next(err);
  }
});

export default router;
