/**
 * auditService.js — Sprint 2.2
 *
 * Servizio centralizzato per la scrittura degli Audit Log.
 * I log sono IMMUTABILI (nessun UPDATE/DELETE — enforced da trigger PostgreSQL).
 *
 * Pattern d'uso:
 *   import { audit } from '../services/auditService.js';
 *   await audit(req, 'DELETE_DOCUMENT', 'Document', doc.id, { old: doc });
 *
 * L'esecuzione è fire-and-forget: non blocca la response HTTP.
 */

import { prisma } from '../config/database.js';
import { getLogger } from '../config/logger.js';
import { computeHash, GENESIS } from './auditChain.js';
import { forwardAudit } from './siemForwarder.js';

const log = getLogger('auditService');

/** Costruisce la voce di audit dai dati della request. timestamp fissato lato app (entra nell'hash). */
function buildEntry(req, action, resourceType, resourceId, payload = {}) {
  return {
    timestamp: new Date(),
    actorId: req?.user?.userId ?? null,
    actorRole: req?.user?.role ?? null,
    action,
    resourceType,
    resourceId,
    oldValue: payload.old ?? null,
    newValue: payload.new ?? null,
    ipAddress: req?.ip ?? null,
    userAgent: req?.headers?.['user-agent'] ?? null,
    tenantSlug: req?.tenantSlug ?? req?.headers?.['x-tenant-slug'] ?? 'unknown',
  };
}

/**
 * Scrive una voce concatenandola alla catena di hash. La transazione + advisory lock
 * (per-schema) serializza le scritture concorrenti (api/worker/watcher) evitando fork.
 */
async function writeChained(entry) {
  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':audit_chain'))");
    const last = await tx.auditLog.findFirst({ orderBy: { seq: 'desc' }, select: { hash: true } });
    const prevHash = last?.hash ?? GENESIS;
    const hash = computeHash(entry, prevHash);
    return tx.auditLog.create({ data: { ...entry, prevHash, hash } });
  });
  // Inoltro al SIEM fuori dalla transazione (fire-and-forget, non lancia mai).
  forwardAudit(created);
  return created;
}

// Costanti per le azioni audit — usare sempre queste per coerenza nelle query
export const AUDIT_ACTIONS = {
  // Documenti
  UPLOAD_DOCUMENT:         'UPLOAD_DOCUMENT',
  CREATE_DOCUMENT:         'CREATE_DOCUMENT',
  DELETE_DOCUMENT:         'DELETE_DOCUMENT',
  RESTORE_DOCUMENT:        'RESTORE_DOCUMENT',
  OVERRIDE_EXTRACTION:     'OVERRIDE_EXTRACTION',  // modifica manuale campi estratti

  // Utenti
  CREATE_USER:             'CREATE_USER',
  DELETE_USER:             'DELETE_USER',
  RESTORE_USER:            'RESTORE_USER',
  CHANGE_ROLE:             'CHANGE_ROLE',
  FORCE_EXPIRE_PASSWORD:   'FORCE_EXPIRE_PASSWORD',
  RESET_PASSWORD:          'RESET_PASSWORD',

  // Autenticazione
  AUTH_LOGIN:              'AUTH_LOGIN',
  AUTH_LOGOUT:             'AUTH_LOGOUT',

  // Revisione documenti
  REVIEW_ACTION:           'REVIEW_ACTION',   // approve/reject/send-to-review/feedback

  // Template
  CREATE_TEMPLATE:         'CREATE_TEMPLATE',
  UPDATE_TEMPLATE:         'UPDATE_TEMPLATE',
  DELETE_TEMPLATE:         'DELETE_TEMPLATE',

  // Settings / Permessi
  UPDATE_SETTINGS:         'UPDATE_SETTINGS',
  CHANGE_PERMISSION:       'CHANGE_PERMISSION',

  // Analisi forense
  FORENSIC_OVERRIDE:       'FORENSIC_OVERRIDE',  // sblocco autorizzato di un documento bloccato
  FORENSIC_SKIP:           'FORENSIC_SKIP',      // forense saltato (fonte certificata)
  FORENSIC_REANALYZE:      'FORENSIC_REANALYZE', // ri-esecuzione dell'analisi forense su un documento

  // Accesso ai dati
  EXPORT_DATA:             'EXPORT_DATA',
  QUERY_DOCUMENTS:         'QUERY_DOCUMENTS',
  VIEW_AUDIT_LOG:          'VIEW_AUDIT_LOG',

  // NIS2 — notifica incidenti
  ACN_EXPORT:              'ACN_EXPORT',  // generazione pre-notifica ACN da incident report

  // NIS2 — firma digitale
  SIGN_DOCUMENT:           'SIGN_DOCUMENT',  // firma PAdES on-demand di un documento

  // Pipeline
  CANCEL_PROCESSING:       'CANCEL_PROCESSING',  // stop manuale della pipeline di un documento

  // NIS2 — registro rischi (GRC-lite)
  RISK_CREATE:             'RISK_CREATE',
  RISK_UPDATE:             'RISK_UPDATE',
  RISK_DELETE:             'RISK_DELETE',
};

/**
 * Registra un evento nel log di audit in modo asincrono (fire-and-forget).
 *
 * @param {import('express').Request} req  — request Express (per ip e userAgent)
 * @param {string} action                  — costante AUDIT_ACTIONS
 * @param {string} resourceType            — 'Document' | 'User' | 'DocumentTemplate' | ...
 * @param {string} resourceId              — UUID della risorsa coinvolta
 * @param {object} [payload]               — { old?, new? } snapshot opzionali
 */
export function audit(req, action, resourceType, resourceId, payload = {}) {
  // Fire-and-forget: non await intenzionale. Eventuali errori (incl. accesso fuori
  // contesto tenant → la proxy prisma rigetta) non devono interrompere l'operazione.
  writeChained(buildEntry(req, action, resourceType, resourceId, payload)).catch((err) => {
    log.error({ action, resourceType, resourceId, err: err.message }, 'AuditLog write failed');
  });
}

/**
 * Versione awaitable per contesti in cui è necessaria la certezza della scrittura
 * (es. test di integrazione, export GDPR).
 */
export async function auditSync(req, action, resourceType, resourceId, payload = {}) {
  return writeChained(buildEntry(req, action, resourceType, resourceId, payload));
}
