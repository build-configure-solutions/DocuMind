import { prisma } from '../../config/database.js';
import { TemplateAgent } from '../../services/templateAgent.js';
import { getLogger } from '../../config/logger.js';

/**
 * Step `template` — assegnazione/generazione del template di estrazione.
 * Logica IDENTICA al monolite, inclusi i casi particolari:
 * - extractionStrategy FORCED + forcedTemplateId (solo full pipeline,
 *   `applyForcedTemplate: true`): assegna il template e POI il ramo skip
 *   produce comunque log+evento `skipped` (comportamento storico, blindato
 *   dal golden — non "correggerlo" qui).
 * - forceTemplateRegenerate: azzera il templateId PRIMA del check.
 */
export const key = 'template';

const log = getLogger('pipeline:template');

export async function run({ documentId, opts = {}, emitStep }) {
  const {
    provider,
    model,
    extractionStrategy,
    forcedTemplateId,
    forceTemplateRegenerate = false,
    applyForcedTemplate = false,
  } = opts;

  let skipTemplate = opts.skipTemplate || false;

  // Ramo FORCED del monolite (runFullPipeline, prima della post-classification)
  if (applyForcedTemplate && extractionStrategy === 'FORCED' && forcedTemplateId) {
    if (emitStep) emitStep(key, 'running', { progress: 60 });
    await prisma.document.update({ where: { id: documentId }, data: { templateId: forcedTemplateId } });
    if (emitStep) emitStep(key, 'completed', { progress: 65, duration: 0, details: { forcedTemplateId } });
    skipTemplate = true;
  }

  let doc = await prisma.document.findUnique({ where: { id: documentId } });
  const category = doc.finalCategory || doc.autoCategory;

  // Se l'utente forza la rigenerazione, azzera il templateId esistente PRIMA del check.
  if (forceTemplateRegenerate && doc.templateId) {
    log.info({ docId: documentId, oldTemplateId: doc.templateId }, 'forceTemplateRegenerate=true → azzero templateId per forzare nuova generazione');
    await prisma.document.update({ where: { id: documentId }, data: { templateId: null } });
    doc = { ...doc, templateId: null };
  }

  const templateStart = Date.now();
  if (!skipTemplate && !doc.templateId) {
    if (emitStep) emitStep(key, 'running', { progress: 60 });
    try {
      if (category && category !== 'altro') {
        const templateAgent = new TemplateAgent(provider, { model });
        await templateAgent.getOrGenerateTemplate(documentId, category, { forceRegenerate: forceTemplateRegenerate });
      }

      const duration = Date.now() - templateStart;
      await prisma.processingLog.create({
        data: { documentId, step: 'template', status: 'completed', duration }
      });
      if (emitStep) emitStep(key, 'completed', { progress: 65, duration });
    } catch (err) {
      log.warn({ err: err.message }, 'Template generation failed');
      const duration = Date.now() - templateStart;
      await prisma.processingLog.create({
        data: { documentId, step: 'template', status: 'failed', details: { error: err.message }, duration }
      });
      if (emitStep) emitStep(key, 'failed', { error: err.message, duration });
    }
  } else {
    // If skipping template generation, log it as skipped
    await prisma.processingLog.create({
      data: { documentId, step: 'template', status: 'skipped', details: { reason: 'Template pre-assegnato o by-pass forzato' }, duration: 0 }
    });
    if (emitStep) emitStep(key, 'skipped', { progress: 65, duration: 0 });
  }

  return {};
}
