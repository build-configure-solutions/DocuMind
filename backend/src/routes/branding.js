import { Router } from 'express';
import { getBranding } from '../services/brandingService.js';

const router = Router();

/**
 * GET /api/branding — endpoint PUBBLICO (no auth, no tenant, no license).
 * Letto dal frontend al boot (anche dalla pagina di login, pre-autenticazione)
 * per applicare nome, logo, favicon e override delle variabili CSS.
 */
router.get('/', async (req, res, next) => {
  try {
    const branding = await getBranding();
    res.set('Cache-Control', 'public, max-age=60');
    res.json(branding);
  } catch (err) {
    next(err);
  }
});

export default router;
