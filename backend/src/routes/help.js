import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { askHelp, getHelpSections, getHelpSection } from '../services/helpService.js';
import { systemPrisma } from '../config/database.js';

const router = Router();

/** Reads the tenant-specific Ollama base URL from metadata. */
async function _getTenantOllamaUrl(tenantSlug) {
  try {
    const tenant = await systemPrisma.tenant.findUnique({ where: { slug: tenantSlug } });
    const meta = (tenant?.metadata && typeof tenant.metadata === 'object') ? tenant.metadata : {};
    return meta.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  } catch {
    return process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  }
}

/**
 * GET /api/help/sections
 * Returns all help sections (TOC + content) — no role restriction, all users can read the manual
 */
router.get('/sections', authenticate, (req, res) => {
  try {
    const sections = getHelpSections();
    res.json({ sections });
  } catch (err) {
    res.status(500).json({ error: 'Impossibile caricare il manuale' });
  }
});

/**
 * GET /api/help/sections/:id
 * Returns a single section by id
 */
router.get('/sections/:id', authenticate, (req, res) => {
  try {
    const section = getHelpSection(req.params.id);
    if (!section) return res.status(404).json({ error: 'Sezione non trovata' });
    res.json(section);
  } catch (err) {
    res.status(500).json({ error: 'Errore nel recupero della sezione' });
  }
});

/**
 * POST /api/help/ask
 * Copilot Q&A: answers a question about how to use DocuMind AI
 * Body: { question, currentPage?, history?: [{role, content}], provider? }
 */
router.post('/ask', authenticate, async (req, res, next) => {
  try {
    const { question, currentPage = '', history = [], provider } = req.body;
    if (!question?.trim()) {
      return res.status(400).json({ error: 'question è obbligatoria' });
    }

    const ollamaBaseUrl = await _getTenantOllamaUrl(req.tenantSlug);

    const result = await askHelp(
      question.trim(),
      currentPage,
      Array.isArray(history) ? history.slice(-10) : [], // max ultimi 10 messaggi
      provider || null,
      ollamaBaseUrl
    );

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
