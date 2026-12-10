import { DocumentRouter } from '../../services/documentRouter.js';

/**
 * Step `text_extraction` — routing OCR/LLM ed estrazione testo.
 * Logica IDENTICA al monolite. `recommendation` arriva dallo step
 * quality_analysis (in-memory nel monolite, children-values nel flow).
 */
export const key = 'text_extraction';

const documentRouter = new DocumentRouter();

export async function run({ documentId, opts = {}, emitStep, recommendation }) {
  const { method, engine, provider, model } = opts;
  const routeStart = Date.now();
  if (emitStep) emitStep(key, 'running', { progress: 20 });
  const routeChoice = {
    method: method || recommendation?.primaryRoute,
    engine: engine || recommendation?.engine,
    provider: provider || process.env.DEFAULT_LLM_PROVIDER,
    model,
  };
  await documentRouter.route(documentId, routeChoice);
  if (emitStep) emitStep(key, 'completed', { progress: 40, duration: Date.now() - routeStart });
  return {};
}
