import { Router } from 'express';
import crypto from 'crypto';
import { authenticate, requireRole } from '../middleware/auth.js';
import { prisma } from '../config/database.js';
import { getUsdEurRate } from '../services/currencySettings.js';
import bcrypt from 'bcryptjs';
import { AuthService } from '../services/authService.js';
import { audit, AUDIT_ACTIONS } from '../services/auditService.js';
import { blacklistUser, unblacklistUser } from '../config/redis.js';

const authService = new AuthService();
const PASSWORD_EXPIRY_DAYS = parseInt(process.env.PASSWORD_EXPIRY_DAYS ?? '90', 10);

const router = Router();

// GET /api/admin/users - List users in this tenant
router.get('/users', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        role: true,
        createdAt: true,
        ldapDn: true,
        canViewAllDocuments: true,
        dipartimentoId: true,
        dipartimento: { select: { id: true, nome: true } },
        progettoId: true,
        progetto: { select: { id: true, nome: true } },
        lastLogin: true,
        _count: { select: { uploadedDocs: true } },
      },
    });
    res.json(users);
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/users - Create a new user in this tenant
router.post('/users', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { username, displayName, email, role, password, canViewAllDocuments, dipartimentoId, progettoId } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'username e password sono obbligatori' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'La password deve avere almeno 8 caratteri' });
    }
    if (!['ADMIN', 'REVIEWER', 'USER'].includes(role)) {
      return res.status(400).json({ error: 'Ruolo non valido' });
    }
    // Enforce department assignment for USER/REVIEWER
    if (['USER', 'REVIEWER'].includes(role) && !dipartimentoId) {
      return res.status(400).json({ error: 'Gli utenti con ruolo USER o REVIEWER devono essere assegnati a un Dipartimento' });
    }

    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) return res.status(409).json({ error: 'Username già esistente' });

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        username, displayName: displayName || username, email: email || null, role, passwordHash,
        canViewAllDocuments: canViewAllDocuments || false,
        dipartimentoId: dipartimentoId || null,
        progettoId: progettoId || null,
      },
      select: { id: true, username: true, displayName: true, email: true, role: true, canViewAllDocuments: true, dipartimentoId: true, progettoId: true, createdAt: true },
    });
    res.status(201).json(user);
  } catch (err) {
    next(err);
  }
});

// PUT /api/admin/users/:id - Update user (role, displayName, email, department)
router.put('/users/:id', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { displayName, email, role, canViewAllDocuments, dipartimentoId, progettoId } = req.body;

    // Prevent admin from demoting themselves
    if (req.params.id === req.user.userId && role && role !== 'ADMIN') {
      return res.status(400).json({ error: 'Non puoi modificare il tuo stesso ruolo' });
    }

    if (role && !['ADMIN', 'AUDITOR', 'REVIEWER', 'USER'].includes(role)) {
      return res.status(400).json({ error: 'Ruolo non valido' });
    }

    const effectiveRole = role;
    if (['USER', 'REVIEWER'].includes(effectiveRole) && dipartimentoId === null) {
      return res.status(400).json({ error: 'Un utente con ruolo USER o REVIEWER deve avere un Dipartimento assegnato' });
    }

    // Snapshot pre-modifica per audit
    const oldUser = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { role: true, canViewAllDocuments: true, dipartimentoId: true },
    });

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        ...(displayName && { displayName }),
        ...(email !== undefined && { email }),
        ...(role && { role }),
        ...(canViewAllDocuments !== undefined && { canViewAllDocuments }),
        ...(dipartimentoId !== undefined && { dipartimentoId: dipartimentoId || null }),
        ...(progettoId !== undefined && { progettoId: progettoId || null }),
      },
      select: { id: true, username: true, displayName: true, email: true, role: true, canViewAllDocuments: true, dipartimentoId: true, progettoId: true },
    });

    // Sprint 2.2: audit log cambio ruolo
    if (role && oldUser && role !== oldUser.role) {
      audit(req, AUDIT_ACTIONS.CHANGE_ROLE, 'User', req.params.id, {
        old: { role: oldUser.role },
        new: { role },
      });
    }

    res.json(user);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/admin/users/:id — Sprint 2.1: soft-delete utente
