import fs from 'fs';
import pdfParse from 'pdf-parse';
import { getLogger } from '../../config/logger.js';
import {
  analyzeMetadata, analyzeRevisions, analyzeActiveContent, computeForensicStatus, parsePdfDate,
  extractXmp, extractRevisionInfo, analyzeRevisionHistory,
} from './pdfForensics.js';
import { verifySignature, verifyImage } from './signatureClient.js';

const log = getLogger('forensicService');

/**
 * Analisi forense Fase 1 (integrità & metadati) — LOCALE, sincrona, nessun costo.
 * Vedi documentation/BACKLOG_FORENSIC.md.
 */

// Stati che "passano" il gate (l'analisi della pipeline può partire).
export const FORENSIC_PASSING_STATES = ['CLEAN', 'INHERITED', 'SKIPPED_CERTIFIED', 'OVERRIDDEN'];

// Stati forensi che BLOCCANO (coda anomalie + guard del flow post-classificazione).
export const FORENSIC_BLOCKING_STATES = ['PENDING', 'WARNING', 'TAMPERED', 'INVALID_SIGNATURE', 'UNVERIFIED', 'UNSIGNED'];
export function isForensicBlocking(status) { return FORENSIC_BLOCKING_STATES.includes(status); }

/**
 * La firma è OBBLIGATORIA per questa categoria ma manca? (gate post-classificazione)
 * Vero se la categoria è tra quelle richieste e il documento non risulta firmato.
 * L'INVALID_SIGNATURE è già bloccante a monte; qui copriamo il caso "non firmato".
 */
export function signatureRequiredViolation(forensicReport, finalCategory, signatureRequiredCategories = []) {
  if (!finalCategory || !Array.isArray(signatureRequiredCategories) || !signatureRequiredCategories.includes(finalCategory)) {
    return false;
  }
  const sig = (forensicReport && typeof forensicReport === 'object') ? forensicReport.signature : null;
  return !sig || sig.status === 'UNSIGNED' || sig.signed === false;
}

/** true se lo stato forense consente l'avvio dell'analisi documentale. */
export function isForensicCleared(status, { blockOnWarning = true } = {}) {
  if (!status) return false;
  if (FORENSIC_PASSING_STATES.includes(status)) return true;
  if (status === 'WARNING' && !blockOnWarning) return true;
  return false;
}

/** true se la sorgente è tra quelle certificate per il tenant (skip forense consentito). */
export function isCertifiedSource(source, certifiedSources = []) {
  return !!source && Array.isArray(certifiedSources) && certifiedSources.includes(source);
}

/** Config forense del tenant dai metadata (con default sicuri). */
export function getForensicConfig(meta = {}) {
  const f = (meta && typeof meta === 'object' && meta.forensic && typeof meta.forensic === 'object') ? meta.forensic : {};
  return {
    enabled: f.enabled === true,                       // opt-in (default OFF)
    blockOnWarning: f.blockOnWarning !== false,         // default: WARNING blocca
    certifiedSources: Array.isArray(f.certifiedSources) ? f.certifiedSources : [],
    signatureCheck: f.signatureCheck === true,          // Fase 2: verifica firma (opt-in)
    signatureRequiredCategories: Array.isArray(f.signatureRequiredCategories) ? f.signatureRequiredCategories : [],
    imageForensics: f.imageForensics === true,          // Fase 3: forense immagine (opt-in)
    copyMove: f.copyMove === true,                       // Fase 3: copy-move (opt-in, più pesante)
  };
}

/**
 * Analizza un file (Fase 1). Ritorna { status, riskLevel, report }.
 * I PDF vengono analizzati (metadati, revisioni, contenuto attivo); i non-PDF passano
 * con analisi limitata (il forense immagine è Fase 3).
 */
export async function analyzeFile(filePath, mimeType) {
  const isPdf = mimeType === 'application/pdf' || /\.pdf$/i.test(filePath || '');
  if (!isPdf) {
    return { status: 'CLEAN', riskLevel: 'none',
      report: { type: 'non-pdf', note: 'Analisi forense PDF non applicabile in Fase 1.', findings: [], phase: 1, analyzedAt: new Date().toISOString() } };
  }
  try {
    const buffer = fs.readFileSync(filePath);
    let info = {};
    try {
      const data = await pdfParse(buffer);
      info = data.info || {};
    } catch (e) {
      log.warn({ err: e.message }, 'Forense: pdf-parse fallito, proseguo con le sole euristiche sui byte');
    }
    const metaFindings = analyzeMetadata(info, extractXmp(buffer));
    const { revisions, findings: revFindings } = analyzeRevisions(buffer);
    const revisionHistory = revisions > 1 ? extractRevisionInfo(buffer) : [];
    const historyFindings = analyzeRevisionHistory(revisionHistory);
    const activeFindings = analyzeActiveContent(buffer);
    const findings = [...metaFindings, ...revFindings, ...historyFindings, ...activeFindings];
    const { status, riskLevel } = computeForensicStatus(findings);

    const report = {
      type: 'pdf',
      metadata: {
        producer: info.Producer || null,
        creator: info.Creator || null,
        author: info.Author || null,
        creationDate: parsePdfDate(info.CreationDate)?.toISOString() || null,
        modDate: parsePdfDate(info.ModDate)?.toISOString() || null,
      },
      revisions,
      revisionHistory,
      findings,
      riskLevel,
      phase: 1,
      analyzedAt: new Date().toISOString(),
    };
    return { status, riskLevel, report };
  } catch (err) {
    log.error({ err: err.message, filePath }, 'Analisi forense fallita');
    return { status: 'UNVERIFIED', riskLevel: 'unknown',
      report: { type: 'error', error: err.message, findings: [], phase: 1, analyzedAt: new Date().toISOString() } };
  }
}

