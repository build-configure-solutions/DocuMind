import { prisma } from '../config/database.js';
import { getLogger } from '../config/logger.js';

/**
 * Cancellazione cooperativa della pipeline (stop di un documento).
 *
 * Non si può uccidere una chiamata OCR/LLM a metà: la cancellazione è "graceful"
 * e avviene ai CONFINI degli step. La richiesta è persistita su
 * Document.cancelRequestedAt; orchestratore (monolith) e stage worker (flow)
 * controllano il flag fra uno step e l'altro e si fermano.
 *
 * Assume di girare dentro tenantContext.run(...): il `prisma` è il proxy per-tenant.
 */
const log = getLogger('cancellation');

export class PipelineCancelledError extends Error {
  constructor(documentId) {
    super(`Pipeline cancellata: ${documentId}`);
    this.name = 'PipelineCancelledError';
    this.cancelled = true;
    this.documentId = documentId;
  }
}

/** True se è stato richiesto lo stop per il documento. */
export async function isCancelRequested(documentId) {
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    select: { cancelRequestedAt: true },
  });
  return !!doc?.cancelRequestedAt;
}

/** Transita il documento a CANCELLED (idempotente) e logga lo stop. */
export async function markCancelled(documentId) {
  const doc = await prisma.document.findUnique({ where: { id: documentId }, select: { status: true } });
  if (!doc || doc.status === 'CANCELLED') return;
  await prisma.document.update({ where: { id: documentId }, data: { status: 'CANCELLED' } });
  await prisma.processingLog.create({
    data: { documentId, step: 'cancelled', status: 'cancelled', details: {} },
  }).catch(() => { /* il log è best-effort */ });
  log.info({ documentId }, 'Pipeline cancellata dall\'utente');
}

/**
 * Checkpoint per il percorso MONOLITE: se è richiesto lo stop marca CANCELLED,
 * emette l'evento e lancia PipelineCancelledError per interrompere la sequenza.
 */
export async function checkpoint(documentId, emitStep) {
  if (await isCancelRequested(documentId)) {
    await markCancelled(documentId);
    if (emitStep) { try { await emitStep('cancelled', 'cancelled', {}); } catch { /* noop */ } }
    throw new PipelineCancelledError(documentId);
  }
}
