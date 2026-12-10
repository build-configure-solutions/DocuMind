import { Router } from 'express';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/auth.js';
import { SchemaMapper } from '../services/schemaMapper.js';

const router = Router();

router.use(authenticate);

/**
 * GET /api/schemas/template/:id/fields
 * Restituisce i campi appiattiti del template, utili per l'UI o export.
 */
router.get('/template/:id/fields', async (req, res, next) => {
  try {
    const template = await prisma.documentTemplate.findUnique({
      where: { id: req.params.id, deletedAt: null },
      select: { id: true, name: true, extractionSchema: true }
    });

    if (!template) {
      return res.status(404).json({ error: 'Template non trovato' });
    }

    const headers = SchemaMapper.extractHeaders(template.extractionSchema);

    res.json({
      templateId: template.id,
      templateName: template.name,
      fields: headers
    });
  } catch (err) {
    next(err);
  }
});

export default router;
