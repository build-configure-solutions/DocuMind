import { Router } from 'express';
import { prisma } from '../config/database.js';
import { requireApiKey } from '../middleware/apiKeyAuth.js';
import { audit, AUDIT_ACTIONS } from '../services/auditService.js';

const router = Router();

// Applica l'autenticazione tramite API Key a tutto il router
router.use(requireApiKey);

/**
 * @swagger
 * tags:
 *   name: Enterprise
 *   description: Enterprise M2M Data Extraction API
 */

/**
 * @swagger
 * /enterprise/documents:
 *   get:
 *     summary: Recupera la lista dei documenti processati
 *     tags: [Enterprise]
 *     security:
 *       - ApiKeyAuth: []
 *       - TenantSlug: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           default: APPROVED
 *         description: Filtro per stato di revisione
 *       - in: query
 *         name: includeDeleted
 *         schema:
 *           type: boolean
 *         description: Se true, include anche i documenti eliminati (soft delete)
 *     responses:
 *       200:
 *         description: Lista documenti
 */
router.get('/documents', async (req, res, next) => {
  try {
    const { status = 'APPROVED', dateFrom, dateTo, templateId, limit = 100, offset = 0, includeDeleted } = req.query;

    const where = {
      reviewStatus: status
    };

    if (includeDeleted !== 'true') {
      where.deletedAt = null;
    }

    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }
    
    if (templateId) {
      where.templateId = templateId;
    }

    const documents = await prisma.document.findMany({
      where,
      select: {
        id: true,
        originalName: true,
        status: true,
        reviewStatus: true,
        reviewedAt: true,
        templateId: true,
        template: { select: { name: true } },
        createdAt: true,
        updatedAt: true,
        deletedAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: Number(limit),
      skip: Number(offset)
    });

    // Audit log per l'interrogazione dell'elenco
    audit(req, AUDIT_ACTIONS.QUERY_DOCUMENTS, 'Document', 'LIST', {
      count: documents.length,
      limit: Number(limit),
      offset: Number(offset),
      status,
      includeDeleted: includeDeleted === 'true',
      method: 'API_KEY_QUERY'
    });

    res.json({
      count: documents.length,
      limit: Number(limit),
      offset: Number(offset),
      items: documents
    });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /enterprise/documents/{id}/extracted-data:
 *   get:
 *     summary: Restituisce il payload JSON estratto per un singolo documento
 *     tags: [Enterprise]
 *     security:
 *       - ApiKeyAuth: []
 *       - TenantSlug: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: UUID del documento
 *       - in: query
 *         name: includeDeleted
 *         schema:
 *           type: boolean
 *         description: Se true, restituisce i dati anche se il documento è stato eliminato
 *     responses:
 *       200:
 *         description: Payload JSON estratto
 *       404:
 *         description: Documento non trovato
 */
router.get('/documents/:id/extracted-data', async (req, res, next) => {
  try {
    const { includeDeleted } = req.query;
    const where = { id: req.params.id };
    if (includeDeleted !== 'true') {
      where.deletedAt = null;
    }

    const document = await prisma.document.findUnique({
      where,
      select: { id: true, originalName: true, extractedFields: true, template: { select: { name: true } }, updatedAt: true, deletedAt: true }
    });

    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    // Audit log per data exfiltration
    audit(req, AUDIT_ACTIONS.EXPORT_DATA, 'Document', req.params.id, {
      method: 'API_KEY_EXTRACT'
    });

    res.json({
      _documentId: document.id,
      _filename: document.originalName,
      _templateName: document.template?.name,
      _updatedAt: document.updatedAt,
      _deletedAt: document.deletedAt,
      ...(typeof document.extractedFields === 'object' && document.extractedFields !== null ? document.extractedFields : {})
    });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /enterprise/documents/bulk-extract:
 *   post:
 *     summary: Estrazione massiva dei dati per molteplici documenti
 *     tags: [Enterprise]
 *     security:
 *       - ApiKeyAuth: []
 *       - TenantSlug: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               ids:
 *                 type: array
 *                 items:
 *                   type: string
 *               includeDeleted:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Array di payload JSON estratti
 */
router.post('/documents/bulk-extract', async (req, res, next) => {
  try {
    const { ids, includeDeleted } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Provide an array of document IDs in the "ids" field' });
    }

    // Limite ragionevole per singola query per evitare sovraccarico
    if (ids.length > 500) {
      return res.status(400).json({ error: 'Maximum 500 IDs allowed per request' });
    }

    const where = { id: { in: ids } };
    if (includeDeleted !== true) {
      where.deletedAt = null;
    }

    const documents = await prisma.document.findMany({
      where,
      select: { id: true, originalName: true, extractedFields: true, templateId: true, template: { select: { name: true } }, updatedAt: true, deletedAt: true }
    });

    // Audit log aggregato
    audit(req, AUDIT_ACTIONS.EXPORT_DATA, 'Document', 'BULK', {
      count: documents.length,
      method: 'API_KEY_BULK_EXTRACT'
    });

    // Ritorna i dati formattati per facilitare il parsing
    const results = documents.map(doc => ({
      _documentId: doc.id,
      _filename: doc.originalName,
      _templateId: doc.templateId,
      _templateName: doc.template?.name,
      _updatedAt: doc.updatedAt,
      _deletedAt: doc.deletedAt,
      ...(typeof doc.extractedFields === 'object' && doc.extractedFields !== null ? doc.extractedFields : {})
    }));

    res.json(results);
  } catch (err) {
    next(err);
  }
});

export default router;
