import jwt from 'jsonwebtoken';
import { prisma } from '../config/database.js';
import { isUserBlacklisted } from '../config/redis.js';

const JWT_SECRET = process.env.JWT_SECRET; // validato in config/env.js al boot

/**
 * Verifica che il tenant del token corrisponda al tenant della richiesta.
 * Funzione pura (nessun side-effect) per essere facilmente testabile.
 *
 * @param {object} decoded         payload del JWT verificato
 * @param {string|undefined} reqTenantSlug  req.tenantSlug impostato da resolveTenant
 * @returns {null | { status: number, message: string }}
 *   null  → consentito
 *   {...} → negato (status 401 = token legacy/senza tenant, 403 = tenant diverso)
 */
export function tokenTenantMismatch(decoded, reqTenantSlug) {
  // Route SuperAdmin/system: nessun contesto tenant → nessun controllo.
  // (resolveTenant non imposta req.tenantSlug per /api/superadmin; usa 'system' per il login)
  if (!reqTenantSlug || reqTenantSlug === 'system') return null;

  // Token legacy emesso prima dell'introduzione del claim tenantSlug:
  // forziamo un re-login pulito (il frontend gestisce il 401 reindirizzando al login).
  if (!decoded || !decoded.tenantSlug) {
    return { status: 401, message: 'Sessione non valida per questo tenant. Effettua nuovamente il login.' };
  }

  // Token valido ma emesso per un altro tenant → accesso cross-tenant negato.
  if (decoded.tenantSlug !== reqTenantSlug) {
    return { status: 403, message: 'Questo token non è valido per il tenant richiesto.' };
  }

  return null;
}

/**
 * Middleware: Verify JWT token and attach user to request.
 * Sprint 2.1: controlla anche la blacklist Redis (utenti soft-deleted).
 */
export async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'No authentication token provided.',
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    // Sprint 2.1 — JWT blacklist: utenti soft-deleted non possono usare token ancora validi
    const blocked = await isUserBlacklisted(decoded.userId);
    if (blocked) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Account disattivato. Contatta un amministratore.',
      });
    }

    // Tenant binding: il token è legato al tenant in cui è stato emesso.
    // resolveTenant ha già impostato req.tenantSlug dall'header x-tenant-slug; qui
    // verifichiamo che coincida con il tenant del token. Senza questo controllo un
    // utente potrebbe riusare il proprio token valido contro un altro tenant
    // semplicemente cambiando l'header (il JWT_SECRET è globale).
    const tenantDenied = tokenTenantMismatch(decoded, req.tenantSlug);
    if (tenantDenied) {
      return res.status(tenantDenied.status).json({
        error: tenantDenied.status === 401 ? 'Unauthorized' : 'Forbidden',
        message: tenantDenied.message,
      });
    }

    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Token expired. Please login again.',
      });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid token.',
      });
    }
    // Errore inatteso (es. Redis timeout)
    next(err);
  }
}

/**
 * Middleware: Require specific role(s)
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Not authenticated.' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `This action requires one of the following roles: ${roles.join(', ')}`,
      });
    }

    next();
  };
}

/**
 * Generate JWT token for a user
 */
export function generateToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      email: user.email,
      canViewAllDocuments: user.canViewAllDocuments || false,
      dipartimentoId: user.dipartimentoId || null,
      progettoId: user.progettoId || null,
      // Tenant binding: lega il token al tenant di emissione (null per SuperAdmin).
      // Verificato in authenticate() tramite tokenTenantMismatch().
      tenantSlug: user.tenantSlug || null,
    },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRY || '8h' }
  );
}
