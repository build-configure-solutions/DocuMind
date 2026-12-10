import fs from 'fs';
import path from 'path';
import { prisma } from './database.js';
import { getSharedProvider } from '../services/storage/index.js';
import { getLogger } from './logger.js';

/**
 * queueShared.js — SCALE-3b
 *
 * Pezzi CONDIVISI tra il worker monolitico (config/queue.js, job
 * 'process-document' che esegue runFullPipeline) e i worker per-stadio del
 * flow (config/queues.js, un job per step). Estratti 1:1 da queue.js: la
 * parità di comportamento tra le due modalità dipende dal fatto che emit,
 * finalize e contatori batch siano LE STESSE funzioni.
 *
 * Tutte le funzioni assumono di girare DENTRO tenantContext.run(...) — il
 * `prisma` importato è il proxy per-tenant di config/database.js.
 */

const log = getLogger('queueShared');

// ── Canale realtime condiviso (io in-process o redis-emitter, vedi index.js) ──

let queueIo = null;
export function setSharedQueueIO(io) { queueIo = io; }
export function getSharedQueueIO() { return queueIo; }

// ── emitStep "di coda": ProcessingLog + eventi socket ─────────────────────────

/**
 * Crea l'emitStep usato dai job: logga l'evento su ProcessingLog e lo emette
 * ai client (pipeline-step-update per ProcessingPage, global-document-update
 * per l'invalidazione delle liste). Identico al comportamento storico di queue.js.
 */
export function makeQueueEmitStep(documentId) {
  return async (step, status, details = {}) => {
    try {
      const pLog = await prisma.processingLog.create({
        data: { documentId, step, status, details }
      });
      if (queueIo) {
        const payload = { documentId, step, status, details, id: pLog.id, createdAt: pLog.createdAt, timestamp: new Date().toISOString() };
        // Same event name as HTTP route so ProcessingPage renders steps in real time
        queueIo.to(`doc-${documentId}`).emit('pipeline-step-update', { ...payload, step, status, ...details });
        // Broad broadcast so DocumentsPage/DashboardPage can invalidate their queries
        queueIo.emit('global-document-update', { docId: documentId, stepKey: step, status });
      }
    } catch (e) {
      log.error({ err: e.message }, 'Failed to emit/log step');
    }
  };
}

// ── Contatori batch ───────────────────────────────────────────────────────────

/**
 * Update batch job counters atomically in a transaction.
 * Also marks the batch as COMPLETED when processed + failed === total.
 */
export async function updateBatchCounters(documentId, { success }) {
  // Only read the field we need (avoids loading the whole doc)
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    select: { batchJobId: true },
  });
  if (!doc?.batchJobId) return;

  await prisma.$transaction(async (tx) => {
    const updated = await tx.batchJob.update({
      where: { id: doc.batchJobId },
      data: success
        ? { processedFiles: { increment: 1 } }
        : { failedFiles: { increment: 1 } },
      select: { id: true, totalFiles: true, processedFiles: true, failedFiles: true, status: true },
    });
    // Mark as COMPLETED when all files are accounted for
    if (
      updated.status === 'ACTIVE' &&
      updated.totalFiles > 0 &&
      updated.processedFiles + updated.failedFiles >= updated.totalFiles
    ) {
      await tx.batchJob.update({
        where: { id: updated.id },
        data: { status: 'COMPLETED' },
      });
      updated.status = 'COMPLETED';
    }

    if (queueIo) {
      queueIo.to(`batch-${updated.id}`).emit('batch-progress', updated);
    }
  });
}

// ── Finalize post-pipeline (successo) ────────────────────────────────────────

/**
 * Tutto ciò che il worker storico faceva DOPO runFullPipeline: evento finale
 * ricco, scrittura OCR.json/Output.json per i batch, aggiornamento contatori.
 * Nel flow è il processore del job PARENT 'process-document'.
 */
