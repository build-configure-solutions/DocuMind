import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api/client.js';
import {
  CloudUpload, Database, Server, KeyRound, CheckCircle2, CircleDashed, Loader2, Download, XCircle,
} from 'lucide-react';

/**
 * DEMO — "Deploy data on SAS Viya".
 *
 * SIMULAZIONE del futuro deploy dei dati estratti verso una tabella CAS di SAS Viya tramite
 * SAS MCP Server (https://github.com/sassoftware/sas-mcp-server). Nessuna chiamata di rete
 * verso Viya o verso un MCP server: i passi sono animati lato client. I DATI mostrati invece
 * sono reali (estrazione dei documenti selezionati, via /api/documents/bulk-export) e il
 * payload si può scaricare come CSV, per far vedere esattamente cosa verrebbe caricato.
 */

const STORAGE_KEY = 'documind_sas_viya_demo_cfg';
const MAX_COLS = 60;

// Nome colonna compatibile SAS/CAS: [A-Z0-9_], non inizia con cifra, max 32 caratteri
function sasName(raw) {
  let n = String(raw || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').toUpperCase();
  if (!n) n = 'COL';
  if (/^[0-9]/.test(n)) n = `C_${n}`;
  return n.slice(0, 32);
}

// Appiattisce i campi estratti: {campo:{value,confidence}} → valore; oggetti annidati → PADRE_FIGLIO; array → JSON
function flatten(obj, prefix = '', out = {}) {
  if (obj === null || obj === undefined) return out;
  if (typeof obj !== 'object') { out[prefix || 'VALUE'] = obj; return out; }
  if (Array.isArray(obj)) { out[prefix || 'VALUE'] = JSON.stringify(obj); return out; }
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}_${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && 'value' in v) out[key] = v.value;
    else if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else if (Array.isArray(v)) out[key] = JSON.stringify(v);
    else out[key] = v;
  }
  return out;
}

function buildTable(items, categoryById) {
  const rows = [];
  const colSet = new Set(['DOC_ID', 'FILE_NAME', 'CATEGORY']);
  for (const it of items) {
    const flat = flatten(it?.data?.final_extraction || {});
    const row = { DOC_ID: it.id, FILE_NAME: it.filename || '', CATEGORY: categoryById[it.id] || '' };
    for (const [k, v] of Object.entries(flat)) {
      let col = sasName(k);
      if (['DOC_ID', 'FILE_NAME', 'CATEGORY'].includes(col)) col = `F_${col}`.slice(0, 32);
      if (!colSet.has(col) && colSet.size >= MAX_COLS) continue;
      colSet.add(col);
      row[col] = v === null || v === undefined ? '' : (typeof v === 'object' ? JSON.stringify(v) : v);
    }
    rows.push(row);
  }
  return { columns: Array.from(colSet), rows };
}

function toCsv({ columns, rows }) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.join(','), ...rows.map(r => columns.map(c => esc(r[c])).join(','))].join('\n');
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function loadCfg() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
}

