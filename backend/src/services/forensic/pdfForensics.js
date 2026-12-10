/**
 * Analizzatori forensi PDF — Fase 1 (integrità & metadati).
 *
 * Tutto LOCALE e deterministico (nessun costo LLM/OCR, nessuna rete): parsing dei metadati
 * `/Info`/XMP e scansione dei byte per revisioni incrementali e contenuto attivo. La verifica
 * crittografica della firma digitale è demandata alla Fase 2 (microservizio dedicato).
 *
 * Funzioni PURE (input → findings) per essere unit-testabili senza dipendenze.
 * Un "finding" = { code, severity: 'info'|'warning'|'error', message, ...extra }.
 */

/** Parsa una data PDF "D:YYYYMMDDHHmmSS±HH'mm'" → Date UTC, o null. */
export function parsePdfDate(s) {
  if (!s || typeof s !== 'string') return null;
  const m = s.match(/D?:?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?/);
  if (!m) return null;
  const [, y, mo = '01', d = '01', h = '00', mi = '00', se = '00'] = m;
  const dt = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(se)));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/**
 * Anomalie nei metadati documentali (date e software di produzione).
 * @param {object} info - dizionario /Info di pdf-parse (CreationDate, ModDate, Producer, Creator, …)
 * @param {string} [xmpRaw] - XMP grezzo (stringa), se disponibile
 */
export function analyzeMetadata(info = {}, xmpRaw = '') {
  const findings = [];
  const created = parsePdfDate(info?.CreationDate);
  const modified = parsePdfDate(info?.ModDate);

  if (created && modified) {
    if (modified.getTime() < created.getTime()) {
      findings.push({ code: 'mod_before_create', severity: 'warning',
        message: `Data di modifica (${modified.toISOString()}) precedente alla creazione (${created.toISOString()}): metadati incoerenti.` });
    } else if (modified.getTime() > created.getTime()) {
      findings.push({ code: 'modified_after_creation', severity: 'info',
        message: `Documento modificato dopo la creazione (${modified.toISOString()}).` });
    }
  }
  if (!created) {
    findings.push({ code: 'missing_creation_date', severity: 'info', message: 'Data di creazione assente nei metadati.' });
  }

  // Software multipli che hanno toccato il file (indizio di ri-elaborazione): da XMP History.
  if (xmpRaw && typeof xmpRaw === 'string') {
    const agents = new Set((xmpRaw.match(/stEvt:softwareAgent>([^<]+)</g) || [])
      .map((s) => s.replace(/stEvt:softwareAgent>|</g, '').trim()).filter(Boolean));
    if (agents.size > 1) {
      findings.push({ code: 'multiple_producers', severity: 'warning',
        message: `Il file è stato elaborato da più software (${agents.size}): ${[...agents].join(', ')}.`, agents: [...agents] });
    }
  }
  return findings;
}

/**
 * Revisioni incrementali del PDF (ogni salvataggio/aggiornamento appende un %%EOF).
 * >1 = il file è stato modificato dopo la prima stesura (può essere legittimo: firma,
 * annotazioni — ma è un dato forense da segnalare).
 * @param {Buffer|string} buffer
 */
export function analyzeRevisions(buffer) {
  const text = Buffer.isBuffer(buffer) ? buffer.toString('latin1') : String(buffer || '');
  const revisions = (text.match(/%%EOF/g) || []).length;
  const findings = [];
  if (revisions > 1) {
    findings.push({ code: 'incremental_updates', severity: 'info', count: revisions,
      message: `Il PDF contiene ${revisions} revisioni incrementali (modificato dopo la creazione iniziale).` });
  }
  return { revisions, findings };
}

/** Decodifica una stringa letterale PDF: escape (\n, \(, \\, \ddd ottale) e UTF-16BE con BOM. */
export function decodePdfLiteral(raw) {
  if (raw == null) return null;
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c !== '\\') { out += c; continue; }
    const n = raw[i + 1];
    if (n === undefined) break;
    if (/[0-7]/.test(n)) {
      const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)[0];
      out += String.fromCharCode(parseInt(oct, 8));
      i += oct.length;
      continue;
    }
    const map = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
    out += map[n] !== undefined ? map[n] : (n === '\r' || n === '\n' ? '' : n);
    i += 1;
  }
  return decodeUtf16IfBom(out);
}

function decodeUtf16IfBom(s) {
  if (s.length >= 2 && s.charCodeAt(0) === 0xfe && s.charCodeAt(1) === 0xff) {
    let r = '';
    for (let i = 2; i + 1 < s.length; i += 2) r += String.fromCharCode((s.charCodeAt(i) << 8) | s.charCodeAt(i + 1));
    return r;
  }
  return s;
}

function decodePdfHex(hex) {
  const h = String(hex || '').replace(/\s+/g, '');
  let s = '';
  for (let i = 0; i + 1 < h.length; i += 2) s += String.fromCharCode(parseInt(h.slice(i, i + 2), 16));
  return decodeUtf16IfBom(s);
}

/** Ultimo valore della chiave /Key (stringa letterale o esadecimale) in un segmento di testo PDF. */
function lastPdfString(segment, key) {
  const re = new RegExp(`/${key}\\s*(?:\\(((?:\\\\.|[^\\\\)])*)\\)|<([0-9A-Fa-f\\s]*)>)`, 'g');
  let m; let last = null;
  while ((m = re.exec(segment)) !== null) last = m[1] !== undefined ? decodePdfLiteral(m[1]) : decodePdfHex(m[2]);
  return last != null ? last.trim() : null;
}

