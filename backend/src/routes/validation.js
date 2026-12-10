import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { prisma } from '../config/database.js';

const router = Router();

// GET /api/validation/rules
router.get('/rules', authenticate, async (req, res, next) => {
  try {
    const doc = req.query.documentId
      ? await prisma.document.findUnique({ where: { id: req.query.documentId }, include: { template: true } })
      : null;

    if (doc?.template?.validationRules) {
      res.json({ rules: doc.template.validationRules, source: 'template', templateId: doc.templateId });
    } else {
      res.json({ rules: [], source: 'none' });
    }
  } catch (err) {
    next(err);
  }
});

// GET /api/validation/:id/results
router.get('/:id/results', authenticate, async (req, res, next) => {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { validationStatus: true, validationResults: true },
    });
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    res.json(doc);
  } catch (err) {
    next(err);
  }
});

// POST /api/validation/:id/alert-disposition
router.post('/:id/alert-disposition', authenticate, async (req, res, next) => {
  try {
    const { type, index, disposition, newValue, field } = req.body; // type: 'errors' | 'warnings'
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { validationResults: true, extractedFields: true },
    });
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    
    let { validationResults, extractedFields } = doc;
    if (!validationResults) return res.status(400).json({ error: 'No validation results found' });
    
    const targetArray = validationResults[type] || [];
    const alert = targetArray[index];
    if (!alert) return res.status(404).json({ error: 'Alert not found' });

    if (disposition === 'modify' && field) {
      // Update field value
      extractedFields = { ...extractedFields, [field]: newValue };
      // Mark alert as resolved
      alert.resolved = true;
      alert.disposition = 'modified';
    } else if (disposition === 'reject') {
      // Dismiss alert
      alert.resolved = true;
      alert.disposition = 'rejected';
    } else if (disposition === 'confirm') {
      // Acknowledge alert without changes
      alert.resolved = true;
      alert.disposition = 'confirmed';
    }
    
    // Check if doc passed validation now
    const unresolvedErrors = (validationResults.errors || []).filter(e => !e.resolved);
    const unresolvedWarnings = (validationResults.warnings || []).filter(w => !w.resolved);
    
    validationResults.passed = unresolvedErrors.length === 0;
    
    // Determine overall validationStatus
    let validationStatus = 'PENDING';
    if (validationResults.passed) {
      validationStatus = unresolvedWarnings.length > 0 ? 'WARNINGS' : 'PASSED';
    } else {
      validationStatus = 'FAILED';
    }

    const updatedDoc = await prisma.document.update({
      where: { id: req.params.id },
      data: {
        extractedFields,
        validationResults,
        validationStatus
      }
    });
    
    res.json(updatedDoc);
  } catch (err) {
    next(err);
  }
});

export default router;
