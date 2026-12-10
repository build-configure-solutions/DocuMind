import crypto from 'crypto';
import { prisma } from '../config/database.js';

/**
 * Middleware: Verify API Key and attach associated Service Account to request.
 * Expected headers:
 * - x-api-key: The generated API key
 * - x-tenant-slug: (Optional) handled by tenantMiddleware first, but required by architecture
 */
export async function requireApiKey(req, res, next) {
  const apiKeyHeader = req.headers['x-api-key'];

  if (!apiKeyHeader) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'No API key provided. Provide it via the x-api-key header.',
    });
  }

  try {
    // L'API Key è composta tipicamente da "dm_live_" + la chiave vera e propria
    // L'hash salvato a DB è lo SHA-256 dell'intera stringa in chiaro
    const keyHash = crypto.createHash('sha256').update(apiKeyHeader).digest('hex');

    // Cerca l'API Key nel database tenant
    const apiKeyRecord = await prisma.apiKey.findUnique({
      where: { keyHash },
      include: { user: true },
    });

    if (!apiKeyRecord) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid API key.',
      });
    }

    if (!apiKeyRecord.isActive) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'API key has been revoked or is inactive.',
      });
    }

    if (apiKeyRecord.expiresAt && apiKeyRecord.expiresAt < new Date()) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'API key has expired.',
      });
    }

    // Aggiorna async lastUsedAt senza bloccare la risposta
    prisma.apiKey.update({
      where: { id: apiKeyRecord.id },
      data: { lastUsedAt: new Date() },
    }).catch(err => req.log?.error(err, 'Failed to update API key lastUsedAt'));

    // Costruisce l'oggetto req.user simile a quello del JWT per compatibilità con RBAC
    req.user = {
      userId: apiKeyRecord.user.id,
      username: apiKeyRecord.user.username,
      displayName: apiKeyRecord.user.displayName,
      role: apiKeyRecord.user.role,
      email: apiKeyRecord.user.email,
      canViewAllDocuments: apiKeyRecord.user.canViewAllDocuments,
      dipartimentoId: apiKeyRecord.user.dipartimentoId,
      progettoId: apiKeyRecord.user.progettoId,
      isApiKey: true,
      apiKeyId: apiKeyRecord.id,
    };

    next();
  } catch (err) {
    req.log?.error(err, 'Error in requireApiKey middleware');
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to authenticate API key.',
    });
  }
}