router.delete('/users/:id', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    if (req.params.id === req.user.userId) {
      return res.status(400).json({ error: 'Non puoi eliminare il tuo account' });
    }
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) return res.status(404).json({ error: 'Utente non trovato' });
    if (user.deletedAt) return res.status(409).json({ error: 'Utente già eliminato' });

    await prisma.user.update({
      where: { id: req.params.id },
      data: { deletedAt: new Date(), deletedById: req.user.userId },
    });

    // Sprint 2.1: invalida immediatamente i token JWT dell'utente eliminato
    await blacklistUser(req.params.id);

    // Sprint 2.2: audit log
    audit(req, AUDIT_ACTIONS.DELETE_USER, 'User', req.params.id, {
      old: { username: user.username, role: user.role },
    });

    res.json({ softDeleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/users/:id/password - Reset password (admin-side)
router.patch('/users/:id/password', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { password } = req.body;
    if (!password || password.length < 8) {
      return res.status(400).json({ error: 'La password deve avere almeno 8 caratteri' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const now = new Date();
    const passwordExpiresAt = PASSWORD_EXPIRY_DAYS > 0
      ? new Date(now.getTime() + PASSWORD_EXPIRY_DAYS * 24 * 60 * 60 * 1000)
      : null;

    await prisma.user.update({
      where: { id: req.params.id },
      data: { passwordHash, passwordChangedAt: now, passwordExpiresAt },
    });
    res.json({ message: 'Password aggiornata' });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/users/:id/force-expire-password — Sprint 1.1
// Forza la scadenza immediata della password: l'utente dovrà reimpostarla al prossimo login.
router.patch('/users/:id/force-expire-password', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const result = await authService.forceExpirePassword(req.params.id);

    // Sprint 2.2: audit log
    audit(req, AUDIT_ACTIONS.FORCE_EXPIRE_PASSWORD, 'User', req.params.id);

    res.json({ message: 'Password impostata come scaduta. L\'utente dovrà reimpostarla al prossimo login.', ...result });
  } catch (err) {
    if (err.message === 'Utente non trovato') {
      return res.status(404).json({ error: err.message });
    }
    next(err);
  }
});

// PATCH /api/admin/users/:id/restore — Sprint 2.1: ripristino utente soft-deleted
router.patch('/users/:id/restore', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      // bypass soft-delete filter: cerca anche i deleted
      ...({}),
    });
    // Cerchiamo esplicitamente anche i soft-deleted. Raw query → qualifichiamo lo schema
    // del tenant (il query engine Prisma non ha il search_path tenant con PgBouncer).
    const schema = req.pool?.dbSchema;
    if (!schema || !/^[a-zA-Z0-9_]+$/.test(schema)) return res.status(500).json({ error: 'Schema tenant non disponibile' });
    const rawUser = await prisma.$queryRawUnsafe(
      `SELECT id, username, "deletedAt" FROM "${schema}"."User" WHERE id = $1`,
      req.params.id
    );
    if (!rawUser?.[0]) return res.status(404).json({ error: 'Utente non trovato' });
    if (!rawUser[0].deletedAt) return res.status(409).json({ error: 'Utente non è stato eliminato' });

    await prisma.$executeRawUnsafe(
      `UPDATE "${schema}"."User" SET "deletedAt" = NULL, "deletedById" = NULL WHERE id = $1`,
      req.params.id
    );

    // Sprint 2.1: rimuovi dalla blacklist JWT
    await unblacklistUser(req.params.id);

    audit(req, AUDIT_ACTIONS.RESTORE_USER, 'User', req.params.id);
    res.json({ restored: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/users/:id/export-data — GDPR Art. 20: portabilità dei dati
router.get('/users/:id/export-data', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const userId = req.params.id;

    // Profilo utente (include soft-deleted tramite query raw → schema qualificato).
    const schema = req.pool?.dbSchema;
    if (!schema || !/^[a-zA-Z0-9_]+$/.test(schema)) return res.status(500).json({ error: 'Schema tenant non disponibile' });
    const userRows = await prisma.$queryRawUnsafe(
      `SELECT id, username, "displayName", email, role, "createdAt", "lastLogin",
              "dipartimentoId", "progettoId", "deletedAt"
       FROM "${schema}"."User" WHERE id = $1`,
      userId
    );
    if (!userRows?.[0]) return res.status(404).json({ error: 'Utente non trovato' });
    const userProfile = userRows[0];

    // Documenti caricati
    const documents = await prisma.document.findMany({
      where: { uploadedById: userId, deletedAt: undefined },
      select: {
        id: true,
        originalName: true,
        mimeType: true,
        fileSize: true,
        status: true,
        finalCategory: true,
        reviewStatus: true,
        extractedFields: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    // Messaggi chat
    const chatMessages = await prisma.chatMessage.findMany({
      where: { userId },
      select: { sessionId: true, role: true, content: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });

    // Feedback rilasciati
    const feedbacks = await prisma.documentFeedback.findMany({
      where: { authorId: userId },
      select: {
        message: true,
        action: true,
        createdAt: true,
        document: { select: { originalName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Costi attribuiti
    const costs = await prisma.costRecord.findMany({
      where: { userId },
      select: { operation: true, provider: true, model: true, totalCost: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });

    // Audit log generati dall'utente
    const auditLogs = await prisma.auditLog.findMany({
      where: { actorId: userId },
      select: { action: true, resourceType: true, resourceId: true, timestamp: true },
      orderBy: { timestamp: 'desc' },
      take: 500,
    });

    const rate = await getUsdEurRate();
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      exportedBy: req.user.username,
      gdprBasis: 'GDPR Art. 20 — Diritto alla portabilità dei dati',
      subject: {
        id: userProfile.id,
        username: userProfile.username,
        displayName: userProfile.displayName,
        email: userProfile.email,
        role: userProfile.role,
        createdAt: userProfile.createdAt,
        lastLogin: userProfile.lastLogin,
        accountStatus: userProfile.deletedAt ? 'DELETED' : 'ACTIVE',
      },
      documents: {
        count: documents.length,
        items: documents,
      },
      chatMessages: {
        count: chatMessages.length,
        items: chatMessages,
      },
      feedbacks: {
        count: feedbacks.length,
        items: feedbacks,
      },
      costs: {
        count: costs.length,
        // I costi sono registrati in USD (listini dei fornitori): convertiti al cambio impostato
        usdEurRate: rate,
        totalEur: (costs.reduce((sum, c) => sum + c.totalCost, 0) * rate).toFixed(4),
        items: costs.map((c) => ({ ...c, totalCostUsd: c.totalCost, totalCost: c.totalCost * rate })),
      },
      auditTrail: {
        count: auditLogs.length,
        items: auditLogs,
      },
    };

    // Audit log dell'export stesso
    audit(req, AUDIT_ACTIONS.EXPORT_DATA, 'User', userId, {
      new: { documentsCount: documents.length, chatCount: chatMessages.length },
    });

    const safeName = (userProfile.username || userId).replace(/[^a-z0-9]/gi, '_').toLowerCase();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="gdpr-export-${safeName}-${Date.now()}.json"`);
    res.json(exportPayload);
  } catch (err) {
    next(err);
  }
});

// --- API Keys Management (Sprint 5) ---

// GET /api/admin/api-keys - List API Keys
router.get('/api-keys', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const apiKeys = await prisma.apiKey.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: { username: true, displayName: true }
        }
      }
    });
    res.json(apiKeys);
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/api-keys - Generate a new API Key
router.post('/api-keys', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { name, role = 'USER', canViewAllDocuments = true, expiresInDays = 365 } = req.body;
    if (!name) return res.status(400).json({ error: 'Il nome della API Key è obbligatorio' });

    // Generate plain key
    const rawKey = `dm_live_${crypto.randomBytes(32).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

    // Create a virtual "Service Account" user for this key
    const username = `service_account_${crypto.randomBytes(4).toString('hex')}_${Date.now()}`;
    const expiresAt = expiresInDays > 0 ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000) : null;

    // Eseguito in transazione
    const apiKeyRecord = await prisma.$transaction(async (tx) => {
      const serviceUser = await tx.user.create({
        data: {
          username,
          displayName: `[Service] ${name}`,
          role,
          canViewAllDocuments,
        }
      });

      return tx.apiKey.create({
        data: {
          keyHash,
          name,
          userId: serviceUser.id,
          expiresAt
        },
        include: { user: true }
      });
    });

    audit(req, AUDIT_ACTIONS.CREATE_USER, 'ApiKey', apiKeyRecord.id, {
      new: { name, serviceAccount: username }
    });

    // Ritorna la rawKey SOLO QUESTA VOLTA. Non sarà mai più recuperabile.
    res.json({
      id: apiKeyRecord.id,
      name: apiKeyRecord.name,
      createdAt: apiKeyRecord.createdAt,
      expiresAt: apiKeyRecord.expiresAt,
      serviceAccount: username,
      apiKey: rawKey // <-- Da salvare subito da parte dell'utente
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/api-keys/:id/revoke - Revoke an API Key
router.patch('/api-keys/:id/revoke', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const apiKey = await prisma.apiKey.update({
      where: { id: req.params.id },
      data: { isActive: false }
    });

    // Opzionale: blocchiamo/disattiviamo anche il service account associato
    await prisma.user.update({
      where: { id: apiKey.userId },
      data: { deletedAt: new Date(), deletedById: req.user.userId }
    });
    // Aggiungi alla blacklist in caso fosse generato un token JWT per errore
    await blacklistUser(apiKey.userId);

    audit(req, AUDIT_ACTIONS.DELETE_USER, 'ApiKey', apiKey.id, {
      old: { isActive: true }, new: { isActive: false }
    });

    res.json({ message: 'API Key revocata con successo' });
  } catch (err) {
    next(err);
  }
});

export default router;