export default function SasViyaDeployDialog({ ids, documents = [], ambitoLabel = '', onClose }) {
  const saved = loadCfg();
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const [cfg, setCfg] = useState({
    viyaEndpoint: saved.viyaEndpoint || 'https://viya.example.com',
    mcpUrl: saved.mcpUrl || 'http://sas-mcp:8134/mcp',
    caslib: saved.caslib || 'CASUSER',
    // DOCUMIND_<ambito>_<AAAAMMGG> entro i 32 caratteri SAS (l'ambito viene accorciato, la data resta)
    table: `DOCUMIND_${sasName(ambitoLabel || 'SELEZIONE').slice(0, 14).replace(/_$/, '')}_${today}`,
    mode: 'replace',
    promote: true,
    persist: true,
  });
  const [phase, setPhase] = useState('config'); // config | running | done
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [table, setTable] = useState({ columns: [], rows: [] });
  const [steps, setSteps] = useState([]);
  const cancelled = useRef(false);

  const categoryById = useMemo(
    () => Object.fromEntries(documents.map(d => [d.id, d.finalCategory || ''])),
    [documents],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const items = await api.bulkExportDocuments(ids);
        if (!alive) return;
        setTable(buildTable(Array.isArray(items) ? items : [], categoryById));
      } catch (e) {
        if (alive) setError(e.message || 'Errore nel recupero dei dati');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; cancelled.current = true; };
  }, [ids, categoryById]);

  const host = (() => { try { return new URL(cfg.viyaEndpoint).host; } catch { return cfg.viyaEndpoint; } })();

  const plan = [
    { key: 'mcp', icon: Server, label: 'Connessione a SAS MCP Server', detail: `${cfg.mcpUrl} · initialize + tools/list`, ms: 700 },
    { key: 'auth', icon: KeyRound, label: 'Autenticazione SAS Logon', detail: `client_credentials → token di servizio (${host})`, ms: 900 },
    { key: 'status', icon: Server, label: 'Verifica ambiente', detail: 'tool server_status', ms: 600 },
    { key: 'upload', icon: CloudUpload, label: `Caricamento ${table.rows.length} righe × ${table.columns.length} colonne`, detail: `tool upload_inline_data → ${cfg.caslib}.${cfg.table} (${cfg.mode === 'replace' ? 'sostituisci' : 'accoda'})`, ms: 1400 },
    ...(cfg.promote ? [{ key: 'promote', icon: Database, label: 'Promozione in memoria (global scope)', detail: `tool promote_table_to_memory → ${cfg.caslib}.${cfg.table}`, ms: 800 }] : []),
    ...(cfg.persist ? [{ key: 'save', icon: Database, label: 'Salvataggio su disco', detail: `tool save_castable → ${cfg.caslib}/${cfg.table}.sashdat`, ms: 900 }] : []),
    { key: 'verify', icon: CheckCircle2, label: 'Verifica tabella', detail: 'tool get_castable_info (righe, colonne)', ms: 600 },
  ];

  const run = async () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ viyaEndpoint: cfg.viyaEndpoint, mcpUrl: cfg.mcpUrl, caslib: cfg.caslib })); } catch { /* ignora */ }
    setPhase('running');
    setSteps(plan.map(s => ({ ...s, status: 'pending' })));
    for (let i = 0; i < plan.length; i++) {
      if (cancelled.current) return;
      setSteps(prev => prev.map((s, j) => (j === i ? { ...s, status: 'running' } : s)));
      await sleep(plan[i].ms);
      if (cancelled.current) return;
      setSteps(prev => prev.map((s, j) => (j === i ? { ...s, status: 'done' } : s)));
    }
    setPhase('done');
  };

  const downloadCsv = () => {
    const blob = new Blob([toCsv(table)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cfg.table}.csv`;
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    a.remove();
  };

  const previewCols = table.columns.slice(0, 8);
  const previewRows = table.rows.slice(0, 5);
  const canDeploy = !loading && !error && table.rows.length > 0 && cfg.table && cfg.caslib;

  const field = (label, key, props = {}) => (
    <div>
      <label className="form-label">{label}</label>
      <input className="form-input" value={cfg[key]} onChange={e => setCfg({ ...cfg, [key]: e.target.value })} disabled={phase !== 'config'} {...props} />
    </div>
  );

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={() => phase !== 'running' && onClose()}>
      <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 760, width: '94%', maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        <h3 style={{ marginBottom: 'var(--space-sm)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <CloudUpload size={20} style={{ color: 'var(--accent-blue)' }} /> Deploy data on SAS Viya
          <span className="badge badge-blue" style={{ marginLeft: 'auto' }} title="Anteprima del flusso di integrazione con SAS Viya tramite SAS MCP Server">Anteprima integrazione</span>
        </h3>
        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: 'var(--space-lg)' }}>
          {ids.length} documenti selezionati → tabella CAS tramite SAS MCP Server
        </div>

        {/* Destinazione */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)', marginBottom: 'var(--space-md)' }}>
          {field('Endpoint SAS Viya', 'viyaEndpoint')}
          {field('SAS MCP Server', 'mcpUrl')}
          <div>
            <label className="form-label">CASLIB</label>
            <select className="form-select" value={cfg.caslib} onChange={e => setCfg({ ...cfg, caslib: e.target.value })} disabled={phase !== 'config'}>
              {['CASUSER', 'Public', 'DOCUMIND'].map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          {field('Tabella CAS', 'table', { onBlur: () => setCfg(c => ({ ...c, table: sasName(c.table) })) })}
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-lg)', flexWrap: 'wrap', fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-lg)' }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="radio" checked={cfg.mode === 'replace'} onChange={() => setCfg({ ...cfg, mode: 'replace' })} disabled={phase !== 'config'} /> Sostituisci tabella
          </label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="radio" checked={cfg.mode === 'append'} onChange={() => setCfg({ ...cfg, mode: 'append' })} disabled={phase !== 'config'} /> Accoda righe
          </label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={cfg.promote} onChange={e => setCfg({ ...cfg, promote: e.target.checked })} disabled={phase !== 'config'} /> Carica in memoria
          </label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={cfg.persist} onChange={e => setCfg({ ...cfg, persist: e.target.checked })} disabled={phase !== 'config'} /> Salva su disco (.sashdat)
          </label>
        </div>

        {/* Anteprima dati */}
        {phase === 'config' && (
          <div style={{ marginBottom: 'var(--space-lg)' }}>
            <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, marginBottom: 6 }}>
              Anteprima payload {!loading && !error && <span style={{ fontWeight: 400, color: 'var(--text-tertiary)' }}>— {table.rows.length} righe × {table.columns.length} colonne</span>}
            </div>
            {loading ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-tertiary)', fontSize: 'var(--font-size-sm)' }}>
                <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> Lettura dei dati estratti…
              </div>
            ) : error ? (
              <div style={{ color: 'var(--accent-red)', fontSize: 'var(--font-size-sm)', display: 'flex', gap: 6, alignItems: 'center' }}><XCircle size={14} /> {error}</div>
            ) : table.rows.length === 0 ? (
              <div style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-sm)' }}>Nessun documento esportabile tra i selezionati.</div>
            ) : (
              <div className="table-container" style={{ maxHeight: 220, overflow: 'auto', border: '1px solid var(--border-secondary)' }}>
                <table style={{ fontSize: '0.78rem' }}>
                  <thead><tr>{previewCols.map(c => <th key={c} style={{ whiteSpace: 'nowrap' }}>{c}</th>)}</tr></thead>
                  <tbody>
                    {previewRows.map((r, i) => (
                      <tr key={i}>{previewCols.map(c => <td key={c} style={{ whiteSpace: 'nowrap', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }} title={String(r[c] ?? '')}>{String(r[c] ?? '')}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!loading && table.columns.length > previewCols.length && (
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 4 }}>
                Mostrate {previewCols.length} colonne su {table.columns.length}{table.columns.length >= MAX_COLS ? ` (limite demo: ${MAX_COLS})` : ''}; il CSV contiene tutte le colonne.
              </div>
            )}
          </div>
        )}

        {/* Avanzamento */}
        {phase !== 'config' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 'var(--space-lg)' }}>
            {steps.map(s => {
              const Icon = s.icon;
              return (
                <div key={s.key} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-secondary)', opacity: s.status === 'pending' ? 0.55 : 1 }}>
                  {s.status === 'done' ? <CheckCircle2 size={16} style={{ color: 'var(--accent-green)' }} />
                    : s.status === 'running' ? <Loader2 size={16} className="spin" style={{ color: 'var(--accent-blue)', animation: 'spin 1s linear infinite' }} />
                      : <CircleDashed size={16} style={{ color: 'var(--text-tertiary)' }} />}
                  <Icon size={14} style={{ color: 'var(--text-tertiary)' }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 500 }}>{s.label}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.detail}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {phase === 'done' && (
          <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'rgba(0,128,85,0.08)', border: '1px solid rgba(0,128,85,0.3)', fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-lg)' }}>
            <div style={{ fontWeight: 600, color: 'var(--accent-green)', marginBottom: 4 }}>Anteprima completata</div>
            Tabella <code>{cfg.caslib}.{cfg.table}</code> — {table.rows.length} righe, {table.columns.length} colonne su <code>{host}</code>.
            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 4 }}>
              Con l&apos;integrazione attiva, la tabella sarà subito disponibile in SAS Visual Analytics, Model Studio e Intelligent Decisioning.
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {!loading && table.rows.length > 0 && (
            <button className="btn btn-secondary" onClick={downloadCsv} disabled={phase === 'running'} style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 'auto' }}>
              <Download size={14} /> Scarica payload CSV
            </button>
          )}
          <button className="btn btn-secondary" onClick={onClose} disabled={phase === 'running'}>{phase === 'done' ? 'Chiudi' : 'Annulla'}</button>
          {phase === 'config' && (
            <button className="btn btn-primary" onClick={run} disabled={!canDeploy} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CloudUpload size={14} /> Deploy
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
