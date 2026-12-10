import { ExtractorService } from '../../services/extractorService.js';

/**
 * Step `extraction` — estrazione dei campi strutturati.
 * Logica IDENTICA al monolite: il fallimento è FATALE (propaga l'errore;
 * la validation non viene eseguita).
 */
export const key = 'extraction';

export async function run({ documentId, opts = {}, emitStep }) {
  const { provider, model, extractionStrategy } = opts;

  const extractStart = Date.now();
  if (emitStep) emitStep(key, 'running', { progress: 80 });
  try {
    const extractor = new ExtractorService(provider, { model });
    await extractor.extract(documentId, { strategy: extractionStrategy });
    if (emitStep) emitStep(key, 'completed', { progress: 90, duration: Date.now() - extractStart });
  } catch (err) {
    if (emitStep) emitStep(key, 'failed', { error: err.message, duration: Date.now() - extractStart });
    throw err; // Fatal
  }

  return {};
}
