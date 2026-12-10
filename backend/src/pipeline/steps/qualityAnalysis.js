import { DocumentRouter } from '../../services/documentRouter.js';

/**
 * Step `quality_analysis` — analisi qualità/complessità + raccomandazione di routing.
 * Logica IDENTICA al monolite (SCALE-3b: estratto da pipelineOrchestrator senza
 * cambi di comportamento — il golden-master è il guardiano).
 */
export const key = 'quality_analysis';

const documentRouter = new DocumentRouter();

export async function run({ documentId, emitStep }) {
  const analyzeStart = Date.now();
  if (emitStep) emitStep(key, 'running', { progress: 5 });
  const analysis = await documentRouter.analyzeAndRecommend(documentId);
  if (emitStep) emitStep(key, 'completed', { progress: 15, duration: Date.now() - analyzeStart });
  return { analysis };
}
