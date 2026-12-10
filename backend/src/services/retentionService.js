/**
 * retentionService.js — Sprint 2.1
 *
 * Esegue il hard-delete periodico dei record soft-deleted che hanno superato
 * il periodo di retention configurato (DOCUMENT_RETENTION_DAYS, default 90).
 *
 * Il servizio viene avviato al boot del backend e gira ogni 24 ore.
 * Configurazione via env:
 *   DOCUMENT_RETENTION_DAYS  — giorni prima dell'hard delete (0 = disabilitato)
 */

import fs from 'fs';
import { tenantManager } from './tenantManager.js';
import { systemPrisma } from '../config/database.js';
import { tenantContext } from '../context.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('retentionService');

const RETENTION_DAYS = parseInt(process.env.DOCUMENT_RETENTION_DAYS ?? '90', 10);
const RUN_INTERVAL_MS = 24 * 60 * 60 * 1000; // ogni 24 ore

/**
 * Esegue il purge per un singolo tenant.
 * @param {string} tenantSlug
 */
async function purgeForTenant(tenantSlug) {
  // Fase 5: retention per-tenant (documentsPolicy.trashRetentionDays) con fallback al default env.
  let days = RETENTION_DAYS;
  try {
    const t = await systemPrisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { metadata: true } });
    const dp = (t?.metadata && typeof t.metadata === 'object') ? t.metadata.documentsPolicy : null;
    if (dp && Number.isFinite(dp.trashRetentionDays)) days = dp.trashRetentionDays;
  } catch { /* usa default env */ }
  if (days <= 0) return;

  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  let { prisma } = await tenantManager.getTenantClient(tenantSlug);

  // Hard delete documenti scaduti (cascata su chunks, logs, compliance, ecc.)
  const docs = await prisma.document.findMany({
    where: { deletedAt: { not: null, lte: cutoff } },
    select: { id: true, filePath: true, blobUrl: true, deletedAt: true },
  });

  if (docs.length === 0) return;

  log.info({ tenantSlug, count: docs.length, cutoff }, 'Retention: hard-deleting expired documents');

  for (const doc of docs) {
    try {
      // Rimuovi file fisico se esiste
      if (doc.filePath && fs.existsSync(doc.filePath)) {
        fs.unlinkSync(doc.filePath);
      }

      // Hard delete: bypassa il middleware soft-delete usando $executeRaw
      // oppure passando deletedAt esplicito nel where per forzare il lookup
      await prisma.$executeRawUnsafe(
        `DELETE FROM "Document" WHERE id = $1`,
        doc.id,
      );
    } catch (err) {
      log.error({ tenantSlug, docId: doc.id, err: err.message }, 'Retention: failed to hard-delete document');
    }
  }

  // Hard delete utenti disattivati scaduti
  const expiredUsers = await prisma.user.findMany({
    where: { deletedAt: { not: null, lte: cutoff } },
    select: { id: true, username: true },
  });

  for (const user of expiredUsers) {
    try {
      await prisma.$executeRawUnsafe(`DELETE FROM "User" WHERE id = $1`, user.id);
      log.info({ tenantSlug, username: user.username }, 'Retention: hard-deleted expired user');
    } catch (err) {
      log.error({ tenantSlug, userId: user.id, err: err.message }, 'Retention: failed to hard-delete user');
    }
  }
}

/**
 * Esegue il purge su tutti i tenant attivi.
 */
async function runRetentionPurge() {
  // Il default env può essere 0 (globale off), ma i singoli tenant possono impostare
  // trashRetentionDays > 0 dalla policy → iteriamo sempre e decide purgeForTenant.
  log.info({ retentionDaysDefault: RETENTION_DAYS }, 'Retention purge avviato');

  let tenants = [];
  try {
    tenants = await systemPrisma.tenant.findMany({
      where: { isActive: true },
      select: { slug: true },
    });
  } catch (err) {
    log.error({ err: err.message }, 'Retention: impossibile ottenere la lista tenant');
    return;
  }

  for (const { slug } of tenants) {
    try {
      await tenantContext.run({ prisma: null, pool: null }, async () => {
        await purgeForTenant(slug);
      });
    } catch (err) {
      log.error({ tenantSlug: slug, err: err.message }, 'Retention: errore su tenant');
    }
  }

  log.info('Retention purge completato');
}

/**
 * Avvia il job di retention. Gira subito al boot, poi ogni 24 ore.
 */
export function startRetentionJob() {
  // Avviato sempre: anche con default env 0, i singoli tenant possono abilitare la retention dalla policy.
  log.info({ retentionDaysDefault: RETENTION_DAYS, intervalHours: 24 }, 'Retention job avviato');

  // Prima esecuzione dopo 1 minuto dal boot (evita conflitti con la startup)
  setTimeout(() => {
    runRetentionPurge();
    setInterval(runRetentionPurge, RUN_INTERVAL_MS);
  }, 60_000);
}

// ─── Sprint 3.2: Monthly Quota Reset ─────────────────────────────────────────

/**
 * Controlla se siamo nel primo giorno del mese rispetto a `quotaResetAt`
 * In tal caso esegue il reset. Viene chiamato ogni ora.
 * Resetta i contatori mensili per tutti i tenant e aggiorna quotaResetAt.
 */
async function runQuotaReset() {
  log.info('Quota mensile: reset contatori avviato');
  try {
    const firstOfNextMonth = new Date(Date.UTC(
      new Date().getUTCFullYear(),
      new Date().getUTCMonth() + 2, // prossimo reset = tra un mese
      1, 0, 0, 0,
    ));
    const { count } = await systemPrisma.tenant.updateMany({
      data: {
        currentMonthTokens: 0,
        currentMonthPages:  0,
        quotaResetAt:       firstOfNextMonth,
      },
    });
    log.info({ count }, 'Quota mensile: reset completato');
  } catch (err) {
    log.error({ err: err.message }, 'Quota mensile: reset fallito');
  }
}

/**
 * Avvia il job di reset quota mensile.
 * Controlla ogni ora se è il momento di resettare.
 */
export function startQuotaResetJob() {
  log.info('Quota reset job schedulato (controllo orario)');

  setInterval(async () => {
    // Cerchiamo un qualsiasi tenant per capire se è il momento del reset
    const anyTenant = await systemPrisma.tenant.findFirst({ select: { quotaResetAt: true } });
    if (!anyTenant) return;

    // Se la data di reset (quotaResetAt) è passata, lanciamo il reset
    if (anyTenant.quotaResetAt && new Date() >= anyTenant.quotaResetAt) {
      runQuotaReset();
    }
  }, 60 * 60 * 1000); // 1 ora
}
