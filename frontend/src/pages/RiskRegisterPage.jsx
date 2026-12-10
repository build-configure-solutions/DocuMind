import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useUIStore } from '../stores/uiStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { ShieldAlert, Plus, Trash2, Edit3, Save, X, AlertTriangle, Clock, Paperclip, Search } from 'lucide-react';

const STATUS_LABEL = { OPEN: 'Aperto', MITIGATED: 'Mitigato', ACCEPTED: 'Accettato', CLOSED: 'Chiuso' };
const STATUS_LIST = ['OPEN', 'MITIGATED', 'ACCEPTED', 'CLOSED'];
const SCALE = [
  { v: 1, label: '1 · Basso' }, { v: 2, label: '2 · Medio' },
  { v: 3, label: '3 · Alto' }, { v: 4, label: '4 · Critico' },
];
const LEVEL_STYLE = {
  BASSO: { color: 'var(--accent-green)', bg: 'rgba(34,160,107,0.15)' },
  MEDIO: { color: 'var(--accent-yellow)', bg: 'rgba(224,163,0,0.15)' },
  ALTO: { color: 'var(--accent-orange)', bg: 'rgba(232,131,58,0.18)' },
  CRITICO: { color: 'var(--accent-red)', bg: 'rgba(217,54,44,0.15)' },
};

function LevelBadge({ level, score }) {
  if (!level) return <span style={{ color: 'var(--text-tertiary)' }}>—</span>;
  const s = LEVEL_STYLE[level] || LEVEL_STYLE.MEDIO;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 'var(--radius-full)', fontSize: 'var(--font-size-xs)', fontWeight: 700, color: s.color, background: s.bg }}>
      {level}{score != null && <span style={{ opacity: 0.7, fontWeight: 500 }}>({score})</span>}
    </span>
  );
}

const EMPTY = { code: '', title: '', description: '', area: '', probability: 2, impact: 2, resProbability: '', resImpact: '', controls: '', controlDocumentIds: [], controlDocuments: [], ownerId: '', status: 'OPEN', reviewDate: '' };

