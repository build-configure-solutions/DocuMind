import fs from 'fs';
import path from 'path';
import { getLogger } from '../../config/logger.js';

const log = getLogger('signatureClient');

/**
 * Client del microservizio forense (Fase 2 firma + Fase 3 immagine).
 * POST multipart del file all'endpoint indicato. Degrada con grazia (UNVERIFIED) in caso di
 * timeout/errore: un verifier irraggiungibile NON deve bloccare gli upload.
 */
async function postFile(endpoint, filePath, { url, timeoutMs = 15000, filename } = {}) {
  if (!url) return { status: 'UNVERIFIED', error: 'verifier URL non configurato' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const buf = fs.readFileSync(filePath);
    const fname = filename || path.basename(filePath) || 'document';
    const form = new FormData();
    form.append('file', new Blob([buf]), fname);
    const res = await fetch(`${url.replace(/\/$/, '')}${endpoint}`, {
      method: 'POST', body: form, signal: controller.signal,
    });
    if (!res.ok) return { status: 'UNVERIFIED', error: `HTTP ${res.status}` };
    return await res.json();
  } catch (e) {
    log.warn({ err: e.message, filePath, endpoint }, 'Chiamata al verifier fallita (degrado a UNVERIFIED)');
    return { status: 'UNVERIFIED', error: e.message };
  } finally {
    clearTimeout(timer);
  }
}

/** Verifica firma (PAdES per PDF, CAdES per .p7m). */
export function verifySignature(filePath, opts = {}) { return postFile('/verify', filePath, opts); }

/**
 * Firma PAdES un PDF tramite il microservizio (/sign). Ritorna il PDF firmato come Buffer.
 * @returns {Promise<{ok:true, buffer:Buffer}|{ok:false, status?:number, error:string}>}
 */
export async function signPdf(filePath, { url, timeoutMs = 30000, filename, reason, location } = {}) {
  if (!url) return { ok: false, error: 'verifier URL non configurato' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const buf = fs.readFileSync(filePath);
    const fname = filename || path.basename(filePath) || 'document.pdf';
    const form = new FormData();
    form.append('file', new Blob([buf]), fname);
    if (reason) form.append('reason', reason);
    if (location) form.append('location', location);
    const res = await fetch(`${url.replace(/\/$/, '')}/sign`, { method: 'POST', body: form, signal: controller.signal });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try { const j = await res.json(); detail = j.error || detail; } catch { /* body non-JSON */ }
      return { ok: false, status: res.status, error: detail };
    }
    return { ok: true, buffer: Buffer.from(await res.arrayBuffer()) };
  } catch (e) {
    log.warn({ err: e.message, filePath }, 'Firma microservizio fallita');
    return { ok: false, error: e.message };
  } finally {
    clearTimeout(timer);
  }
}

/** Stato della firma lato microservizio (certificato configurato? TSA?). */
export async function signConfig({ url, timeoutMs = 5000 } = {}) {
  if (!url) return { configured: false };
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/sign-config`, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok ? await res.json() : { configured: false };
  } catch { return { configured: false }; }
}

/** Forense immagine (EXIF + ELA + metadati + C2PA + quant; copy-move opzionale). */
export function verifyImage(filePath, opts = {}) {
  return postFile(opts.copyMove ? '/image?copymove=1' : '/image', filePath, opts);
}