export async function finalizeDocumentJob(documentId) {
  // Fetch the final document state to emit a rich update and write output files
  const finalDoc = await prisma.document.findUnique({
    where: { id: documentId },
    select: {
      id: true, status: true, reviewStatus: true, finalCategory: true,
      originalName: true, rawText: true, extractedFields: true, batchJobId: true,
      fascicoloId: true, fascicolo: { select: { codice: true, nome: true } },
    },
  });

  // Emit a final full-document update so DocumentsPage updates disposition column
  if (queueIo && finalDoc) {
    queueIo.emit('global-document-update', {
      docId: documentId,
      status: finalDoc.status,
      reviewStatus: finalDoc.reviewStatus,
      finalCategory: finalDoc.finalCategory,
    });
  }

  const pipelineCompleted = finalDoc?.status === 'COMPLETED';

  // Write OCR.json + Output.json only when pipeline ran to completion
  if (!pipelineCompleted) {
    log.info({ documentId, status: finalDoc?.status }, 'Pipeline not COMPLETED — skipping output file write');
  } else if (!finalDoc?.batchJobId) {
    log.debug({ documentId }, 'Document has no batchJobId — not a batch document, skipping output write');
  } else {
    try {
      const batchJob = await prisma.batchJob.findUnique({
        where: { id: finalDoc.batchJobId },
        select: { outputFolder: true, sourceType: true, structure: true },
      });

      const isAnomaly = finalDoc.reviewStatus === 'BATCH_ANOMALY';
      const subFolder = isAnomaly ? 'export_KO' : 'export_OK';
      // In modalità "cartella di fascicoli" l'output viene suddiviso per fascicolo:
      // <output>/<fascicolo>/export_OK|KO/...
      const fascFolder = (batchJob?.structure === 'fascicoli' && finalDoc.fascicolo)
        ? (finalDoc.fascicolo.codice || finalDoc.fascicolo.nome || '').replace(/[^a-zA-Z0-9_-]/g, '_')
        : null;
      const safeName = (finalDoc.originalName || documentId)
        .replace(/\.[^.]+$/, '')       // strip extension
        .replace(/[^a-z0-9_-]/gi, '_') // sanitise
        .toLowerCase();

      const ocrJson = JSON.stringify(
        { filename: finalDoc.originalName, ocr_result: finalDoc.rawText }, null, 2
      );
      const outputJson = JSON.stringify(
        { filename: finalDoc.originalName, extracted_fields: finalDoc.extractedFields || {}, review_status: finalDoc.reviewStatus }, null, 2
      );

      // ── Output su storage remoto (per batch job con sourceType === 'blob') ──
      const storageProvider = getSharedProvider();
      if (batchJob?.sourceType === 'blob' && storageProvider.isRemote && storageProvider.isConfigured) {
        const blobPrefix = fascFolder ? `output/${fascFolder}/${subFolder}` : `output/${subFolder}`;
        const ocrBlobName = `${blobPrefix}/${safeName}_ocr.json`;
        const outputBlobName = `${blobPrefix}/${safeName}_output.json`;
        log.info({ documentId, blobPrefix, backend: storageProvider.name, reviewStatus: finalDoc.reviewStatus }, 'Uploading output JSON to remote storage…');
        await storageProvider.uploadBuffer(ocrBlobName, ocrJson);
        await storageProvider.uploadBuffer(outputBlobName, outputJson);
        log.info({ documentId, ocrBlobName, outputBlobName }, 'Remote output JSON uploaded successfully');

      // ── Local filesystem output ───────────────────────────────────────────
      } else if (batchJob?.outputFolder) {
        const outDir = fascFolder
          ? path.join(batchJob.outputFolder, fascFolder, subFolder)
          : path.join(batchJob.outputFolder, subFolder);
        log.info({ documentId, outDir, reviewStatus: finalDoc.reviewStatus }, 'Writing output JSON files…');
        if (!fs.existsSync(outDir)) {
          fs.mkdirSync(outDir, { recursive: true });
          log.info({ outDir }, 'Created output directory');
        }
        const ocrPath = path.join(outDir, `${safeName}_ocr.json`);
        const outputPath = path.join(outDir, `${safeName}_output.json`);
        fs.writeFileSync(ocrPath, ocrJson);
        fs.writeFileSync(outputPath, outputJson);
        log.info({ documentId, ocrPath, outputPath, subFolder }, 'Output JSON files written successfully');

      } else {
        log.info({ documentId, batchJobId: finalDoc.batchJobId, sourceType: batchJob?.sourceType },
          'Batch job has no outputFolder configured and is not blob — skipping output file write');
      }
    } catch (exportErr) {
      log.error({ err: exportErr.message, stack: exportErr.stack, documentId }, 'Failed to write output JSON');
    }
  }

  await updateBatchCounters(documentId, { success: pipelineCompleted }).catch(err => {
    log.error({ err: err.message, documentId }, 'Failed to update batch counters');
  });

  return { pipelineCompleted, status: finalDoc?.status };
}

// ── Finalize di FALLIMENTO ────────────────────────────────────────────────────

/**
 * Percorso d'errore del worker storico: evento FAILED + contatore batch.
 * Nel flow viene invocato dallo stage worker all'ULTIMO tentativo fallito
 * di uno step (il parent fallisce via failParentOnFailure senza essere
 * processato, quindi senza doppio conteggio).
 */
export async function failureFinalize(documentId) {
  if (queueIo) {
    queueIo.emit('global-document-update', { docId: documentId, status: 'FAILED' });
  }
  await updateBatchCounters(documentId, { success: false }).catch(() => {});
}

// ── Finalize di CANCELLAZIONE (stop richiesto dall'utente) ────────────────────

/**
 * Percorso di stop: il documento è già in CANCELLED (markCancelled). Qui solo
 * evento realtime + contatore batch (conta come non-successo, così il batch si
 * chiude senza restare appeso). NON è un fallimento → niente retry.
 */
export async function cancelFinalize(documentId) {
  if (queueIo) {
    queueIo.emit('global-document-update', { docId: documentId, status: 'CANCELLED' });
  }
  await updateBatchCounters(documentId, { success: false }).catch(() => {});
}
