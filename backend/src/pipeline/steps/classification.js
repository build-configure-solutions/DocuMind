import { ClassifierService } from '../../services/classifierService.js';
import { enforceSignatureGate } from '../../middleware/forensicGate.js';
import { tenantContext } from '../../context.js';
import { prisma } from '../../config/database.js';

/**
 * Step `classification` — classificazione LLM del documento.
 * Logica IDENTICA al monolite, incluso il caso needsReview: l'evento aggiuntivo
 * `completed { needsReview: true }` segnala alla UI lo stop per revisione umana
 * (salvo extractionStrategy FORCED, che prosegue comunque).
 */
export const key = 'classification';

export async function run({ documentId, opts = {}, emitStep }) {
  const { provider, model, extractionStrategy, forcedCategory } = opts;
  const classifyStart = Date.now();
  if (emitStep) emitStep(key, 'running', { progress: 45 });

  // Tipologia forzata (ingestione da ambito "tipologia"): salta la classificazione LLM e imposta
  // direttamente finalCategory. Il template step selezionerà il modello di quella categoria.
  if (forcedCategory) {
    await prisma.document.update({ where: { id: documentId }, data: { finalCategory: forcedCategory } });
    const classification = { category: forcedCategory, needsReview: false, forced: true };
    if (emitStep) emitStep(key, 'completed', { progress: 55, duration: Date.now() - classifyStart });
    const tenantSlug = tenantContext.getStore()?.tenantSlug;
    if (await enforceSignatureGate(documentId, tenantSlug)) {
      if (emitStep) emitStep(key, 'completed', { progress: 55, forensicBlocked: true });
      return { classification, needsReview: false, forensicBlocked: true };
    }
    return { classification, needsReview: false };
  }

  const classifier = new ClassifierService(provider, { model });
  const classification = await classifier.classify(documentId);
  if (emitStep) emitStep(key, 'completed', { progress: 55, duration: Date.now() - classifyStart });

  if (classification.needsReview && extractionStrategy !== 'FORCED') {
    if (emitStep) emitStep(key, 'completed', { progress: 55, needsReview: true });
    return { classification, needsReview: true };
  }

  // Gate forense "firma obbligatoria per categoria": ora la categoria è nota. Opt-in.
  const tenantSlug = tenantContext.getStore()?.tenantSlug;
  if (await enforceSignatureGate(documentId, tenantSlug)) {
    if (emitStep) emitStep(key, 'completed', { progress: 55, forensicBlocked: true });
    return { classification, needsReview: false, forensicBlocked: true };
  }

  return { classification, needsReview: false };
}