export default function RiskRegisterPage() {
  const queryClient = useQueryClient();
  const showToast = useUIStore((s) => s.showToast);
  const userRole = useAuthStore((s) => s.user)?.role || 'USER';
  const canManage = userRole === 'ADMIN' || userRole === 'REVIEWER';
  const isAdmin = userRole === 'ADMIN';

  const [statusFilter, setStatusFilter] = useState('');
  const [editing, setEditing] = useState(null); // null = chiuso; {} = nuovo; {...} = modifica
  const [docQuery, setDocQuery] = useState(''); // ricerca documenti da collegare

  const { data, isLoading } = useQuery({
    queryKey: ['risks', statusFilter],
    queryFn: () => api.getRisks(statusFilter ? { status: statusFilter } : {}),
  });
  const { data: stats } = useQuery({ queryKey: ['risk-stats'], queryFn: () => api.getRiskStats(), staleTime: 30000 });
  const { data: docSearch } = useQuery({
    queryKey: ['risk-doc-search', docQuery],
    queryFn: () => api.getDocuments({ search: docQuery, limit: 8 }),
    enabled: !!editing && docQuery.trim().length >= 2,
    staleTime: 10000,
  });
  const docResults = docSearch?.documents || [];

  const invalidate = () => { queryClient.invalidateQueries({ queryKey: ['risks'] }); queryClient.invalidateQueries({ queryKey: ['risk-stats'] }); };

  const saveMutation = useMutation({
    mutationFn: ({ id, body }) => (id ? api.updateRisk(id, body) : api.createRisk(body)),
    onSuccess: () => { invalidate(); setEditing(null); showToast('Rischio salvato', 'success'); },
    onError: (err) => showToast(err.message, 'error'),
  });
  const deleteMutation = useMutation({
    mutationFn: (id) => api.deleteRisk(id),
    onSuccess: () => { invalidate(); showToast('Rischio eliminato', 'info'); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const risks = data?.risks || [];
  const now = new Date();
  const isDue = (r) => r.reviewDate && new Date(r.reviewDate) < now && r.status !== 'CLOSED';

  const openNew = () => { setDocQuery(''); setEditing({ ...EMPTY }); };
  const openEdit = (r) => { setDocQuery(''); setEditing({
    id: r.id, code: r.code || '', title: r.title, description: r.description || '', area: r.area || '',
    probability: r.probability, impact: r.impact, resProbability: r.resProbability ?? '', resImpact: r.resImpact ?? '',
    controls: r.controls || '', controlDocumentIds: r.controlDocumentIds || [], controlDocuments: r.controlDocuments || [],
    ownerId: r.ownerId || '', status: r.status,
    reviewDate: r.reviewDate ? new Date(r.reviewDate).toISOString().slice(0, 10) : '',
  }); };

  const addDoc = (d) => {
    setEditing((e) => e.controlDocumentIds.includes(d.id) ? e : {
      ...e, controlDocumentIds: [...e.controlDocumentIds, d.id],
      controlDocuments: [...e.controlDocuments, { id: d.id, originalName: d.originalName }],
    });
    setDocQuery('');
  };
  const removeDoc = (id) => setEditing((e) => ({
    ...e, controlDocumentIds: e.controlDocumentIds.filter((x) => x !== id),
    controlDocuments: e.controlDocuments.filter((x) => x.id !== id),
  }));

  const save = () => {
    if (!editing.title.trim()) { showToast('Titolo obbligatorio', 'error'); return; }
    const body = {
      code: editing.code, title: editing.title, description: editing.description, area: editing.area,
      probability: Number(editing.probability), impact: Number(editing.impact),
      resProbability: editing.resProbability === '' ? null : Number(editing.resProbability),
      resImpact: editing.resImpact === '' ? null : Number(editing.resImpact),
      controls: editing.controls, controlDocumentIds: editing.controlDocumentIds, ownerId: editing.ownerId, status: editing.status,
      reviewDate: editing.reviewDate || null,
    };
    saveMutation.mutate({ id: editing.id, body });
  };

  const set = (k, v) => setEditing((e) => ({ ...e, [k]: v }));

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <ShieldAlert size={26} style={{ color: 'var(--accent-orange)' }} /> Registro dei Rischi
          </h1>
          <p>Gestione del ciclo di vita dei rischi (NIS2 art. 21): probabilità×impatto, controlli, rischio residuo, revisioni.</p>
        </div>
        {canManage && (
          <button className="btn btn-primary" onClick={openNew}><Plus size={16} /> Nuovo rischio</button>
        )}
      </div>

      {/* Riepilogo */}
      {stats && (
        <div className="stats-grid" style={{ marginBottom: 'var(--space-lg)' }}>
          <div className="glass-card stat-card"><div className="stat-value">{stats.total}</div><div className="stat-label">Rischi totali</div></div>
          <div className="glass-card stat-card"><div className="stat-value">{stats.open}</div><div className="stat-label">Aperti</div></div>
          <div className="glass-card stat-card"><div className="stat-value" style={{ color: stats.reviewDue ? 'var(--accent-red)' : undefined }}>{stats.reviewDue}</div><div className="stat-label">Revisioni scadute</div></div>
          <div className="glass-card stat-card"><div className="stat-value" style={{ color: 'var(--accent-red)' }}>{(stats.byLevel?.ALTO || 0) + (stats.byLevel?.CRITICO || 0)}</div><div className="stat-label">Alto / Critico</div></div>
        </div>
      )}

      {/* Filtro stato */}
      <div style={{ display: 'flex', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)', flexWrap: 'wrap' }}>
        {['', ...STATUS_LIST].map((s) => (
          <button key={s || 'all'} className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setStatusFilter(s)}>
            {s ? STATUS_LABEL[s] : 'Tutti'}
          </button>
        ))}
      </div>

      <div className="glass-card table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>Codice</th><th>Rischio</th><th>Area</th><th>Responsabile</th>
              <th>Inerente</th><th>Residuo</th><th>Stato</th><th>Revisione</th><th></th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={9} style={{ textAlign: 'center', padding: 'var(--space-xl)' }}><div className="spinner" style={{ margin: '0 auto' }} /></td></tr>
            ) : risks.length === 0 ? (
              <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: 'var(--space-xl)' }}>Nessun rischio registrato.</td></tr>
            ) : risks.map((r) => (
              <tr key={r.id}>
                <td style={{ color: 'var(--text-tertiary)', fontFamily: 'monospace', fontSize: 'var(--font-size-xs)' }}>{r.code || '—'}</td>
                <td style={{ fontWeight: 600 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {r.title}
                    {r.controlDocuments?.length > 0 && (
                      <span title={`${r.controlDocuments.length} documento/i collegato/i`} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: 'var(--text-tertiary)', fontWeight: 500, fontSize: 'var(--font-size-xs)' }}>
                        <Paperclip size={12} />{r.controlDocuments.length}
                      </span>
                    )}
                  </span>
                </td>
                <td style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)' }}>{r.area || '—'}</td>
                <td style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)' }}>{r.owner?.displayName || r.ownerId || '—'}</td>
                <td><LevelBadge level={r.inherentLevel} score={r.inherentScore} /></td>
                <td><LevelBadge level={r.residualLevel} score={r.residualScore} /></td>
                <td><span className="badge badge-gray">{STATUS_LABEL[r.status] || r.status}</span></td>
                <td style={{ fontSize: 'var(--font-size-sm)', whiteSpace: 'nowrap' }}>
                  {r.reviewDate ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: isDue(r) ? 'var(--accent-red)' : 'var(--text-secondary)' }}>
                      {isDue(r) ? <AlertTriangle size={13} /> : <Clock size={13} />}
                      {new Date(r.reviewDate).toLocaleDateString('it-IT')}
                    </span>
                  ) : <span style={{ color: 'var(--text-tertiary)' }}>—</span>}
                </td>
                <td className="sticky-col-right">
                  <div style={{ display: 'flex', gap: 4 }}>
                    {canManage && (
                      <button className="btn btn-sm btn-secondary" onClick={() => openEdit(r)} title="Modifica"><Edit3 size={13} /></button>
                    )}
                    {isAdmin && (
                      <button className="btn btn-sm btn-secondary" style={{ color: 'var(--accent-red)' }} title="Elimina"
                        onClick={() => { if (window.confirm(`Eliminare il rischio "${r.title}"?`)) deleteMutation.mutate(r.id); }}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modale create/edit */}
      {editing && (
        <div className="modal-overlay" onClick={() => setEditing(null)}>
          <div className="modal-content" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editing.id ? 'Modifica rischio' : 'Nuovo rischio'}</h2>
              <button className="btn-icon" onClick={() => setEditing(null)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <div className="content-grid two-cols">
                <div className="form-group"><label className="form-label">Codice</label>
                  <input className="form-input" value={editing.code} onChange={(e) => set('code', e.target.value)} placeholder="es. R-001" /></div>
                <div className="form-group"><label className="form-label">Area / dominio</label>
                  <input className="form-input" value={editing.area} onChange={(e) => set('area', e.target.value)} placeholder="es. supply chain, governance…" /></div>
              </div>
              <div className="form-group"><label className="form-label">Titolo *</label>
                <input className="form-input" value={editing.title} onChange={(e) => set('title', e.target.value)} placeholder="Descrizione sintetica del rischio" /></div>
              <div className="form-group"><label className="form-label">Descrizione</label>
                <textarea className="form-textarea" value={editing.description} onChange={(e) => set('description', e.target.value)} rows={2} /></div>

              <div className="content-grid two-cols">
                <div className="form-group"><label className="form-label">Probabilità (inerente)</label>
                  <select className="form-select" value={editing.probability} onChange={(e) => set('probability', e.target.value)}>{SCALE.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}</select></div>
                <div className="form-group"><label className="form-label">Impatto (inerente)</label>
                  <select className="form-select" value={editing.impact} onChange={(e) => set('impact', e.target.value)}>{SCALE.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}</select></div>
              </div>

              <div className="form-group"><label className="form-label">Controlli / mitigazioni</label>
                <textarea className="form-textarea" value={editing.controls} onChange={(e) => set('controls', e.target.value)} rows={3} placeholder="Misure adottate per ridurre il rischio…" /></div>

              <div className="form-group">
                <label className="form-label">Documenti collegati (evidenza dei controlli)</label>
                {editing.controlDocuments.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {editing.controlDocuments.map((d) => (
                      <span key={d.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 8px', borderRadius: 'var(--radius-full)', background: 'var(--bg-input)', border: '1px solid var(--border-color)', fontSize: 'var(--font-size-xs)' }}>
                        <Paperclip size={12} style={{ color: 'var(--text-tertiary)' }} />
                        {d.originalName}
                        <button type="button" onClick={() => removeDoc(d.id)} title="Rimuovi" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-red)', display: 'flex', padding: 0 }}><X size={12} /></button>
                      </span>
                    ))}
                  </div>
                )}
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)', pointerEvents: 'none' }} />
                  <input className="form-input" style={{ paddingLeft: 32 }} value={docQuery} onChange={(e) => setDocQuery(e.target.value)} placeholder="Cerca un documento per nome…" />
                  {docQuery.trim().length >= 2 && docResults.length > 0 && (
                    <div style={{ position: 'absolute', zIndex: 20, top: '100%', left: 0, right: 0, marginTop: 4, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)', maxHeight: 220, overflowY: 'auto' }}>
                      {docResults.map((d) => {
                        const linked = editing.controlDocumentIds.includes(d.id);
                        return (
                          <button key={d.id} type="button" disabled={linked} onClick={() => addDoc(d)}
                            style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', padding: '8px 12px', background: 'none', border: 'none', borderBottom: '1px solid var(--border-color)', cursor: linked ? 'default' : 'pointer', opacity: linked ? 0.5 : 1, color: 'var(--text-primary)' }}>
                            <Paperclip size={13} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 'var(--font-size-sm)' }}>{d.originalName}</span>
                            {d.finalCategory && <span className="badge badge-gray" style={{ fontSize: 'var(--font-size-xs)' }}>{d.finalCategory}</span>}
                            {linked && <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--accent-green)' }}>collegato</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="content-grid two-cols">
                <div className="form-group"><label className="form-label">Probabilità residua</label>
                  <select className="form-select" value={editing.resProbability} onChange={(e) => set('resProbability', e.target.value)}><option value="">—</option>{SCALE.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}</select></div>
                <div className="form-group"><label className="form-label">Impatto residuo</label>
                  <select className="form-select" value={editing.resImpact} onChange={(e) => set('resImpact', e.target.value)}><option value="">—</option>{SCALE.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}</select></div>
              </div>

              <div className="content-grid two-cols">
                <div className="form-group"><label className="form-label">Responsabile</label>
                  <input className="form-input" value={editing.ownerId} onChange={(e) => set('ownerId', e.target.value)} placeholder="Nome o ruolo (es. CISO)" /></div>
                <div className="form-group"><label className="form-label">Prossima revisione</label>
                  <input className="form-input" type="date" value={editing.reviewDate} onChange={(e) => set('reviewDate', e.target.value)} /></div>
              </div>
              <div className="form-group"><label className="form-label">Stato</label>
                <select className="form-select" value={editing.status} onChange={(e) => set('status', e.target.value)}>{STATUS_LIST.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setEditing(null)}>Annulla</button>
              <button className="btn btn-primary" onClick={save} disabled={saveMutation.isPending}><Save size={15} /> Salva</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
