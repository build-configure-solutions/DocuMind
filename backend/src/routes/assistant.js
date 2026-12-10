import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { AssistantService } from '../services/assistantService.js';

const router = Router();
const assistantService = new AssistantService();

// POST /api/assistant/chat
router.post('/chat', authenticate, async (req, res, next) => {
  try {
    const { message, sessionId, documentId, provider, model } = req.body;
    // Allow explicit filters from ADMIN/REVIEWER; enforce scope for USER
    let { dipartimentoId, progettoId } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    // For USER and REVIEWER, force-scope to their assigned department
    if (req.user.role !== 'ADMIN' && req.user.dipartimentoId) {
      dipartimentoId = req.user.dipartimentoId;
      // Also restrict to their assigned project if set
      if (req.user.progettoId && !progettoId) {
        progettoId = req.user.progettoId;
      }
    }

    const result = await assistantService.chat(req.user.userId, message, {
      sessionId,
      documentId,
      providerName: provider,
      model,
      dipartimentoId,
      progettoId
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/assistant/sessions
router.get('/sessions', authenticate, async (req, res, next) => {
  try {
    const sessions = await assistantService.getSessions(req.user.userId);
    res.json(sessions);
  } catch (err) {
    next(err);
  }
});

// GET /api/assistant/history/:sessionId
router.get('/history/:sessionId', authenticate, async (req, res, next) => {
  try {
    const messages = await assistantService.getHistory(req.params.sessionId);
    res.json(messages);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/assistant/history/:sessionId
router.delete('/history/:sessionId', authenticate, async (req, res, next) => {
  try {
    await assistantService.deleteSession(req.params.sessionId);
    res.json({ message: 'Session deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
