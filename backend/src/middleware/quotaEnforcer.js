/**
 * quotaEnforcer.js — Sprint 3.2
 *
 * Middleware che verifica il consumo mensile di token/pagine prima che
 * un documento venga processato dalla pipeline.
 *
 * Utilizzo:
 *   import { enforceTokenQuota, enforcePageQuota } from '../middleware/quotaEnforcer.js';
 *
 *   router.post('/process', enforceTokenQuota, handler);
 *
 * Se la quota è superata risponde 429 { error: 'QuotaExceeded', ... }.
 * Se supera la soglia di alert emette un evento Socket.io 'quota:warning'.
 * Se la quota non è configurata (null) lascia passare sempre.
 */

import { systemPrisma } from '../config/database.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('quotaEnforcer');

/**
 * Legge lo stato quota corrente del tenant dalla tabella system Tenant.
 * Ritorna null se il tenant non esiste o non ha quota configurata.
 * @param {string} tenantSlug
 */
async function getQuotaState(tenantSlug) {
  try {
    return await systemPrisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: {
        monthlyTokenQuota:   true,
        monthlyPageQuota:    true,
        currentMonthTokens:  true,
        currentMonthPages:   true,
        quotaResetAt:        true,
        quotaAlertThreshold: true,
      },
    });
  } catch {
    return null;
  }
}

/**
 * Emette l'evento 'quota:warning' via Socket.io se l'utilizzo supera la soglia.
 */
function maybeEmitWarning(req, quota, type, used, limit) {
  try {
    const io = req.app?.get('io');
    if (!io) return;
    const ratio = used / limit;
    if (ratio >= (quota.quotaAlertThreshold ?? 0.8)) {
      io.emit(`quota:warning:${req.tenantSlug}`, {
        type,
        used,
        limit,
        ratio: Math.round(ratio * 100) / 100,
        resetAt: quota.quotaResetAt,
      });
      log.warn(
        { tenant: req.tenantSlug, type, used, limit, ratio },
        'QUOTA_ALERT: utilizzo vicino al limite mensile',
      );
    }
  } catch { /* silent */ }
}

/**
 * Middleware: verifica quota token.
 * Deve essere montato su route che avviano elaborazione LLM/OCR.
 */
export async function enforceTokenQuota(req, res, next) {
  const tenantSlug = req.tenantSlug;
  if (!tenantSlug) return next(); // no tenant context → skip

  try {
    const quota = await getQuotaState(tenantSlug);
    if (!quota || quota.monthlyTokenQuota == null) return next(); // quota illimitata

    const used  = quota.currentMonthTokens;
    const limit = quota.monthlyTokenQuota;

    if (used >= limit) {
      return res.status(429).json({
        error:   'QuotaExceeded',
        message: `Quota mensile token superata (${used.toLocaleString()} / ${limit.toLocaleString()})`,
        used,
        limit,
        resetAt: quota.quotaResetAt,
      });
    }

    maybeEmitWarning(req, quota, 'tokens', used, limit);
    next();
  } catch (err) {
    log.error({ err: err.message, tenant: tenantSlug }, 'quotaEnforcer error — fail-open');
    next(); // fail-open: non blocca se il check fallisce
  }
}

/**
 * Middleware: verifica quota pagine.
 */
export async function enforcePageQuota(req, res, next) {
  const tenantSlug = req.tenantSlug;
  if (!tenantSlug) return next();

  try {
    const quota = await getQuotaState(tenantSlug);
    if (!quota || quota.monthlyPageQuota == null) return next();

    const used  = quota.currentMonthPages;
    const limit = quota.monthlyPageQuota;

    if (used >= limit) {
      return res.status(429).json({
        error:   'QuotaExceeded',
        message: `Quota mensile pagine superata (${used.toLocaleString()} / ${limit.toLocaleString()})`,
        used,
        limit,
        resetAt: quota.quotaResetAt,
      });
    }

    maybeEmitWarning(req, quota, 'pages', used, limit);
    next();
  } catch (err) {
    log.error({ err: err.message, tenant: tenantSlug }, 'quotaEnforcer error — fail-open');
    next();
  }
}

/**
 * Incrementa il contatore mensile dei token/pagine dopo una elaborazione.
 * Fire-and-forget: non blocca la response.
 *
 * @param {string} tenantSlug
 * @param {{ tokens?: number, pages?: number }} delta
 */
export function incrementQuota(tenantSlug, delta = {}) {
  if (!tenantSlug) return;
  const updates = {};
  if (delta.tokens && delta.tokens > 0) {
    updates.currentMonthTokens = { increment: delta.tokens };
  }
  if (delta.pages && delta.pages > 0) {
    updates.currentMonthPages = { increment: delta.pages };
  }
  if (Object.keys(updates).length === 0) return;

  systemPrisma.tenant.update({
    where: { slug: tenantSlug },
    data: updates,
  }).catch((err) => {
    log.error({ err: err.message, tenantSlug }, 'incrementQuota failed');
  });
}
