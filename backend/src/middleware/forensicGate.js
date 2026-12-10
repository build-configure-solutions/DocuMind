import { prisma, systemPrisma } from '../config/database.js';
import { getForensicConfig, isForensicCleared, signatureRequiredViolation } from '../services/forensic/forensicService.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('forensicGate');

/** Config forense del tenant (dai metadata di sistema), con default sicuri. */
export async function getTenantForensicConfig(tenantSlug) {
  try {
    const t = await systemPrisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { metadata: true } });
    const meta = (t?.metadata && typeof t.metadata === 'object') ? t.metadata : {};
    return getForensicConfig(meta);
  } catch {
    return getForensicConfig({});
  }
}

/**
 * Gate "firma obbligatoria per categoria" (Fase 2) — eseguito DOPO la classificazione,
 * quando la categoria è nota. Se la categoria richiede la firma e il documento non risulta
 * firmato, imposta forensicStatus='UNSIGNED' (bloccante) + finding e ritorna true (→ la
 * pipeline si ferma, downstream no-op). Opt-in: no-op se forense/firma/categorie non configurate.
 */
export async function enforceSignatureGate(documentId, tenantSlug) {
  try {
    const cfg = await getTenantForensicConfig(tenantSlug);
    if (!cfg.enabled || !cfg.signatureCheck || !cfg.signatureRequiredCategories.length) return false;

    const doc = await prisma.document.findUnique({
      where: { id: documentId },
      select: { finalCategory: true, forensicReport: true },
    });
    if (!doc || !signatureRequiredViolation(doc.forensicReport, doc.finalCategory, cfg.signatureRequiredCategories)) {
      return false;
    }

    const report = (doc.forensicReport && typeof doc.forensicReport === 'object') ? doc.forensicReport : {};
    const findings = Array.isArray(report.findings) ? [...report.findings] : [];
    findings.push({ code: 'signature_required_missing', severity: 'error',
      message: `Firma digitale obbligatoria per la categoria "${doc.finalCategory}" ma assente.` });
    await prisma.document.update({
      where: { id: documentId },
      data: { forensicStatus: 'UNSIGNED', forensicReport: { ...report, findings } },
    });
    log.info({ documentId, category: doc.finalCategory }, 'Gate firma obbligatoria: documento bloccato (firma assente)');
    return true;
  } catch (err) {
    log.warn({ err: err.message, documentId }, 'enforceSignatureGate fallito (non blocco)');
    return false;
  }
}

/**
 * Gate forense: blocca l'avvio dell'analisi se il controllo forense ha rilevato anomalie.
 * OPT-IN e non invasivo:
 *  - forense disabilitato per il tenant → no-op (core e golden invariati);
 *  - documento senza stato forense (caricato col forense spento) → passa;
 *  - stato che passa (CLEAN/INHERITED/SKIPPED_CERTIFIED/OVERRIDDEN, e WARNING se non blocca) → passa;
 *  - altrimenti → 423 Locked con code FORENSIC_BLOCKED.
 */
export async function assertForensicCleared(req, res, next) {
  try {
    const doc = await prisma.document.findUnique({
      where: { id: req.params.id },
      select: { forensicStatus: true },
    });
    if (!doc || !doc.forensicStatus) return next();

    const cfg = await getTenantForensicConfig(req.tenantSlug);
    if (!cfg.enabled) return next();
    if (isForensicCleared(doc.forensicStatus, { blockOnWarning: cfg.blockOnWarning })) return next();

    return res.status(423).json({
      error: 'Analisi non consentita: il controllo forense ha rilevato anomalie da gestire.',
      code: 'FORENSIC_BLOCKED',
      forensicStatus: doc.forensicStatus,
    });
  } catch (err) {
    next(err);
  }
}
