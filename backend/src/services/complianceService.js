import { prisma } from '../config/database.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('complianceService');

/**
 * Resolve a dot-notation path in a nested object.
 * e.g. getNestedValue({a:{b:1}}, "a.b") => 1
 */
/**
 * Find a key in obj that best matches the search key using 3 strategies:
 * 1. Exact match
 * 2. Case-insensitive match
 * 3. Token-subsequence match: all underscore-tokens of searchKey appear
 *    in order inside the candidate key (handles inserted words like "situazione")
 *    Prefers the candidate with fewest extra tokens (most specific match).
 */
function findKey(obj, searchKey) {
  const keys = Object.keys(obj);
  // 1. Exact
  if (obj[searchKey] !== undefined) return searchKey;
  // 2. Case-insensitive
  const lower = searchKey.toLowerCase();
  const ciMatch = keys.find(k => k.toLowerCase() === lower);
  if (ciMatch !== undefined) return ciMatch;
  // 3. Token subsequence
  const tokens = lower.split('_').filter(Boolean);
  let best = null;
  let bestExtra = Infinity;
  for (const k of keys) {
    const kTokens = k.toLowerCase().split('_').filter(Boolean);
    let idx = 0;
    let matched = true;
    for (const t of tokens) {
      const pos = kTokens.indexOf(t, idx);
      if (pos === -1) { matched = false; break; }
      idx = pos + 1;
    }
    if (matched) {
      const extra = kTokens.length - tokens.length;
      if (extra < bestExtra) { bestExtra = extra; best = k; }
    }
  }
  return best; // null if nothing found
}

function getNestedValue(obj, path, debugLabel) {
  if (!obj || !path) return undefined;
  const segments = path.split('.');
  let curr = obj;
  for (const key of segments) {
    if (curr === null || curr === undefined || typeof curr !== 'object') {
      if (debugLabel) log.debug({ label: debugLabel, segment: key, currType: typeof curr }, '[compliance debug] traversal stopped — not an object');
      return undefined;
    }
    const resolved = findKey(curr, key);
    if (debugLabel) {
      const availableKeys = Object.keys(curr).slice(0, 10);
      log.debug({ label: debugLabel, segment: key, resolved, availableKeys }, '[compliance debug] segment lookup');
    }
    if (resolved === null) return undefined;
    curr = curr[resolved];
  }
  return curr;
}

/**
 * Evaluate a single control against the extracted fields.
 * Returns { passed, actualValue, message }
 */
function evaluateControl(control, extractedFields) {
  const raw = getNestedValue(extractedFields, control.fieldPath, control.name);
  const isEmpty = raw === null || raw === undefined || raw === '' || raw === 'N/D' || raw === '—';
  const actualValue = raw !== undefined && raw !== null ? String(raw) : null;

  switch (control.operator) {
    case 'not_null':
      return isEmpty
        ? { passed: false, actualValue, message: `Campo "${control.fieldPath}" è ${raw === undefined ? 'assente' : 'null/vuoto'} — valore obbligatorio mancante` }
        : { passed: true,  actualValue, message: `Campo "${control.fieldPath}" valorizzato: ${actualValue}` };

    case 'is_null':
      return isEmpty
        ? { passed: true,  actualValue, message: `Campo "${control.fieldPath}" è assente/null come atteso` }
        : { passed: false, actualValue, message: `Campo "${control.fieldPath}" dovrebbe essere assente ma vale: ${actualValue}` };

    case 'equals': {
      const match = !isEmpty && String(raw) === String(control.value);
      return match
        ? { passed: true,  actualValue, message: `"${control.fieldPath}" = ${actualValue} — corrispondenza esatta` }
        : { passed: false, actualValue, message: `"${control.fieldPath}" vale "${actualValue ?? 'null'}", atteso "${control.value}"` };
    }

    case 'not_equals': {
      const mismatch = isEmpty || String(raw) !== String(control.value);
      return mismatch
        ? { passed: true,  actualValue, message: `"${control.fieldPath}" = ${actualValue ?? 'null'} — diverso da "${control.value}"` }
        : { passed: false, actualValue, message: `"${control.fieldPath}" vale "${actualValue}" che non dovrebbe essere presente` };
    }

    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      if (isEmpty) return { passed: false, actualValue: null, message: `Campo "${control.fieldPath}" assente — confronto numerico non eseguibile` };
      const num = parseFloat(raw);
      const threshold = parseFloat(control.value);
      if (isNaN(num)) return { passed: false, actualValue, message: `"${control.fieldPath}" non è numerico: ${actualValue}` };
      const ops = { gt: num > threshold, gte: num >= threshold, lt: num < threshold, lte: num <= threshold };
      const symbols = { gt: '>', gte: '>=', lt: '<', lte: '<=' };
      return ops[control.operator]
        ? { passed: true,  actualValue, message: `${actualValue} ${symbols[control.operator]} ${threshold} — condizione rispettata` }
        : { passed: false, actualValue, message: `${actualValue} non ${symbols[control.operator]} ${threshold} — condizione violata` };
    }

    case 'contains': {
      if (isEmpty) return { passed: false, actualValue: null, message: `Campo "${control.fieldPath}" assente` };
      const found = String(raw).toLowerCase().includes(String(control.value).toLowerCase());
      return found
        ? { passed: true,  actualValue, message: `"${control.fieldPath}" contiene "${control.value}"` }
        : { passed: false, actualValue, message: `"${control.fieldPath}" = "${actualValue}" non contiene "${control.value}"` };
    }

    case 'regex': {
      if (isEmpty) return { passed: false, actualValue: null, message: `Campo "${control.fieldPath}" assente — regex non applicabile` };
      try {
        const match = new RegExp(control.value).test(String(raw));
        return match
          ? { passed: true,  actualValue, message: `"${actualValue}" corrisponde al pattern` }
          : { passed: false, actualValue, message: `"${actualValue}" non corrisponde al pattern "${control.value}"` };
      } catch {
        return { passed: false, actualValue, message: `Regex non valida: ${control.value}` };
      }
    }

    default:
      return { passed: false, actualValue, message: `Operatore sconosciuto: ${control.operator}` };
  }
}

