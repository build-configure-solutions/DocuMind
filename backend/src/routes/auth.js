import { Router } from 'express';
import { AuthService } from '../services/authService.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { authenticate } from '../middleware/auth.js';
import { audit, AUDIT_ACTIONS } from '../services/auditService.js';

const router = Router();
const authService = new AuthService();

// POST /api/auth/login
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { username, password } = req.body;
    const tenantSlug = req.headers['x-tenant-slug'];

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const result = await authService.login(username, password, tenantSlug);

    // Sprint 1.1: password scaduta — HTTP 401 con flag requiresReset
    if (result.expired) {
      return res.status(401).json({
        error: 'Password scaduta. È necessario reimpostarla prima di accedere.',
        requiresReset: true,
        userId: result.userId,
        username: result.username,
      });
    }

    // Sprint 2.2: audit login (solo tenant users — SuperAdmin non ha contesto tenant)
    if (tenantSlug && tenantSlug !== 'system') {
      audit(req, AUDIT_ACTIONS.AUTH_LOGIN, 'User', result.user.id, {
        new: { username: result.user.username, role: result.user.role },
      });
    }

    res.json(result);
  } catch (err) {
    if (err.message.includes('Invalid credentials') || err.message.includes('not found')) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    next(err);
  }
});

// POST /api/auth/logout — Sprint 2.2: audit + risposta standard
// Il token JWT rimane valido lato server fino a scadenza naturale.
// Per invalidazione immediata (utenti bannati) usare admin DELETE /users/:id
router.post('/logout', authenticate, async (req, res) => {
  // Fire-and-forget audit
  audit(req, AUDIT_ACTIONS.AUTH_LOGOUT, 'User', req.user.userId);
  res.json({ message: 'Logout effettuato.' });
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  res.json({ user: req.user });
});

// POST /api/auth/setup (create initial local user - only when no users exist)
router.post('/setup', authLimiter, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      return res.status(403).json({ error: 'Setup already completed' });
    }

    const { username, password, displayName } = req.body;
    if (!username || !password || password.length < 8) {
      return res.status(400).json({ error: 'username e password (minimo 8 caratteri) sono obbligatori' });
    }
    const user = await authService.createLocalUser(username, password, displayName, 'ADMIN');

    res.json({ message: 'Admin user created', user: { id: user.id, username: user.username } });
  } catch (err) {
    next(err);
  }
});

// ── Sprint 1.1: Password reset endpoints ─────────────────────────────────────

/**
 * POST /api/auth/request-reset
 * Body: { username } oppure { email }
 */
router.post('/request-reset', authLimiter, async (req, res, next) => {
  try {
    const { username, email } = req.body;
    const identifier = username || email;
    if (!identifier) {
      return res.status(400).json({ error: 'username o email è obbligatorio' });
    }
    const result = await authService.requestPasswordReset(identifier);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/reset-password
 * Body: { token, newPassword }
 */
router.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) {
      return res.status(400).json({ error: 'token e newPassword sono obbligatori' });
    }
    const result = await authService.resetPassword(token, newPassword);

    // Audit sprint 2.2 (fire-and-forget, fuori contesto tenant — guard in auditService gestisce)
    audit(req, AUDIT_ACTIONS.RESET_PASSWORD, 'User', 'self');

    res.json(result);
  } catch (err) {
    if (err.message.includes('Token non valido') || err.message.includes('almeno 8')) {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
});

export default router;