/** XMP grezzo incorporato nel PDF (se non compresso), per l'analisi della History. */
export function extractXmp(buffer) {
  const text = Buffer.isBuffer(buffer) ? buffer.toString('latin1') : String(buffer || '');
  const m = text.match(/<x:xmpmeta[\s\S]*?<\/x:xmpmeta>/);
  return m ? m[0] : '';
}

/**
 * Metadati di ciascuna revisione (segmenti separati da %%EOF): Producer, ModDate e se la
 * revisione aggiunge una firma digitale (/ByteRange). Le revisioni senza /Info ereditano null.
 */
export function extractRevisionInfo(buffer) {
  const text = Buffer.isBuffer(buffer) ? buffer.toString('latin1') : String(buffer || '');
  const parts = text.split('%%EOF');
  if (parts.length > 1 && parts[parts.length - 1].trim() === '') parts.pop();
  return parts.map((seg, index) => ({
    index: index + 1,
    producer: lastPdfString(seg, 'Producer'),
    modDate: parsePdfDate(lastPdfString(seg, 'ModDate'))?.toISOString() || null,
    signed: /\/ByteRange\s*\[/.test(seg),
  }));
}

// Software di EDITING PDF: se compare in una revisione successiva alla prima, il contenuto
// è stato con buona probabilità modificato a posteriori (non solo ri-salvato/firmato).
const PDF_EDITORS = [
  /foxit\s*(pdf)?\s*(editor|phantom)/i, /ilovepdf/i, /smallpdf/i, /sejda/i, /pdfescape/i,
  /pdf-xchange\s*editor/i, /pdfelement|wondershare/i, /nitro\s*pro/i, /acrobat.*pro/i,
  /pdffiller/i, /dochub/i, /pdf24/i, /soda\s*pdf/i, /inkscape/i, /libreoffice\s*draw/i,
];
export function isPdfEditor(producer) {
  return !!producer && PDF_EDITORS.some((re) => re.test(producer));
}

/**
 * Storia delle revisioni: segnala (WARNING) quando il software di produzione CAMBIA tra le
 * revisioni o quando una revisione successiva è stata salvata con un editor PDF.
 * Le revisioni che aggiungono una firma (/ByteRange) non contano come cambio di software:
 * l'integrità post-firma è verificata dalla Fase 2.
 */
export function analyzeRevisionHistory(revisionInfo = []) {
  const findings = [];
  if (!Array.isArray(revisionInfo) || revisionInfo.length < 2) return findings;
  const original = revisionInfo[0];
  const later = revisionInfo.slice(1).filter((r) => !r.signed && r.producer);
  const chain = [original.producer, ...later.map((r) => r.producer)].filter(Boolean);
  const distinct = [...new Set(chain)];
  if (later.length > 0 && distinct.length > 1) {
    findings.push({ code: 'producer_changed', severity: 'warning', producers: distinct,
      message: `Il PDF è stato ri-salvato con software diversi tra una revisione e l'altra: ${distinct.join(' → ')}.` });
  }
  const editors = later.filter((r) => isPdfEditor(r.producer));
  if (editors.length > 0) {
    findings.push({ code: 'edited_with_pdf_editor', severity: 'warning',
      editors: [...new Set(editors.map((r) => r.producer))],
      message: `Revisioni successive salvate con un editor PDF (${[...new Set(editors.map((r) => r.producer))].join(', ')}): possibile modifica del contenuto.` });
  }
  return findings;
}

const ACTIVE_MARKERS = [
  { token: '/JavaScript', kind: 'JavaScript' },
  { token: '/JS', kind: 'JavaScript' },
  { token: '/Launch', kind: 'Launch' },
  { token: '/EmbeddedFile', kind: 'EmbeddedFile' },
  { token: '/RichMedia', kind: 'RichMedia' },
];

/** Contenuto attivo/incorporato (vettori tipici di payload nascosti o manipolazione). */
export function analyzeActiveContent(buffer) {
  const text = Buffer.isBuffer(buffer) ? buffer.toString('latin1') : String(buffer || '');
  const findings = [];
  const seen = new Set();
  for (const { token, kind } of ACTIVE_MARKERS) {
    if (text.includes(token) && !seen.has(kind)) {
      seen.add(kind);
      findings.push({ code: 'active_content', severity: 'warning', kind,
        message: `Contenuto attivo/incorporato rilevato (${kind}).` });
    }
  }
  return findings;
}

/**
 * Aggrega i findings in uno stato forense + livello di rischio.
 * Fase 1 (senza firma): CLEAN | WARNING | TAMPERED (raro, solo su severity 'error').
 */
export function computeForensicStatus(findings = []) {
  const hasError = findings.some((f) => f.severity === 'error');
  const hasWarning = findings.some((f) => f.severity === 'warning');
  const status = hasError ? 'TAMPERED' : hasWarning ? 'WARNING' : 'CLEAN';
  const riskLevel = hasError ? 'high' : hasWarning ? 'medium' : (findings.length ? 'low' : 'none');
  return { status, riskLevel };
}