/**
 * Run all applicable compliance controls against a document's extracted fields.
 * Upserts ComplianceResult records and returns the results array.
 */
export async function runComplianceChecks(documentId) {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: { extractedFields: true, finalCategory: true, autoCategory: true },
  });

  if (!document?.extractedFields) {
    log.debug({ documentId }, 'No extractedFields — skipping compliance checks');
    return [];
  }

  const category = document.finalCategory || document.autoCategory;

  // 2.1: controlli applicabili = quelli globali (categories vuoto) + quelli che includono
  // la categoria del documento. Se il documento non ha categoria, solo i globali.
  const orFilters = [{ categories: { isEmpty: true } }];
  if (category) orFilters.push({ categories: { has: category } });
  const controls = await prisma.complianceControl.findMany({
    where: { enabled: true, OR: orFilters },
  });

  if (controls.length === 0) {
    log.debug({ documentId, category }, 'No compliance controls defined');
    return [];
  }

  const results = [];

  for (const control of controls) {
    const { passed, actualValue, message } = evaluateControl(control, document.extractedFields);

    await prisma.complianceResult.upsert({
      where: { documentId_controlId: { documentId, controlId: control.id } },
      create: { documentId, controlId: control.id, passed, actualValue, message },
      update: { passed, actualValue, message },
    });

    results.push({ controlId: control.id, name: control.name, severity: control.severity, passed, actualValue, message });
  }

  const failedCount = results.filter(r => !r.passed).length;
  log.info({ documentId, total: controls.length, failed: failedCount }, 'Compliance checks completed');

  return results;
}

/**
 * Ricalcola il reviewStatus di un documento in base all'esito compliance corrente.
 *
 * Usato quando la compliance viene (ri)eseguita FUORI dallo step di validazione (es. pulsante
 * "riesegui controllo"): senza questo, il ComplianceResult si aggiorna ma il reviewStatus resta
 * quello deciso a suo tempo dalla validazione (bug: controllo creato dopo → doc bloccato).
 *
 * Semantica (coerente con validationAgent): serve almeno un controllo APPLICABILE.
 *  - tutti passano → APPROVED · almeno uno fallisce → BATCH_ANOMALY.
 * Transiziona SOLO dagli stati "macchina" (UNDER_EVALUATION/BATCH_ANOMALY): NON sovrascrive le
 * decisioni umane (APPROVED/REJECTED) né i documenti già inviati a revisione (UNDER_REVIEW).
 *
 * @param {string} documentId
 * @param {Array} results output di runComplianceChecks(documentId)
 * @returns {Promise<string|null>} il nuovo reviewStatus se cambiato, altrimenti null
 */
export async function recomputeReviewStatusFromCompliance(documentId, results) {
  if (!results || results.length === 0) return null; // nessun controllo applicabile → non tocco lo stato
  const doc = await prisma.document.findUnique({ where: { id: documentId }, select: { reviewStatus: true } });
  if (!doc || !['UNDER_EVALUATION', 'BATCH_ANOMALY'].includes(doc.reviewStatus)) return null;
  const next = results.some(r => !r.passed) ? 'BATCH_ANOMALY' : 'APPROVED';
  if (next === doc.reviewStatus) return null;
  await prisma.document.update({ where: { id: documentId }, data: { reviewStatus: next } });
  log.info({ documentId, from: doc.reviewStatus, to: next }, 'reviewStatus ricalcolato da compliance');
  return next;
}

/**
 * Applica un controllo ai documenti idonei GIÀ elaborati (stessa categoria, COMPLETED, con campi
 * estratti) e ne ricalcola il reviewStatus. Usato da create/update/riesegui di un controllo, così
 * definire o modificare una regola ri-valuta subito l'archivio esistente (senza rilanciare la pipeline).
 * @returns {Promise<{processed:number, updated:number}>}
 */
export async function applyControlToExistingDocuments(control) {
  const docs = await prisma.document.findMany({
    where: {
      status: 'COMPLETED',
      extractedFields: { not: null },
      ...(control?.categories?.length ? { finalCategory: { in: control.categories } } : {}),
    },
    select: { id: true },
  });
  let processed = 0;
  let updated = 0;
  for (const doc of docs) {
    const results = await runComplianceChecks(doc.id);
    const next = await recomputeReviewStatusFromCompliance(doc.id, results);
    if (next) updated++;
    processed++;
  }
  return { processed, updated };
}
