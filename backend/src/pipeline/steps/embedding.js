import { prisma } from '../../config/database.js';
import { ChunkingService } from '../../services/chunkingService.js';
import { EmbeddingService } from '../../services/embeddingService.js';
import { getLogger } from '../../config/logger.js';

/**
 * Step `embedding` — chunking + embedding dei chunk.
 * Logica IDENTICA al monolite (BL-008: con EMBEDDING_DISABLED il chunking gira
 * comunque e lo step risulta `skipped`).
 */
export const key = 'embedding';

const log = getLogger('pipeline:embedding');
const embeddingService = new EmbeddingService();

export async function run({ documentId, opts = {}, emitStep }) {
  const { skipEmbedding = false } = opts;

  const embedStart = Date.now();
  const embeddingDisabled = process.env.EMBEDDING_DISABLED === 'true';
  if (!skipEmbedding) {
    if (emitStep) emitStep(key, 'running', { progress: 70 });
    try {
      const doc = await prisma.document.findUnique({ where: { id: documentId } });
      if (doc?.rawText) {
        const chunkingService = new ChunkingService();
        await chunkingService.chunkDocument(documentId);   // SEMPRE eseguito (anche se embedding disabled)
        if (!embeddingDisabled) {
          await embeddingService.storeChunkEmbeddings(documentId);
        }
      }

      const statusLabel = embeddingDisabled ? 'skipped' : 'completed';
      const details = embeddingDisabled ? { reason: 'EMBEDDING_DISABLED' } : undefined;
      await prisma.processingLog.create({
        data: { documentId, step: 'embedding', status: statusLabel, details, duration: Date.now() - embedStart }
      });

      if (emitStep) emitStep(key, statusLabel, { progress: 75, duration: Date.now() - embedStart, ...(details || {}) });
    } catch (e) {
      log.warn({ err: e.message }, 'Chunking/Embedding failed');
      await prisma.processingLog.create({
        data: { documentId, step: 'embedding', status: 'failed', details: { error: e.message }, duration: Date.now() - embedStart }
      });
      if (emitStep) emitStep(key, 'failed', { error: e.message, duration: Date.now() - embedStart });
    }
  } else {
    if (emitStep) emitStep(key, 'completed', { progress: 75, duration: 0 });
  }

  return {};
}
