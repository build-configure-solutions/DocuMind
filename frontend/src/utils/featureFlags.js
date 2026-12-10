/**
 * Feature flags del frontend.
 *
 * Redesign 4.0 — "Spazi di lavoro": la shell unificata (Document Analyzer + Catalogo +
 * Batch) è ATTIVA di default dalla 4.0 (fasi 0–5 completate). Il flag resta come
 * via di fuga per tornare alle pagine 3.x.
 *
 * Disattivazione:
 *   - build/env:   VITE_WORKSPACE_UI=false
 *   - dev runtime: localStorage.setItem('documind_workspace_ui', '0')  (oppure '1' per forzare ON)
 */
export function isWorkspaceUI() {
  try {
    if (typeof localStorage !== 'undefined') {
      const o = localStorage.getItem('documind_workspace_ui');
      if (o === '1') return true;
      if (o === '0') return false;
    }
  } catch {
    /* localStorage non disponibile → ignora, usa l'env */
  }
  return import.meta.env.VITE_WORKSPACE_UI !== 'false';
}

/**
 * Demo "Deploy data on SAS Viya" nel banco Spazi di lavoro (SIMULAZIONE, nessuna chiamata a Viya).
 * Default OFF: serve solo per mostrare il flusso prima dell'integrazione reale via SAS MCP Server.
 *
 * Attivazione:
 *   - build/env:   VITE_SAS_VIYA_DEMO=true
 *   - runtime:     localStorage.setItem('documind_sas_viya_demo', '1')  (oppure '0' per forzare OFF)
 */
export function isSasViyaDemo() {
  try {
    if (typeof localStorage !== 'undefined') {
      const o = localStorage.getItem('documind_sas_viya_demo');
      if (o === '1') return true;
      if (o === '0') return false;
    }
  } catch {
    /* localStorage non disponibile → ignora, usa l'env */
  }
  return import.meta.env.VITE_SAS_VIYA_DEMO === 'true';
}