/**
 * Combina lo stato dei metadati con l'esito della firma (Fase 2).
 * Solo `INVALID_SIGNATURE` (manomissione post-firma) sovrascrive: gli altri esiti firma
 * (VALID/UNSIGNED/UNVERIFIED) sono informativi e non bloccano (degrado robusto se il
 * verifier è giù). Il gate "firma obbligatoria per categoria" è un follow-up (la categoria
 * non è nota al momento dell'upload).
 */
export function combineForensicStatus(metaStatus, sig) {
  if (sig && sig.status === 'INVALID_SIGNATURE') return 'INVALID_SIGNATURE';
  return metaStatus;
}

/**
 * Analisi forense completa: metadati (Fase 1) + eventuale verifica firma (Fase 2).
 * opts: { signatureCheck, verifierUrl, timeoutMs }.
 */
export async function analyzeForensic(filePath, mimeType, opts = {}) {
  const name = opts.fileName || filePath || '';
  const meta = await analyzeFile(filePath, mimeType);
  const isPdf = mimeType === 'application/pdf' || /\.pdf$/i.test(name);
  const isP7m = /\.p7m$/i.test(name);
  const isImage = (mimeType || '').startsWith('image/') || /\.(jpe?g|png|tiff?|bmp|webp)$/i.test(name);

  // Fase 3: forense immagine (EXIF + ELA, indizi euristici).
  if (opts.imageForensics && isImage) {
    const img = await verifyImage(filePath, { url: opts.verifierUrl, timeoutMs: opts.timeoutMs, filename: name, copyMove: opts.copyMove });
    const findings = [
      ...(Array.isArray(meta.report.findings) ? meta.report.findings : []),
      ...(Array.isArray(img.findings) ? img.findings : []),
    ];
    const agg = computeForensicStatus(findings);
    return {
      status: agg.status, riskLevel: agg.riskLevel,
      report: { ...meta.report, findings, image: { format: img.format, exif: img.exif, ela: img.ela, jpeg: img.jpeg, c2pa: img.c2pa, copyMove: img.copyMove } },
    };
  }

  // Fase 2: firma digitale (PAdES/CAdES).
  if (!opts.signatureCheck || !(isPdf || isP7m)) return meta;

  const sig = await verifySignature(filePath, { url: opts.verifierUrl, timeoutMs: opts.timeoutMs, filename: name });
  const report = { ...meta.report, signature: sig };
  const findings = Array.isArray(report.findings) ? [...report.findings] : [];
  let riskLevel = meta.riskLevel;

  if (sig.status === 'INVALID_SIGNATURE') {
    findings.push({ code: 'invalid_signature', severity: 'error',
      message: 'Firma digitale non valida: il documento risulta modificato dopo la firma.' });
    riskLevel = 'high';
  } else if (sig.status === 'UNSIGNED') {
    findings.push({ code: 'unsigned', severity: 'info', message: 'Documento privo di firma digitale.' });
  } else if (sig.status === 'UNVERIFIED' || sig.status === 'ERROR') {
    findings.push({ code: 'signature_unverified', severity: 'info',
      message: 'Firma non verificabile (servizio non disponibile o formato non supportato).' });
  }
  const structure = structureFinding(sig);
  if (structure) findings.push(structure);
  report.findings = findings;
  // Stato ricalcolato su TUTTI i findings (metadati + firma + struttura); INVALID_SIGNATURE prevale.
  const agg = computeForensicStatus(findings);
  if (agg.riskLevel === 'medium' && riskLevel !== 'high') riskLevel = 'medium';
  return { status: combineForensicStatus(agg.status, sig), riskLevel, report };
}

/**
 * Struttura PDF non conforme (il verifier ha dovuto aprire il file in modalità tollerante,
 * tipico dei PDF ri-salvati da editor). Su un PDF FIRMATO è un rischio noto (attacchi che
 * sfruttano xref malformate) → WARNING; su un PDF non firmato è solo un'informazione.
 */
export function structureFinding(sig) {
  if (!sig || !sig.structureWarning) return null;
  return sig.signed
    ? { code: 'pdf_structure_anomaly', severity: 'warning', detail: sig.structureWarning,
      message: 'Struttura PDF non conforme in un documento firmato: verificare che il contenuto visualizzato corrisponda a quello firmato.' }
    : { code: 'pdf_structure_anomaly', severity: 'info', detail: sig.structureWarning,
      message: 'Struttura PDF non conforme allo standard (tipico dei file ri-salvati con editor); verifica della firma eseguita in modalità tollerante.' };
}
