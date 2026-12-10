import { create } from 'zustand';

// Stessa risoluzione del base URL usata da api/client.js
let API_BASE = import.meta.env.VITE_API_BASE_URL || '';
if (typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1') {
  API_BASE = '';
}

export const DEFAULT_BRANDING = {
  appName: 'DocuMind AI',
  tagline: 'Analisi Documentale',
  logo: null,
  favicon: null,
  theme: 'light',
  cssVars: {},
  login: { claim: null, background: null },
};

// ── Tema chiaro/scuro ─────────────────────────────────────────────────────────
// Precedenza: override per-utente (localStorage) > default globale (branding.theme) > 'light'.
const THEME_KEY = 'documind-theme';

/** Tema scelto dall'utente per questo browser, o null se segue il default globale. */
export function getUserTheme() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch { return null; }
}

/** Tema effettivo dato il default globale (branding). */
export function resolveTheme(globalTheme) {
  return getUserTheme() || (globalTheme === 'dark' ? 'dark' : 'light');
}

/** Applica un tema al documento (attributo data-theme su <html>). */
export function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
}

/**
 * Imposta la preferenza per-utente: 'light'|'dark' la salva e applica;
 * null/'' la rimuove (torna al default globale del branding).
 */
export function setUserTheme(theme) {
  try {
    if (theme === 'light' || theme === 'dark') {
      localStorage.setItem(THEME_KEY, theme);
    } else {
      localStorage.removeItem(THEME_KEY);
    }
  } catch { /* storage non disponibile */ }
  const globalTheme = useBrandingStore.getState().branding?.theme;
  applyTheme(resolveTheme(globalTheme));
}

export const useBrandingStore = create((set) => ({
  branding: DEFAULT_BRANDING,
  setBranding: (b) => set({ branding: { ...DEFAULT_BRANDING, ...(b || {}) } }),
}));

/** Applica il branding al documento: tema, variabili CSS, titolo pagina, favicon. */
export function applyBranding(input) {
  const b = { ...DEFAULT_BRANDING, ...(input || {}) };

  // Tema: override per-utente, altrimenti default globale del branding.
  applyTheme(resolveTheme(b.theme));

  const root = document.documentElement;
  for (const [k, v] of Object.entries(b.cssVars || {})) {
    if (typeof k === 'string' && k.startsWith('--') && v) {
      root.style.setProperty(k, v);
    }
  }

  if (b.appName) {
    document.title = b.tagline ? `${b.appName} — ${b.tagline}` : b.appName;
  }

  if (b.favicon) {
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = b.favicon;
  }
}

/**
 * Carica il branding pubblico e lo applica. Best-effort con timeout:
 * in caso di errore/timeout usa i default, così il boot non si blocca mai.
 */
export async function initBranding() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`${API_BASE}/api/branding`, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(t);
    if (res.ok) {
      const b = await res.json();
      applyBranding(b);
      useBrandingStore.getState().setBranding(b);
      return b;
    }
  } catch {
    /* rete/timeout → usa i default */
  }
  applyBranding(DEFAULT_BRANDING);
  return DEFAULT_BRANDING;
}
