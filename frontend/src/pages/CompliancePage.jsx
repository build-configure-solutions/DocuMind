import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useUIStore } from '../stores/uiStore.js';
import { useAuthStore } from '../stores/authStore.js';
import {
  ShieldCheck, Plus, Trash2, Edit3, Save, X, Play, CheckCircle, XCircle,
  AlertTriangle, FileText, ChevronRight, RefreshCw, Search, FolderOpen,
  ChevronDown, Hash, Type, ToggleLeft, List, Tag, Building2, Briefcase, FlaskConical, Folder, FolderTree,
} from 'lucide-react';

const OPERATORS = [
  { value: 'not_null',   label: 'È valorizzato (non null/vuoto)' },
  { value: 'is_null',    label: 'È assente / null' },
  { value: 'equals',     label: 'È uguale a' },
  { value: 'not_equals', label: 'È diverso da' },
  { value: 'gt',         label: 'Maggiore di (>)' },
  { value: 'gte',        label: 'Maggiore o uguale a (>=)' },
  { value: 'lt',         label: 'Minore di (<)' },
  { value: 'lte',        label: 'Minore o uguale a (<=)' },
  { value: 'contains',   label: 'Contiene il testo' },
  { value: 'regex',      label: 'Corrisponde al pattern (regex)' },
];

const SEVERITIES = [
  { value: 'warning', label: 'Avviso', cls: 'badge-yellow' },
  { value: 'error',   label: 'Errore', cls: 'badge-red' },
  { value: 'anomaly', label: 'Anomalia', cls: '' },
];

const NEEDS_VALUE = ['equals', 'not_equals', 'gt', 'gte', 'lt', 'lte', 'contains', 'regex'];

const severityStyle = (sev) => {
  if (sev === 'anomaly') return { background: 'rgba(196,49,75,0.15)', color: 'var(--accent-red)', border: '1px solid rgba(196,49,75,0.4)', borderRadius: 4, padding: '1px 6px', fontSize: '0.75rem' };
  if (sev === 'error') return { background: 'rgba(196,49,75,0.1)', color: 'var(--accent-red)', border: '1px solid rgba(196,49,75,0.3)', borderRadius: 4, padding: '1px 6px', fontSize: '0.75rem' };
  return { background: 'rgba(166,99,0,0.1)', color: 'var(--accent-yellow)', border: '1px solid rgba(166,99,0,0.3)', borderRadius: 4, padding: '1px 6px', fontSize: '0.75rem' };
};

const EMPTY_FORM = { name: '', description: '', categories: [], fieldPath: '', operator: 'not_null', value: '', severity: 'warning', enabled: true };

const TYPE_ICON = {
  string:  <Type size={11} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />,
  number:  <Hash size={11} style={{ color: 'var(--accent-yellow)', flexShrink: 0 }} />,
  boolean: <ToggleLeft size={11} style={{ color: 'var(--accent-purple)', flexShrink: 0 }} />,
  array:   <List size={11} style={{ color: '#94a3b8', flexShrink: 0 }} />,
  null:    <span style={{ fontSize: '0.72rem', color: '#64748b', flexShrink: 0 }}>∅</span>,
};

