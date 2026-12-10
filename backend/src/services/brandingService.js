import { systemPrisma } from '../config/database.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('brandingService');
const BRANDING_KEY = 'BRANDING_CONFIG';

/**
 * Default brand (DocuMind) — fallback quando non esiste un override in systemSettings.
 * Il config effettivo = merge(DEFAULT_BRANDING, override).
 */
export const DEFAULT_BRANDING = {
  appName: 'DocuMind AI',
  tagline: 'Analisi Documentale Intelligente',
  logo: null,      // data URI immagine, o null → usa l'asset/emoji di default
  favicon: null,   // data URI, o null
  theme: 'light',  // tema di default globale ('light' | 'dark') — l'utente può overridarlo
  cssVars: {},     // override variabili CSS branding (es. '--gradient-primary')
  login: { claim: null, background: null },
};

/** Variabili CSS che il branding può sovrascrivere (allowlist anti-injection). */
const BRANDABLE_CSS_VARS = new Set([
  '--gradient-primary', '--gradient-accent',
  '--accent-purple', '--accent-blue', '--accent-cyan',
  '--text-accent', '--border-accent',
]);

const MAX_IMG_BYTES = { logo: 256 * 1024, favicon: 64 * 1024, background: 1024 * 1024 };
const DATA_URI_RE = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

let cache = null;
let cacheAt = 0;
const TTL = 30 * 1000;

function asObject(v) {
  if (v == null) return {};
  if (typeof v === 'string') { try { return JSON.parse(v); } catch { return {}; } }
  return typeof v === 'object' ? v : {};
}

function merge(stored) {
  const s = asObject(stored);
  return {
    ...DEFAULT_BRANDING,
    ...s,
    cssVars: { ...(s.cssVars || {}) },
    login: { ...DEFAULT_BRANDING.login, ...(s.login || {}) },
  };
}

async function readStored() {
  const row = await systemPrisma.systemSettings.findUnique({ where: { key: BRANDING_KEY } });
  return row ? asObject(row.value) : {};
}

/** Config branding effettivo (merge default + override), con cache breve. */
export async function getBranding() {
  const now = Date.now();
  if (cache && now - cacheAt < TTL) return cache;
  try {
    cache = merge(await readStored());
  } catch (err) {
    log.warn({ err: err.message }, 'getBranding: fallback ai default');
    cache = merge({});
  }
  cacheAt = now;
  return cache;
}

export function invalidateBrandingCache() {
  cache = null;
  cacheAt = 0;
}

// ── Validazione/sanitizzazione input ─────────────────────────────────────────
function badReq(message) {
  const e = new Error(message);
  e.statusCode = 400;
  return e;
}

function validImage(field, value) {
  if (value == null || value === '') return null;
  // Per lo sfondo login si accetta anche un URL https (immagini grandi non in base64).
  if (field === 'background' && /^https:\/\/[^\s"'<>]+$/.test(value)) return value;
  if (!DATA_URI_RE.test(value)) throw badReq(`${field}: serve un data URI immagine (png/jpeg/webp/svg)`);
  const b64 = value.slice(value.indexOf(',') + 1);
  const bytes = Math.floor((b64.length * 3) / 4);
  const cap = MAX_IMG_BYTES[field] || 256 * 1024;
  if (bytes > cap) throw badReq(`${field}: immagine troppo grande (${Math.round(bytes / 1024)}KB, max ${Math.round(cap / 1024)}KB)`);
  return value;
}

function validCssValue(v) {
  if (typeof v !== 'string' || v.length > 200) throw badReq('valore CSS non valido');
  if (/[;{}<>]|url\s*\(|expression\s*\(|@import|javascript:/i.test(v)) throw badReq(`valore CSS non consentito: ${v}`);
  return v;
}

function validCssVars(obj) {
  const out = {};
  for (const [k, v] of Object.entries(asObject(obj))) {
    if (!BRANDABLE_CSS_VARS.has(k)) throw badReq(`variabile CSS non consentita: ${k}`);
    if (v == null || v === '') continue; // valore vuoto = nessun override per quella var
    out[k] = validCssValue(v);
  }
  return out;
}

/** Estrae e valida i soli campi noti dall'input (PUT parziale). */
export function sanitizeBrandingInput(input) {
  const i = asObject(input);
  const out = {};
  if ('appName' in i) out.appName = String(i.appName ?? '').trim().slice(0, 80) || DEFAULT_BRANDING.appName;
  if ('tagline' in i) out.tagline = String(i.tagline ?? '').slice(0, 160);
  if ('theme' in i) {
    const t = String(i.theme ?? '').trim().toLowerCase();
    if (t !== 'light' && t !== 'dark') throw badReq('theme deve essere "light" o "dark"');
    out.theme = t;
  }
  if ('logo' in i) out.logo = validImage('logo', i.logo);
  if ('favicon' in i) out.favicon = validImage('favicon', i.favicon);
  if ('cssVars' in i) out.cssVars = validCssVars(i.cssVars);
  if ('login' in i) {
    out.login = {
      claim: i.login?.claim != null ? String(i.login.claim).slice(0, 200) : null,
      background: validImage('background', i.login?.background),
    };
  }
  return out;
}

/** Salva (merge col corrente). cssVars/login sono sostituiti per intero se forniti. */
export async function saveBranding(input) {
  const patch = sanitizeBrandingInput(input);
  const current = await readStored();
  const merged = { ...DEFAULT_BRANDING, ...current, ...patch };
  merged.cssVars = patch.cssVars !== undefined ? patch.cssVars : (current.cssVars || {});
  merged.login = patch.login !== undefined
    ? patch.login
    : { ...DEFAULT_BRANDING.login, ...(current.login || {}) };
  merged.updatedAt = new Date().toISOString();

  await systemPrisma.systemSettings.upsert({
    where: { key: BRANDING_KEY },
    update: { value: merged },
    create: { key: BRANDING_KEY, value: merged },
  });
  invalidateBrandingCache();
  return getBranding();
}

/** Ripristina il brand di default (rimuove l'override). */
export async function resetBranding() {
  await systemPrisma.systemSettings.deleteMany({ where: { key: BRANDING_KEY } });
  invalidateBrandingCache();
  return getBranding();
}
