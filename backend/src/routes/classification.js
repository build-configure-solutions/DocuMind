import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { ClassifierService } from '../services/classifierService.js';
import { prisma } from '../config/database.js';
import { audit, AUDIT_ACTIONS } from '../services/auditService.js';

const router = Router();

// GET /api/classification/pending - Documents awaiting review (REVIEWER/ADMIN)
router.get('/pending', authenticate, requireRole('ADMIN', 'REVIEWER'), async (req, res, next) => {
  try {
    const documents = await prisma.document.findMany({
      where: { status: 'REVIEWING' },
      orderBy: { createdAt: 'desc' },
      include: {
        uploadedBy: { select: { id: true, displayName: true } },
        feedbacks: {
          orderBy: { createdAt: 'desc' },
          include: { author: { select: { displayName: true, role: true } } }
        },
      },
    });

    res.json({ documents, count: documents.length });
  } catch (err) {
    next(err);
  }
});

// POST /api/classification/:id/send-to-review - USER sends document to review with note
router.post('/:id/send-to-review', authenticate, async (req, res, next) => {
  try {
    const { note } = req.body;
    const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
    if (!doc) return res.status(404).json({ error: 'Document not found' });

    if (req.user.role === 'USER' && doc.uploadedById !== req.user.userId) {
      return res.status(403).json({ error: 'Cannot send another user\'s document to review' });
    }

    if (doc.reviewCycles >= 5) {
      const updated = await prisma.document.update({
        where: { id: req.params.id },
        data: {
          status: 'REVIEWING',
          reviewStatus: 'UNDER_REVIEW',
          feedbacks: {
            create: {
              authorId: req.user.userId,
              message: note || 'Escalation ad Admin: Raggiunto il limite di cicli di revisione (5).',
              action: 'ESCALATION',
            }
          }
        },
      });

      audit(req, AUDIT_ACTIONS.REVIEW_ACTION, 'Document', req.params.id, {
        new: { action: 'ESCALATION', note, reviewCycles: doc.reviewCycles },
      });

      return res.json(updated);
    }

    const updated = await prisma.document.update({
      where: { id: req.params.id },
      data: {
        status: 'REVIEWING',
        reviewStatus: 'UNDER_REVIEW',
        reviewCycles: { increment: 1 },
        feedbacks: {
          create: {
            authorId: req.user.userId,
            message: note || 'Richiesta di revisione inviata.',
            action: 'SEND_TO_REVIEW'
          }
        }
      },
    });

    // Sprint 2.2: audit
    audit(req, AUDIT_ACTIONS.REVIEW_ACTION, 'Document', req.params.id, {
      new: { action: 'SEND_TO_REVIEW', note },
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('global-document-update', { docId: req.params.id, event: 'sent-to-review' });
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// PUT /api/classification/:id/review - Manual review by REVIEWER/ADMIN
router.put('/:id/review', authenticate, requireRole('ADMIN', 'REVIEWER'), async (req, res, next) => {
  try {
    const { category } = req.body;
    const classifier = new ClassifierService();

    // Snapshot pre-modifica per audit
    const docBefore = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { finalCategory: true, reviewStatus: true },
    });

    const result = await classifier.review(req.params.id, req.user.userId, category);

    // Sprint 2.2: audit
    audit(req, AUDIT_ACTIONS.REVIEW_ACTION, 'Document', req.params.id, {
      old: { finalCategory: docBefore?.finalCategory, reviewStatus: docBefore?.reviewStatus },
      new: { action: 'MANUAL_REVIEW', category },
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`doc-${req.params.id}`).emit('pipeline-step-update', { step: 'review', status: 'completed' });
      io.emit('global-document-update', { docId: req.params.id, event: 'review-completed' });
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/classification/:id/reviewer-feedback - REVIEWER sends feedback to user
router.post('/:id/reviewer-feedback', authenticate, requireRole('ADMIN', 'REVIEWER'), async (req, res, next) => {
  try {
    const { feedback } = req.body;
    if (!feedback) return res.status(400).json({ error: 'feedback is required' });

    const action = req.body.action || 'REVIEWER_FEEDBACK';

    let nextStatus = 'UNDER_EVALUATION';
    if (action === 'APPROVE_FOR_BATCH' || action === 'APPROVE') {
      nextStatus = 'APPROVED';
    }

    const updated = await prisma.document.update({
      where: { id: req.params.id },
      data: {
        reviewStatus: nextStatus,
        feedbacks: {
          create: {
            authorId: req.user.userId,
            message: feedback,
            action: action,
          }
        }
      },
    });

    // Sprint 2.2: audit
    audit(req, AUDIT_ACTIONS.REVIEW_ACTION, 'Document', req.params.id, {
      new: { action, reviewStatus: nextStatus, feedback },
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('global-document-update', { docId: req.params.id, event: 'reviewer-feedback' });
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// GET /api/classification/stats - Classification statistics
router.get('/stats', authenticate, async (req, res, next) => {
  try {
    const [total, pending, distribution] = await Promise.all([
      prisma.document.count({ where: { finalCategory: { not: null } } }),
      prisma.document.count({ where: { status: 'REVIEWING' } }),
      prisma.document.groupBy({
        by: ['finalCategory'],
        _count: true,
        where: { finalCategory: { not: null } },
      }),
    ]);

    const accuracy = await prisma.document.count({
      where: {
        manualCategory: null,
        finalCategory: { not: null },
        autoConfidence: { gte: 0.7 },
      },
    });

    res.json({
      total,
      pending,
      autoAccepted: accuracy,
      manuallyReviewed: total - accuracy,
      distribution: distribution.map(d => ({
        category: d.finalCategory,
        count: d._count,
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