/* ─── Field browser — pannello laterale fisso, lista piatta ─── */
function FieldBrowserModal({ category, onSelect, onClose }) {
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['compliance-field-paths', category],
    queryFn: () => api.getComplianceFieldPaths(category || ''),
    staleTime: 30000,
  });

  const paths = data?.paths || [];

  const filtered = useMemo(() => {
    if (!search.trim()) return paths;
    const q = search.toLowerCase();
    return paths.filter(p =>
      p.path.toLowerCase().includes(q) ||
      (p.sample != null && String(p.sample).toLowerCase().includes(q))
    );
  }, [paths, search]);

  // Raggruppa per chiave top-level mantenendo ordine
  const sections = useMemo(() => {
    const map = new Map();
    for (const p of filtered) {
      const top = p.path.split('.')[0];
      if (!map.has(top)) map.set(top, []);
      map.get(top).push(p);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const TYPE_COLOR = { string: 'var(--accent-blue)', number: 'var(--accent-yellow)', boolean: 'var(--accent-blue)', array: '#94a3b8', null: '#64748b' };
  const TYPE_LABEL = { string: 'testo', number: 'numero', boolean: 'bool', array: 'lista', null: 'null' };

  return (
    <>
      {/* overlay */}
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(0,0,0,0.4)' }} />

      {/* pannello */}
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, zIndex: 1201,
        width: 440, maxWidth: '92vw',
        backgroundColor: '#0f172a',
        borderLeft: '1px solid #1e293b',
        boxShadow: '-12px 0 40px rgba(0,0,0,0.6)',
        display: 'flex', flexDirection: 'column',
      }}>

        {/* header */}
        <div style={{ padding: '14px 18px', borderBottom: '1px solid #1e293b', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, backgroundColor: '#0f172a' }}>
          <FolderOpen size={16} style={{ color: 'var(--accent-blue)', flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--accent-blue)' }}>Esplora campi estratti</div>
            <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: 1 }}>
              {category ? `categoria: ${category}` : 'tutte le categorie'}
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569', padding: 4, display: 'flex', alignItems: 'center', flexShrink: 0 }}>
            <X size={16} />
          </button>
        </div>

        {/* search */}
        <div style={{ padding: '10px 14px', borderBottom: '1px solid #1e293b', flexShrink: 0, backgroundColor: '#0f172a' }}>
          <div style={{ position: 'relative' }}>
            <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#475569', pointerEvents: 'none' }} />
            <input
              placeholder="Cerca campo o valore..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              autoFocus
              style={{
                width: '100%', boxSizing: 'border-box',
                padding: '7px 10px 7px 30px',
                background: '#1e293b', border: '1px solid #334155',
                borderRadius: 4, color: '#f1f5f9', fontSize: '0.82rem',
                outline: 'none',
              }}
            />
          </div>
          <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: 5 }}>
            {filtered.length} campi disponibili · click per selezionare
          </div>
        </div>

        {/* lista scrollabile */}
        <div style={{ flex: 1, overflowY: 'auto', backgroundColor: '#0f172a' }}>
          {isLoading && (
            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 40 }}>
              <div className="spinner" />
            </div>
          )}

          {!isLoading && paths.length === 0 && (
            <div style={{ padding: 28, textAlign: 'center', color: '#475569', fontSize: '0.82rem', lineHeight: 1.7 }}>
              {category
                ? <>Nessun documento <strong style={{ color: '#94a3b8' }}>{category}</strong> completato trovato.<br />Analizza almeno un documento per esplorare i campi.</>
                : 'Imposta una categoria nel form e riapri il browser per vedere i campi specifici.'}
            </div>
          )}

          {!isLoading && sections.map(([group, items]) => (
            <div key={group}>
              {/* separatore di gruppo */}
              <div style={{
                padding: '6px 14px 4px',
                fontSize: '0.72rem', fontWeight: 700,
                color: '#334155',
                textTransform: 'uppercase', letterSpacing: '0.08em',
                backgroundColor: '#0f172a',
                borderBottom: '1px solid #1e293b',
                position: 'sticky', top: 0,
              }}>
                {group} <span style={{ fontWeight: 400, color: '#1e3a5f' }}>({items.length})</span>
              </div>

              {/* righe di campo */}
              {items.map((p) => (
                <div
                  key={p.path}
                  onClick={() => onSelect(p.path)}
                  style={{
                    display: 'block', width: '100%', boxSizing: 'border-box',
                    padding: '7px 14px',
                    cursor: 'pointer',
                    borderBottom: '1px solid #1e293b',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(34,211,238,0.07)'; }}
                  onMouseLeave={e => { e.currentTarget.style.backgroundColor = ''; }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%' }}>
                    {/* tipo */}
                    <span style={{
                      flexShrink: 0, fontSize: '0.72rem', fontWeight: 700,
                      color: TYPE_COLOR[p.type] || '#64748b',
                      background: 'rgba(255,255,255,0.05)',
                      border: `1px solid ${TYPE_COLOR[p.type] || '#334155'}40`,
                      borderRadius: 3, padding: '1px 4px', lineHeight: 1.4,
                      textTransform: 'uppercase', letterSpacing: '0.04em',
                      minWidth: 34, textAlign: 'center',
                    }}>
                      {TYPE_LABEL[p.type] || p.type}
                    </span>

                    {/* path */}
                    <code style={{
                      fontSize: '0.8rem', color: '#e2e8f0',
                      flex: 1, minWidth: 0,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {p.path}
                    </code>

                    {/* valore campione */}
                    {p.sample != null && (
                      <span style={{
                        flexShrink: 0, fontSize: '0.75rem', color: '#64748b',
                        maxWidth: 100,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}>
                        {p.sample}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function ControlForm({ initial, onSave, onCancel, isSaving }) {
  const [form, setForm] = useState(initial || EMPTY_FORM);
  const [showBrowser, setShowBrowser] = useState(false);
  const needsValue = NEEDS_VALUE.includes(form.operator);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  // 2.1: tipologie disponibili per il selettore multiplo (vuoto = tutte le tipologie).
  const { data: catData } = useQuery({ queryKey: ['compliance-categories'], queryFn: () => api.getComplianceCategories() });
  const availableCategories = catData?.categories || [];
  const selectedCategories = form.categories || [];
  const toggleCategory = (cat) => set('categories',
    selectedCategories.includes(cat) ? selectedCategories.filter(c => c !== cat) : [...selectedCategories, cat]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
        <div>
          <label className="form-label">Nome controllo *</label>
          <input className="form-input" value={form.name} onChange={e => set('name', e.target.value)} placeholder="es. Classe energetica obbligatoria" />
        </div>
        <div>
          <label className="form-label">Tipologie documento <span style={{ fontWeight: 400, color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>(nessuna = tutte)</span></label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: 8, border: '1px solid var(--border)', borderRadius: 4, minHeight: 38, maxHeight: 110, overflowY: 'auto' }}>
            {availableCategories.length === 0 && (
              <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>Nessuna tipologia disponibile</span>
            )}
            {availableCategories.map(cat => {
              const sel = selectedCategories.includes(cat);
              return (
                <button type="button" key={cat} onClick={() => toggleCategory(cat)} title={sel ? 'Rimuovi' : 'Aggiungi'}
                  style={{
                    padding: '3px 10px', borderRadius: 3, cursor: 'pointer', fontSize: '0.78rem', whiteSpace: 'nowrap',
                    background: sel ? 'var(--accent-purple)' : 'rgba(0,102,204,0.08)',
                    border: `1px solid ${sel ? 'var(--accent-purple)' : 'rgba(0,102,204,0.25)'}`,
                    color: sel ? '#fff' : 'var(--accent-purple)',
                  }}>
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div>
        <label className="form-label">Descrizione</label>
        <input className="form-input" value={form.description} onChange={e => set('description', e.target.value)} placeholder="Descrizione opzionale del controllo" />
      </div>

      <div style={{ padding: 'var(--space-md)', background: 'rgba(0,102,204,0.06)', border: '1px solid rgba(0,102,204,0.2)', borderRadius: 4, display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
        <div style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', color: 'var(--accent-purple)' }}>
          Condizione
        </div>

        {/* Row 1: campo fieldPath + pulsante Sfoglia — larghezza piena */}
        <div>
          <label className="form-label">Campo (dot-path nel JSON estratto) *</label>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="form-input"
              value={form.fieldPath}
              onChange={e => set('fieldPath', e.target.value)}
              placeholder="es. prestazione_energetica.classe_energetica"
              style={{ fontFamily: 'monospace', fontSize: '0.82rem', flex: 1 }}
            />
            <button
              type="button"
              onClick={() => setShowBrowser(b => !b)}
              title="Sfoglia campi disponibili dai documenti analizzati"
              style={{
                padding: '6px 12px', borderRadius: 4, cursor: 'pointer', fontSize: '0.78rem',
                display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', flexShrink: 0,
                background: showBrowser ? 'rgba(0,102,204,0.18)' : 'rgba(0,102,204,0.07)',
                border: `1px solid ${showBrowser ? 'var(--accent-cyan)' : 'rgba(0,102,204,0.3)'}`,
                color: 'var(--accent-cyan)',
              }}>
              <FolderOpen size={13} /> Sfoglia
            </button>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: 4 }}>
            Notazione puntata per campi annidati: <code style={{ color: 'var(--accent-cyan)' }}>sezione.sottocampo</code>
          </div>
        </div>

        {/* Modal browser — renderizzato fuori dal flusso DOM tramite il componente */}
        {showBrowser && (
          <FieldBrowserModal
            category={selectedCategories[0] || ''}
            onSelect={(path) => { set('fieldPath', path); setShowBrowser(false); }}
            onClose={() => setShowBrowser(false)}
          />
        )}

        {/* Row 2: Operatore + Valore affiancati */}
        <div style={{ display: 'grid', gridTemplateColumns: needsValue ? '1fr 1fr' : '1fr', gap: 'var(--space-sm)' }}>
          <div>
            <label className="form-label">Operatore *</label>
            <select className="form-select" value={form.operator} onChange={e => set('operator', e.target.value)}>
              {OPERATORS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          {needsValue && (
            <div>
              <label className="form-label">Valore di confronto</label>
              <input className="form-input" value={form.value} onChange={e => set('value', e.target.value)} placeholder="es. A+" />
            </div>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
        <div>
          <label className="form-label">Severità</label>
          <select className="form-select" value={form.severity} onChange={e => set('severity', e.target.value)}>
            {SEVERITIES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 22 }}>
          <input type="checkbox" id="ctrl-enabled" checked={form.enabled} onChange={e => set('enabled', e.target.checked)} style={{ width: 16, height: 16, cursor: 'pointer' }} />
          <label htmlFor="ctrl-enabled" style={{ fontSize: 'var(--font-size-sm)', cursor: 'pointer', margin: 0 }}>Controllo abilitato</label>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end' }}>
        <button className="btn btn-secondary" onClick={onCancel}><X size={14} /> Annulla</button>
        <button className="btn btn-primary" onClick={() => onSave(form)} disabled={isSaving || !form.name || !form.fieldPath}>
          {isSaving ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : <><Save size={14} /> Salva</>}
        </button>
      </div>
    </div>
  );
}

/* ─── Results panel ─── */
function ResultsPanel({ stats, initialControlId }) {
  const { tenantSlug } = useParams();
  const navigate = useNavigate();
  const [selectedControl, setSelectedControl] = useState(initialControlId || '');
  const [mode, setMode] = useState('ko'); // 'ko' | 'ok'
  const [page, setPage] = useState(1);

  useEffect(() => {
    setSelectedControl(initialControlId || '');
    setPage(1);
  }, [initialControlId]);

  const queryParams = { controlId: selectedControl || undefined, page, limit: 15 };

  const { data: dataKo, isLoading: loadingKo } = useQuery({
    queryKey: ['compliance-documents-ko', selectedControl, page],
    queryFn: () => api.getComplianceDocuments(queryParams),
    enabled: mode === 'ko',
  });

  const { data: dataOk, isLoading: loadingOk } = useQuery({
    queryKey: ['compliance-documents-ok', selectedControl, page],
    queryFn: () => api.getComplianceDocumentsOk(queryParams),
    enabled: mode === 'ok',
  });

  const data = mode === 'ko' ? dataKo : dataOk;
  const isLoading = mode === 'ko' ? loadingKo : loadingOk;

  const switchMode = (m) => { setMode(m); setPage(1); };

  return (
    <div>
      {/* toolbar: toggle KO/OK + filtro controllo */}
      <div style={{ display: 'flex', gap: 'var(--space-md)', alignItems: 'center', marginBottom: 'var(--space-lg)', flexWrap: 'wrap' }}>

        {/* KO / OK toggle */}
        <div style={{ display: 'flex', borderRadius: 4, overflow: 'hidden', border: '1px solid var(--border-secondary)', flexShrink: 0 }}>
          <button
            onClick={() => switchMode('ko')}
            style={{
              padding: '6px 16px', border: 'none', cursor: 'pointer', fontSize: '0.8rem', fontWeight: mode === 'ko' ? 700 : 400,
              display: 'flex', alignItems: 'center', gap: 6,
              background: mode === 'ko' ? 'rgba(196,49,75,0.15)' : 'transparent',
              color: mode === 'ko' ? 'var(--accent-red)' : 'var(--text-secondary)',
              borderRight: '1px solid var(--border-secondary)',
            }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-red)', flexShrink: 0 }} />
            Anomalie
            {dataKo?.total != null && <span className="badge badge-red" style={{ fontSize: '0.72rem' }}>{dataKo.total}</span>}
          </button>
          <button
            onClick={() => switchMode('ok')}
            style={{
              padding: '6px 16px', border: 'none', cursor: 'pointer', fontSize: '0.8rem', fontWeight: mode === 'ok' ? 700 : 400,
              display: 'flex', alignItems: 'center', gap: 6,
              background: mode === 'ok' ? 'rgba(0,128,85,0.12)' : 'transparent',
              color: mode === 'ok' ? 'var(--accent-green)' : 'var(--text-secondary)',
            }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-green)', flexShrink: 0 }} />
            Corretti
            {dataOk?.total != null && <span className="badge badge-green" style={{ fontSize: '0.72rem' }}>{dataOk.total}</span>}
          </button>
        </div>

        {/* filtro per controllo */}
        <select className="form-select" style={{ maxWidth: 300 }} value={selectedControl} onChange={e => { setSelectedControl(e.target.value); setPage(1); }}>
          <option value="">— Tutti i controlli —</option>
          {(stats?.byControl || []).map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>

        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)', marginLeft: 'auto' }}>
          {data?.total ?? 0} document{data?.total === 1 ? 'o' : 'i'}
        </span>
      </div>

      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-xl)' }}><div className="spinner" /></div>
      ) : !data?.documents?.length ? (
        <div className="empty-state" style={{ padding: 'var(--space-xl)' }}>
          {mode === 'ko'
            ? <><CheckCircle size={40} style={{ color: 'var(--accent-green)', marginBottom: 8 }} /><p>Nessun documento con anomalie — ottimo!</p></>
            : <><XCircle size={40} style={{ color: 'var(--text-tertiary)', marginBottom: 8 }} /><p>Nessun documento con tutti i controlli superati</p></>}
        </div>
      ) : (
        <>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--font-size-sm)' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-secondary)' }}>
                <th style={{ textAlign: 'left', padding: '8px 12px', color: 'var(--text-tertiary)', fontWeight: 600 }}>Documento</th>
                <th style={{ textAlign: 'left', padding: '8px 12px', color: 'var(--text-tertiary)', fontWeight: 600 }}>Categoria</th>
                <th style={{ textAlign: 'left', padding: '8px 12px', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                  {mode === 'ko' ? 'Controlli falliti' : 'Controlli superati'}
                </th>
                <th style={{ padding: '8px 12px' }} />
              </tr>
            </thead>
            <tbody>
              {data.documents.map(doc => {
                const failed = (doc.complianceResults || []).filter(r => !r.passed);
                const passed = (doc.complianceResults || []).filter(r => r.passed);
                const shown = mode === 'ko' ? failed : passed;
                return (
                  <tr key={doc.id} style={{ borderBottom: '1px solid var(--border-primary)', cursor: 'pointer' }}
                    onClick={() => navigate(`/${tenantSlug}/processing/${doc.id}`)}>
                    <td style={{ padding: '8px 12px', fontWeight: 500, maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {doc.originalName}
                    </td>
                    <td style={{ padding: '8px 12px' }}>
                      <span className="badge badge-purple" style={{ fontSize: '0.75rem' }}>{doc.finalCategory || '—'}</span>
                    </td>
                    <td style={{ padding: '8px 12px', maxWidth: 380 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                        {mode === 'ko' ? (
                          <>
                            {failed.slice(0, 3).map(r => (
                              <span key={r.controlId} title={r.message} style={severityStyle(r.control.severity)}>
                                {r.control.name}
                              </span>
                            ))}
                            {failed.length > 3 && <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>+{failed.length - 3} altri</span>}
                          </>
                        ) : (
                          <>
                            {passed.slice(0, 4).map(r => (
                              <span key={r.controlId} style={{ fontSize: '0.75rem', color: 'var(--accent-green)', background: 'rgba(0,128,85,0.1)', border: '1px solid rgba(0,128,85,0.25)', borderRadius: 4, padding: '1px 6px' }}>
                                ✓ {r.control.name}
                              </span>
                            ))}
                            {passed.length > 4 && <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>+{passed.length - 4} altri</span>}
                          </>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '8px 12px' }} onClick={e => e.stopPropagation()}>
                      <button className="btn btn-sm btn-secondary" style={{ padding: '3px 10px', fontSize: '0.78rem' }}
                        onClick={() => navigate(`/${tenantSlug}/processing/${doc.id}`)}>
                        <ChevronRight size={12} /> Apri
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {data.pages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 'var(--space-sm)', marginTop: 'var(--space-lg)' }}>
              <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>‹ Prec</button>
              <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)', lineHeight: '32px' }}>{page} / {data.pages}</span>
              <button className="btn btn-secondary btn-sm" disabled={page >= data.pages} onClick={() => setPage(p => p + 1)}>Succ ›</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ─── Per-control KO/OK breakdown bar ─── */
function ControlStatBar({ stat, isSelected, onClick }) {
  const ok = stat.totalChecked - stat.failedCount;
  const ko = stat.failedCount;
  const total = stat.totalChecked;
  const pctOk = total > 0 ? Math.round((ok / total) * 100) : null;

  return (
    <div
      onClick={onClick}
      style={{
        padding: 'var(--space-md)',
        borderRadius: 4,
        border: `1px solid ${isSelected ? 'var(--accent-cyan)' : 'var(--border-primary)'}`,
        background: isSelected ? 'rgba(0,102,204,0.07)' : 'var(--bg-glass)',
        cursor: 'pointer',
        transition: 'border-color 0.15s, background 0.15s',
        minWidth: 0,
      }}
    >
      {/* header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={stat.name}>
          {stat.name}
        </span>
        <span style={severityStyle(stat.severity)}>{stat.severity}</span>
        {stat.categories?.map(c => <span key={c} className="badge badge-purple" style={{ fontSize: '0.72rem' }}>{c}</span>)}
      </div>

      {/* KO / OK counters */}
      <div style={{ display: 'flex', gap: 'var(--space-md)', marginBottom: 6 }}>
        <div style={{ display: 'flex', align: 'center', gap: 4 }}>
          <XCircle size={13} style={{ color: 'var(--accent-red)', marginTop: 1 }} />
          <span style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--accent-red)', lineHeight: 1 }}>{ko}</span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', alignSelf: 'flex-end' }}>KO</span>
        </div>
        <div style={{ display: 'flex', align: 'center', gap: 4 }}>
          <CheckCircle size={13} style={{ color: 'var(--accent-green)', marginTop: 1 }} />
          <span style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--accent-green)', lineHeight: 1 }}>{ok}</span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', alignSelf: 'flex-end' }}>OK</span>
        </div>
        {pctOk !== null && (
          <span style={{ marginLeft: 'auto', fontSize: '0.8rem', color: pctOk >= 80 ? 'var(--accent-green)' : pctOk >= 50 ? 'var(--accent-yellow)' : 'var(--accent-red)', fontWeight: 700, alignSelf: 'center' }}>
            {pctOk}%
          </span>
        )}
      </div>

      {/* progress bar */}
      {total > 0 && (
        <div style={{ height: 5, background: 'var(--border-primary)', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${pctOk}%`, background: pctOk >= 80 ? 'var(--accent-green)' : pctOk >= 50 ? 'var(--accent-yellow)' : 'var(--accent-red)', borderRadius: 3, transition: 'width 0.4s ease' }} />
        </div>
      )}
      {total === 0 && <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Nessun documento verificato</div>}
    </div>
  );
}

/* ─── Main Page ─── */
export default function CompliancePage() {
  const queryClient = useQueryClient();
  const showToast = useUIStore(s => s.showToast);
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role === 'ADMIN';

  const [showForm, setShowForm] = useState(false);
  const [editControl, setEditControl] = useState(null);
  const [activeTab, setActiveTab] = useState('tipologia');
  const [selectedControlId, setSelectedControlId] = useState(null);
  const [formCategory, setFormCategory] = useState(''); // tipologia pre-compilata creando da un nodo
  const [openCat, setOpenCat] = useState({});   // accordion delle tipologie
  const [openDept, setOpenDept] = useState({});
  const [openProj, setOpenProj] = useState({});
  const [openArea, setOpenArea] = useState({});

  const { data: controls = [], isLoading } = useQuery({
    queryKey: ['compliance-controls'],
    queryFn: () => api.getComplianceControls(),
  });
  const { data: catData } = useQuery({ queryKey: ['compliance-categories'], queryFn: () => api.getComplianceCategories(), staleTime: 60000 });
  const allCategories = catData?.categories || [];
  const { data: treeData } = useQuery({ queryKey: ['catalog-tree'], queryFn: () => api.getCatalogTree(), staleTime: 60000 });
  const catalogTree = treeData?.tree || [];
  const { data: areasData } = useQuery({ queryKey: ['areas'], queryFn: () => api.getAreas(), staleTime: 60000 });
  const areas = areasData?.areas || [];
  const { data: ambitoCats } = useQuery({ queryKey: ['compliance-ambito-categories'], queryFn: () => api.getComplianceAmbitoCategories(), staleTime: 60000 });

  const { data: stats } = useQuery({
    queryKey: ['compliance-stats'],
    queryFn: () => api.getComplianceStats(),
    refetchInterval: 60000,
  });

  // Definire/modificare/rieseguire una regola può cambiare il reviewStatus dei documenti:
  // invalido anche le query di banco/dashboard/contatori.
  const invalidateAfterRuleChange = () => {
    ['compliance-controls', 'compliance-stats', 'compliance-documents', 'documents', 'dashboard-stats', 'dashboard-by-ambito', 'queue-counts'].forEach(k => queryClient.invalidateQueries({ queryKey: [k] }));
  };

  const createMutation = useMutation({
    mutationFn: (data) => api.createComplianceControl(data),
    onSuccess: (res) => {
      invalidateAfterRuleChange();
      const upd = res?.applied?.updated;
      showToast(`Regola creata${upd ? ` — ${upd} stati aggiornati` : ''}`, 'success');
      setShowForm(false); setFormCategory('');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => api.updateComplianceControl(id, data),
    onSuccess: (res) => {
      invalidateAfterRuleChange();
      const upd = res?.applied?.updated;
      showToast(`Regola aggiornata${upd ? ` — ${upd} stati aggiornati` : ''}`, 'success');
      setEditControl(null);
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.deleteComplianceControl(id),
    onSuccess: () => {
      invalidateAfterRuleChange();
      showToast('Regola eliminata', 'info');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const runMutation = useMutation({
    mutationFn: (id) => api.runComplianceControl(id),
    onSuccess: (data) => {
      invalidateAfterRuleChange();
      showToast(data.message, 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  // Compute displayed stats: global or per-control
  const selectedStat = selectedControlId
    ? stats?.byControl?.find(c => c.id === selectedControlId)
    : null;

  const displayedKO     = selectedStat ? selectedStat.failedCount : (stats?.totalFailed ?? 0);
  const displayedOK     = selectedStat ? (selectedStat.totalChecked - selectedStat.failedCount) : (stats?.totalPassed ?? 0);
  const displayedTotal  = selectedStat ? selectedStat.totalChecked : ((stats?.totalFailed ?? 0) + (stats?.totalPassed ?? 0));
  const displayedPct    = displayedTotal > 0 ? Math.round((displayedOK / displayedTotal) * 100) : null;

  const handleControlBarClick = (id) => {
    setSelectedControlId(prev => prev === id ? null : id);
    setActiveTab('results');
  };

  // Regole raggruppate per tipologia (categories vuoto = regola globale su tutte le tipologie)
  const controlsForCategory = (cat) => controls.filter(c => Array.isArray(c.categories) && c.categories.includes(cat));
  const globalControls = controls.filter(c => !c.categories || c.categories.length === 0);
  const openNewRule = (category = '') => { setFormCategory(category); setEditControl(null); setShowForm(true); };

  // Riga singola di una regola (riusata da tutte le viste)
  const renderControlRow = (ctrl) => {
    const statRow = stats?.byControl?.find(c => c.id === ctrl.id);
    const isEditing = editControl?.id === ctrl.id;
    const okCount = statRow ? statRow.totalChecked - statRow.failedCount : null;
    return (
      <div key={ctrl.id} style={{ border: '1px solid var(--border-primary)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ padding: 'var(--space-sm) var(--space-md)', display: 'flex', alignItems: 'center', gap: 'var(--space-md)', background: ctrl.enabled ? 'var(--bg-glass)' : 'rgba(0,0,0,0.1)', opacity: ctrl.enabled ? 1 : 0.6 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600 }}>{ctrl.name}</span>
              <span style={severityStyle(ctrl.severity)}>{SEVERITIES.find(s => s.value === ctrl.severity)?.label}</span>
              {(!ctrl.categories || ctrl.categories.length === 0) && <span className="badge badge-gray" style={{ fontSize: '0.72rem' }}>tutte le tipologie</span>}
              {!ctrl.enabled && <span className="badge badge-gray" style={{ fontSize: '0.72rem' }}>disabilitato</span>}
            </div>
            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 4, fontFamily: 'monospace' }}>
              <span style={{ color: 'var(--accent-cyan)' }}>{ctrl.fieldPath}</span>{' '}
              <span style={{ color: 'var(--accent-purple)' }}>{OPERATORS.find(o => o.value === ctrl.operator)?.label}</span>
              {ctrl.value && <span style={{ color: 'var(--accent-yellow)' }}> "{ctrl.value}"</span>}
            </div>
            {ctrl.description && <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 2 }}>{ctrl.description}</div>}
          </div>

          {statRow && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0, minWidth: 100 }}>
              <div style={{ display: 'flex', gap: 'var(--space-sm)', fontSize: 'var(--font-size-xs)' }}>
                <span style={{ color: 'var(--accent-red)', fontWeight: 700 }}>✗ {statRow.failedCount} KO</span>
                <span style={{ color: 'var(--accent-green)', fontWeight: 700 }}>✓ {okCount} OK</span>
              </div>
              {statRow.totalChecked > 0 && (
                <div style={{ height: 4, background: 'var(--border-primary)', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${Math.round(((okCount) / statRow.totalChecked) * 100)}%`, background: okCount / statRow.totalChecked >= 0.8 ? 'var(--accent-green)' : okCount / statRow.totalChecked >= 0.5 ? 'var(--accent-yellow)' : 'var(--accent-red)', borderRadius: 3 }} />
                </div>
              )}
            </div>
          )}

          {isAdmin && (
            <div style={{ display: 'flex', gap: 'var(--space-xs)', flexShrink: 0 }}>
              <button className="btn btn-sm btn-secondary" title="Riesegui su tutti i documenti" style={{ padding: '4px 8px' }} onClick={() => runMutation.mutate(ctrl.id)} disabled={runMutation.isPending}><RefreshCw size={12} /></button>
              <button className="btn btn-sm btn-secondary" style={{ padding: '4px 8px' }} onClick={() => setEditControl(isEditing ? null : ctrl)}><Edit3 size={12} /></button>
              <button className="btn btn-sm" style={{ padding: '4px 8px', color: 'var(--accent-red)', background: 'rgba(196,49,75,0.08)', border: '1px solid rgba(196,49,75,0.2)' }} onClick={() => { if (confirm(`Eliminare "${ctrl.name}"?`)) deleteMutation.mutate(ctrl.id); }}><Trash2 size={12} /></button>
            </div>
          )}
        </div>

        {isEditing && isAdmin && (
          <div style={{ padding: 'var(--space-lg)', borderTop: '1px solid var(--border-secondary)', background: 'rgba(0,0,0,0.1)' }}>
            <ControlForm initial={editControl} onSave={(data) => updateMutation.mutate({ id: ctrl.id, data })} onCancel={() => setEditControl(null)} isSaving={updateMutation.isPending} />
          </div>
        )}
      </div>
    );
  };

  // Gruppo collassabile di regole di una tipologia (riusato in tutte le viste)
  const renderRuleGroup = ({ key, label, controlsList, createCategory }) => {
    const open = !!openCat[key];
    return (
      <div key={key} style={{ marginBottom: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 4, background: 'var(--bg-glass)', cursor: 'pointer' }} onClick={() => setOpenCat(p => ({ ...p, [key]: !p[key] }))}>
          {open ? <ChevronDown size={15} style={{ color: 'var(--text-tertiary)' }} /> : <ChevronRight size={15} style={{ color: 'var(--text-tertiary)' }} />}
          <Tag size={14} style={{ color: 'var(--accent-purple)', flexShrink: 0 }} />
          <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>{label}</span>
          <span className="badge badge-blue" style={{ fontSize: '0.72rem' }}>{controlsList.length} regol{controlsList.length === 1 ? 'a' : 'e'}</span>
          {isAdmin && createCategory !== undefined && (
            <button className="btn btn-sm" style={{ marginLeft: 'auto', padding: '2px 10px', fontSize: '0.78rem' }} onClick={(e) => { e.stopPropagation(); openNewRule(createCategory); }}><Plus size={12} /> Nuova regola</button>
          )}
        </div>
        {open && (
          <div style={{ marginLeft: 26, marginTop: 4, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {controlsList.length === 0
              ? <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', margin: 0 }}>Nessuna regola per questa tipologia.</p>
              : controlsList.map(renderControlRow)}
          </div>
        )}
      </div>
    );
  };

  // Nodo area (ricorsivo) per la vista Open space
  const renderAreaNode = (a, depth = 0) => {
    const cats = ambitoCats?.byArea?.[a.id] || [];
    return (
      <div key={a.id} style={{ marginLeft: depth * 16, marginBottom: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 4, cursor: 'pointer' }} onClick={() => setOpenArea(p => ({ ...p, [a.id]: !p[a.id] }))}>
          {openArea[a.id] ? <ChevronDown size={14} style={{ color: 'var(--text-tertiary)' }} /> : <ChevronRight size={14} style={{ color: 'var(--text-tertiary)' }} />}
          <Folder size={14} style={{ color: 'var(--accent-purple)' }} />
          <span style={{ fontSize: 'var(--font-size-sm)' }}>{a.nome}</span>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{cats.length} tipologi{cats.length === 1 ? 'a' : 'e'}</span>
        </div>
        {openArea[a.id] && (
          <div style={{ marginLeft: 22 }}>
            {cats.length === 0 && (!a.children || a.children.length === 0) && <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', padding: '0 10px' }}>Nessun documento.</p>}
            {cats.map(cat => renderRuleGroup({ key: `area-${a.id}-${cat}`, label: cat, controlsList: controlsForCategory(cat), createCategory: cat }))}
            {(a.children || []).map(c => renderAreaNode(c, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  // Form di creazione (mostrato in cima alla vista attiva, con tipologia eventualmente pre-compilata)
  const createFormBlock = showForm && isAdmin ? (
    <div style={{ marginBottom: 'var(--space-xl)', padding: 'var(--space-lg)', background: 'rgba(0,102,204,0.04)', border: '1px solid rgba(0,102,204,0.2)', borderRadius: 4 }}>
      <h4 style={{ marginBottom: 'var(--space-md)', color: 'var(--accent-purple)' }}>Nuova regola{formCategory ? ` — tipologia "${formCategory}"` : ''}</h4>
      <ControlForm
        key={formCategory || '__new'}
        initial={formCategory ? { ...EMPTY_FORM, categories: [formCategory] } : EMPTY_FORM}
        onSave={(data) => createMutation.mutate(data)}
        onCancel={() => { setShowForm(false); setFormCategory(''); }}
        isSaving={createMutation.isPending}
      />
    </div>
  ) : null;

  const tabs = [
    { key: 'tipologia', label: 'Per tipologia' },
    { key: 'catalogo', label: 'Per dipartimento e progetto' },
    { key: 'openspace', label: 'Open space' },
    { key: 'results', label: 'Anomalie', count: stats?.byControl?.reduce((a, c) => a + c.failedCount, 0) ?? 0 },
  ];

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <ShieldCheck size={28} style={{ color: 'var(--accent-cyan)' }} /> Controlli di Conformità
          </h1>
          <p>Definisci controlli deterministici sui campi estratti e monitora i documenti non conformi</p>
        </div>
        {isAdmin && ['tipologia', 'catalogo', 'openspace'].includes(activeTab) && !showForm && !editControl && (
          <button className="btn btn-primary" onClick={() => openNewRule('')}>
            <Plus size={16} /> Nuova regola
          </button>
        )}
      </div>

      {/* ── Stats bar ── */}
      {stats && (
        <div style={{ marginBottom: 'var(--space-xl)' }}>
          {/* Global KO / OK / Totale cards — react to selectedControlId */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 'var(--space-md)', marginBottom: 'var(--space-md)' }}>
            {/* Controlli attivi — always global */}
            <div className="glass-card" style={{ padding: 'var(--space-md)', textAlign: 'center' }}>
              <div style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>{stats.totalControls}</div>
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 4 }}>Controlli attivi</div>
            </div>

            {/* KO */}
            <div className="glass-card" style={{ padding: 'var(--space-md)', textAlign: 'center', border: selectedControlId ? '1px solid rgba(196,49,75,0.4)' : undefined }}>
              <div style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--accent-red)' }}>{displayedKO}</div>
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 4 }}>
                Verifiche KO{selectedStat ? ` — ${selectedStat.name}` : ''}
              </div>
            </div>

            {/* OK */}
            <div className="glass-card" style={{ padding: 'var(--space-md)', textAlign: 'center', border: selectedControlId ? '1px solid rgba(0,128,85,0.4)' : undefined }}>
              <div style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--accent-green)' }}>{displayedOK}</div>
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 4 }}>
                Verifiche OK{selectedStat ? ` — ${selectedStat.name}` : ''}
              </div>
            </div>

            {/* Conformità % */}
            <div className="glass-card" style={{ padding: 'var(--space-md)', textAlign: 'center' }}>
              <div style={{ fontSize: '1.8rem', fontWeight: 700, color: displayedPct == null ? 'var(--text-tertiary)' : displayedPct >= 80 ? 'var(--accent-green)' : displayedPct >= 50 ? 'var(--accent-yellow)' : 'var(--accent-red)' }}>
                {displayedPct != null ? `${displayedPct}%` : '—'}
              </div>
              <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 4 }}>
                Conformità{selectedStat ? ` — ${selectedStat.name}` : ' globale'}
              </div>
              {/* mini progress */}
              {displayedPct != null && (
                <div style={{ height: 3, background: 'var(--border-primary)', borderRadius: 3, overflow: 'hidden', marginTop: 6 }}>
                  <div style={{ height: '100%', width: `${displayedPct}%`, background: displayedPct >= 80 ? 'var(--accent-green)' : displayedPct >= 50 ? 'var(--accent-yellow)' : 'var(--accent-red)', borderRadius: 3 }} />
                </div>
              )}
            </div>
          </div>

          {/* Per-control breakdown — clickable chips */}
          {stats.byControl?.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>
                  Filtra per controllo
                </span>
                {selectedControlId && (
                  <button
                    onClick={() => setSelectedControlId(null)}
                    style={{ fontSize: '0.75rem', color: 'var(--accent-cyan)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}>
                    Mostra tutti
                  </button>
                )}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 'var(--space-sm)' }}>
                {stats.byControl.map(stat => (
                  <ControlStatBar
                    key={stat.id}
                    stat={stat}
                    isSelected={selectedControlId === stat.id}
                    onClick={() => handleControlBarClick(stat.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--border-secondary)', marginBottom: 'var(--space-xl)' }}>
        {tabs.map(t => (
          <button key={t.key} onClick={() => setActiveTab(t.key)}
            style={{ padding: '10px 20px', background: 'none', border: 'none', cursor: 'pointer', fontSize: 'var(--font-size-sm)', fontWeight: activeTab === t.key ? 700 : 400, color: activeTab === t.key ? 'var(--accent-cyan)' : 'var(--text-secondary)', borderBottom: activeTab === t.key ? '2px solid var(--accent-cyan)' : '2px solid transparent', display: 'flex', alignItems: 'center', gap: 6 }}>
            {t.label}
            {t.count > 0 && <span className={`badge ${t.key === 'results' ? 'badge-red' : 'badge-blue'}`} style={{ fontSize: '0.72rem' }}>{t.count}</span>}
          </button>
        ))}
      </div>

      {/* Vista: Per tipologia */}
      {activeTab === 'tipologia' && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          {createFormBlock}
          {isLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-xl)' }}><div className="spinner" /></div>
          ) : (allCategories.length === 0 && globalControls.length === 0) ? (
            <div className="empty-state" style={{ padding: 'var(--space-xl)' }}>
              <ShieldCheck size={40} style={{ color: 'var(--text-tertiary)', marginBottom: 8 }} />
              <p>Nessuna tipologia. Le tipologie compaiono dai documenti elaborati o si creano in "Definizione ambito".</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
              {globalControls.length > 0 && renderRuleGroup({ key: '__global', label: 'Tutte le tipologie (globali)', controlsList: globalControls, createCategory: '' })}
              {allCategories.map(cat => renderRuleGroup({ key: cat, label: cat, controlsList: controlsForCategory(cat), createCategory: cat }))}
            </div>
          )}
        </div>
      )}

      {/* Vista: Per dipartimento e progetto */}
      {activeTab === 'catalogo' && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          {createFormBlock}
          {catalogTree.length === 0 ? (
            <div className="empty-state" style={{ padding: 'var(--space-xl)' }}>
              <FolderTree size={40} style={{ color: 'var(--text-tertiary)', marginBottom: 8 }} />
              <p>Nessun dipartimento. Crea la struttura in "Definizione ambito".</p>
            </div>
          ) : catalogTree.map(dept => (
            <div key={dept.id} style={{ marginBottom: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 4, cursor: 'pointer' }} onClick={() => setOpenDept(p => ({ ...p, [dept.id]: !p[dept.id] }))}>
                {openDept[dept.id] ? <ChevronDown size={15} style={{ color: 'var(--text-tertiary)' }} /> : <ChevronRight size={15} style={{ color: 'var(--text-tertiary)' }} />}
                <Building2 size={16} style={{ color: 'var(--accent-cyan)' }} />
                <span style={{ fontWeight: 600 }}>{dept.nome}</span>
              </div>
              {openDept[dept.id] && (
                <div style={{ marginLeft: 22 }}>
                  {(dept.progetti || []).length === 0 && <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', padding: '0 10px' }}>Nessun progetto.</p>}
                  {(dept.progetti || []).map(proj => {
                    const cats = ambitoCats?.byProgetto?.[proj.id] || [];
                    return (
                      <div key={proj.id} style={{ marginBottom: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 4, cursor: 'pointer' }} onClick={() => setOpenProj(p => ({ ...p, [proj.id]: !p[proj.id] }))}>
                          {openProj[proj.id] ? <ChevronDown size={14} style={{ color: 'var(--text-tertiary)' }} /> : <ChevronRight size={14} style={{ color: 'var(--text-tertiary)' }} />}
                          <Briefcase size={14} style={{ color: 'var(--accent-green)' }} />
                          <span style={{ fontSize: 'var(--font-size-sm)' }}>{proj.nome}</span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{cats.length} tipologi{cats.length === 1 ? 'a' : 'e'}</span>
                        </div>
                        {openProj[proj.id] && (
                          <div style={{ marginLeft: 22 }}>
                            {cats.length === 0
                              ? <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', padding: '0 10px' }}>Nessun documento (nessuna tipologia presente).</p>
                              : cats.map(cat => renderRuleGroup({ key: `proj-${proj.id}-${cat}`, label: cat, controlsList: controlsForCategory(cat), createCategory: cat }))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Vista: Open space */}
      {activeTab === 'openspace' && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          {createFormBlock}
          {areas.length === 0 ? (
            <div className="empty-state" style={{ padding: 'var(--space-xl)' }}>
              <FlaskConical size={40} style={{ color: 'var(--text-tertiary)', marginBottom: 8 }} />
              <p>Nessuna area. Crea le aree dell'Open Space in "Definizione ambito".</p>
            </div>
          ) : areas.map(a => renderAreaNode(a, 0))}
        </div>
      )}

      {/* Results tab */}
      {activeTab === 'results' && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <ResultsPanel stats={stats} initialControlId={selectedControlId} />
        </div>
      )}
    </div>
  );
}
