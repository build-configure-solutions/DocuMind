import { prisma } from '../../config/database.js';
import { ValidationAgent } from '../../services/validationAgent.js';

/**
 * Step `validation` — validazione dei campi estratti.
 * Logica IDENTICA al monolite: NON fatale (anche in caso di errore il
 * documento passa a COMPLETED, con evento `failed`).
 */
export const key = 'validation';

export async function run({ documentId, opts = {}, emitStep }) {
  const { provider, model, extractionStrategy } = opts;

  const valStart = Date.now();
  if (emitStep) emitStep(key, 'running', { progress: 95 });
  try {
    const validator = new ValidationAgent(provider, { model });
    await validator.validate(documentId);

    // Set status to COMPLETED and save extraction strategy used
    await prisma.document.update({
      where: { id: documentId },
      data: {
        status: 'COMPLETED',
        processedAt: new Date(),
        lastExtractionStrategy: extractionStrategy || 'AUTO',
      },
    });

    if (emitStep) emitStep(key, 'completed', { progress: 100, duration: Date.now() - valStart });
  } catch (err) {
    await prisma.document.update({
      where: { id: documentId },
      data: { status: 'COMPLETED', processedAt: new Date(), lastExtractionStrategy: extractionStrategy || 'AUTO' },
    });
    if (emitStep) emitStep(key, 'failed', { error: err.message, duration: Date.now() - valStart });
    // Non-fatal
  }

  return {};
}
