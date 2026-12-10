import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useUIStore } from '../stores/uiStore.js';
import { useAuthStore } from '../stores/authStore.js';
import {
  Building2, FolderTree, Briefcase, Plus, Edit3, Trash2,
  ChevronRight, ChevronDown, FileText, Search, FolderOpen, Tag, X, FlaskConical, Shapes, Folder
} from 'lucide-react';

// #7: gestione tipologie documentali (categorie) direttamente dal catalogo.
// Le "custom" sono create qui e persistono anche senza documenti; le "automatiche"
// derivano dai documenti/template esistenti e non sono rimovibili da qui.
function CategorySection({ canEdit }) {
  const queryClient = useQueryClient();
  const showToast = useUIStore(s => s.showToast);
  const [newName, setNewName] = useState('');

  const { data: allData } = useQuery({ queryKey: ['compliance-categories'], queryFn: () => api.getComplianceCategories(), staleTime: 60000 });
  const { data: customData } = useQuery({ queryKey: ['custom-categories'], queryFn: () => api.getCustomCategories() });

  const all = allData?.categories || [];
  const custom = customData?.custom || [];
  const customSet = new Set(custom);
  const derived = all.filter(c => !customSet.has(c));

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['custom-categories'] });
    queryClient.invalidateQueries({ queryKey: ['compliance-categories'] });
    queryClient.invalidateQueries({ queryKey: ['document-categories'] });
  };

  const createMut = useMutation({
    mutationFn: (name) => api.createCategory(name),
    onSuccess: () => { setNewName(''); invalidate(); showToast('Tipologia creata', 'success'); },
    onError: (err) => showToast(err.message, 'error'),
  });
  const deleteMut = useMutation({
    mutationFn: (name) => api.deleteCategory(name),
    onSuccess: () => { invalidate(); showToast('Tipologia rimossa', 'success'); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const submit = () => {
    const n = newName.trim();
    if (!n) return;
    if (customSet.has(n) || all.includes(n)) { showToast('Tipologia già esistente', 'error'); return; }
    createMut.mutate(n);
  };

  const chip = (label, removable) => (
    <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 'var(--radius-sm)', fontSize: 'var(--font-size-xs)',
      background: removable ? 'rgba(0,102,204,0.10)' : 'rgba(255,255,255,0.04)',
      border: removable ? '1px solid rgba(0,102,204,0.3)' : '1px solid var(--border-primary)',
      color: removable ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
      <Tag size={11} style={{ color: removable ? 'var(--accent-purple)' : 'var(--text-tertiary)' }} />
      {label}
      {removable && canEdit && (
        <button onClick={() => deleteMut.mutate(label)} title="Rimuovi tipologia"
          style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: 'var(--accent-red)' }}>
          <X size={12} />
        </button>
      )}
    </span>
  );

  return (
    <div className="glass-card" style={{ padding: 'var(--space-lg)', marginTop: 'var(--space-lg)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)' }}>
        <Tag size={18} style={{ color: 'var(--accent-purple)' }} />
        <h3 style={{ fontSize: 'var(--font-size-md)', margin: 0 }}>Tipologie documentali</h3>
        <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>— categorie usate per classificare i documenti</span>
      </div>

      {canEdit && (
        <div style={{ display: 'flex', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)' }}>
          <input className="form-input" placeholder="Nuova tipologia (es. Contratto, Fattura, Verbale)" value={newName}
            onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') submit(); }} maxLength={60} style={{ flex: 1 }} />
          <button className="btn btn-primary" onClick={submit} disabled={createMut.isPending || !newName.trim()}>
            {createMut.isPending ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : <><Plus size={14} /> Aggiungi</>}
          </button>
        </div>
      )}

      {custom.length > 0 && (
        <div style={{ marginBottom: derived.length ? 'var(--space-md)' : 0 }}>
          <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', marginBottom: 6 }}>Create manualmente</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{custom.map(c => chip(c, true))}</div>
        </div>
      )}

      {derived.length > 0 && (
        <div>
          <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', marginBottom: 6 }}>Automatiche <span style={{ color: 'var(--text-tertiary)' }}>(da documenti e template, non rimovibili)</span></div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{derived.map(c => chip(c, false))}</div>
        </div>
      )}

      {all.length === 0 && (
        <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)', margin: 0 }}>
          Nessuna tipologia. {canEdit ? 'Aggiungine una qui sopra o lascia che si popolino dai documenti elaborati.' : 'Si popolano automaticamente dai documenti elaborati.'}
        </p>
      )}
    </div>
  );
}

function CreateDialog({ type, parentId, onClose, onCreated }) {
  const [formData, setFormData] = useState({ codice: '', nome: '', tipo: '', codiceFiscale: '', descrizione: '' });
  const [templateIds, setTemplateIds] = useState([]);
  const showToast = useUIStore(s => s.showToast);

  const { data: templates = [] } = useQuery({
    queryKey: ['templates'],
    queryFn: () => api.getTemplates(),
    enabled: type === 'fascicolo',
  });

  const labels = { ente: 'Ente', dipartimento: 'Dipartimento', progetto: 'Progetto', fascicolo: 'Fascicolo' };

  const mutation = useMutation({
    mutationFn: (data) => {
      if (type === 'ente') return api.createEnte(data);
      if (type === 'dipartimento') return api.createDipartimento({ ...data, enteId: parentId });
      if (type === 'progetto') return api.createProgetto({ ...data, dipartimentoId: parentId });
      return api.createFascicolo({ ...data, progettoId: parentId, templateIds });
    },
    onSuccess: () => { onCreated(); onClose(); showToast(`${labels[type]} creato`, 'success'); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const toggleTpl = (id) => setTemplateIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={onClose}>
      <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 520, width: '90%' }} onClick={e => e.stopPropagation()}>
        <h3 style={{ marginBottom: 'var(--space-lg)' }}>Nuovo {labels[type]}</h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <div>
            <label className="form-label">Codice <span style={{ color: 'var(--text-tertiary)', fontWeight: 400 }}>(opzionale — generato automaticamente se vuoto)</span></label>
            <input className="form-input" value={formData.codice} onChange={e => setFormData({ ...formData, codice: e.target.value })} placeholder="auto-generato dal nome" />
          </div>
          <div>
            <label className="form-label">Nome *</label>
            <input className="form-input" value={formData.nome} onChange={e => setFormData({ ...formData, nome: e.target.value })} placeholder={type === 'fascicolo' ? 'es. Liquidazione SAL 3' : 'es. Comune di Roma'} />
          </div>

          {(type === 'progetto' || type === 'fascicolo') && (
            <div>
              <label className="form-label">Descrizione</label>
              <textarea className="form-input" rows={2} value={formData.descrizione} onChange={e => setFormData({ ...formData, descrizione: e.target.value })} />
            </div>
          )}

          {type === 'fascicolo' && (
            <div>
              <label className="form-label">Tipi di documento attesi <span style={{ color: 'var(--text-tertiary)', fontWeight: 400 }}>(opzionale — solo metadato, non vincola)</span></label>
              <div style={{ maxHeight: 180, overflowY: 'auto', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-sm)', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 4 }}>
                {templates.length === 0 && <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Nessun template disponibile.</span>}
                {templates.map(t => (
                  <label key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 'var(--font-size-xs)', padding: '3px 4px', borderRadius: 4, background: templateIds.includes(t.id) ? 'rgba(0,102,204,0.08)' : 'transparent' }}>
                    <input type="checkbox" checked={templateIds.includes(t.id)} onChange={() => toggleTpl(t.id)} style={{ flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${t.name} (${t.category})`}>{t.name}</span>
                  </label>
                ))}
              </div>
              {templateIds.length > 0 && <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>{templateIds.length} tipo/i selezionati</span>}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end', marginTop: 'var(--space-lg)' }}>
          <button className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button className="btn btn-primary" onClick={() => mutation.mutate(formData)} disabled={mutation.isPending || !formData.nome}>
            {mutation.isPending ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : <><Plus size={14} /> Crea</>}
          </button>
        </div>
      </div>
    </div>
  );
}

function ProgettoRow({ prog, canEdit, onRefresh, tenantSlug, navigate }) {
  const [expanded, setExpanded] = useState(false);
  const [createFasc, setCreateFasc] = useState(false);
  const showToast = useUIStore(s => s.showToast);

  const delProg = useMutation({
    mutationFn: () => api.deleteProgetto(prog.id),
    onSuccess: () => { onRefresh(); showToast('Progetto eliminato', 'success'); },
    onError: (err) => showToast(err.message, 'error'),
  });
  const delFasc = useMutation({
    mutationFn: (id) => api.deleteFascicolo(id),
    onSuccess: () => { onRefresh(); showToast('Fascicolo eliminato', 'success'); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const fascicoli = prog.fascicoli || [];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', padding: 'var(--space-xs) var(--space-sm)', borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)' }}>
        <button onClick={() => setExpanded(!expanded)} title={expanded ? 'Comprimi' : 'Mostra fascicoli'}
          style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 0, color: 'var(--text-secondary)', display: 'flex' }}>
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
        <Briefcase size={14} style={{ color: 'var(--accent-green)' }} />
        <span style={{ fontSize: 'var(--font-size-sm)', flex: 1 }}>{prog.nome}</span>
        {fascicoli.length > 0 && <span className="badge" style={{ fontSize: '0.72rem', background: 'rgba(0,102,204,0.12)', color: 'var(--accent-blue)', border: '1px solid rgba(0,102,204,0.3)' }}>{fascicoli.length} fasc</span>}
        {prog.koCount > 0 && <span className="badge" style={{ fontSize: '0.72rem', background: 'rgba(196,49,75,0.15)', color: 'var(--accent-red)', border: '1px solid rgba(196,49,75,0.3)' }}>{prog.koCount}</span>}
        {prog.okCount > 0 && <span className="badge" style={{ fontSize: '0.72rem', background: 'rgba(0,128,85,0.12)', color: 'var(--accent-green)', border: '1px solid rgba(0,128,85,0.3)' }}>{prog.okCount}</span>}
        <button className="btn btn-sm" onClick={() => navigate(`/${tenantSlug}/documents?progettoId=${prog.id}`)}
          style={{ padding: '2px 5px', background: 'transparent', border: '1px solid var(--border-secondary)' }} title="Vedi documenti">
          <FileText size={10} style={{ color: 'var(--accent-purple)' }} />
        </button>
        {canEdit && (
          <button className="btn btn-sm" onClick={() => setCreateFasc(true)}
            style={{ padding: '2px 5px', background: 'transparent', border: '1px solid var(--border-secondary)' }} title="Aggiungi fascicolo">
            <Plus size={10} style={{ color: 'var(--accent-purple)' }} />
          </button>
        )}
        {canEdit && (
          <button className="btn btn-sm" onClick={() => delProg.mutate()}
            style={{ padding: '2px 5px', background: 'transparent', border: '1px solid var(--border-secondary)', color: 'var(--accent-red)' }} title="Elimina progetto">
            <Trash2 size={10} />
          </button>
        )}
      </div>

      {expanded && (
        <div style={{ marginLeft: 22, marginTop: 2, borderLeft: '1px solid var(--border-primary)', paddingLeft: 'var(--space-sm)' }}>
          {fascicoli.map(f => (
            <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', padding: '2px var(--space-sm)' }}>
              <FolderOpen size={13} style={{ color: 'var(--accent-blue)' }} />
              <span style={{ fontSize: 'var(--font-size-xs)', flex: 1 }}>{f.nome} <span style={{ color: 'var(--text-tertiary)' }}>({f.codice})</span></span>
              {f.koCount > 0 && <span className="badge" style={{ fontSize: '0.72rem', background: 'rgba(196,49,75,0.15)', color: 'var(--accent-red)' }}>{f.koCount}</span>}
              {f.okCount > 0 && <span className="badge" style={{ fontSize: '0.72rem', background: 'rgba(0,128,85,0.12)', color: 'var(--accent-green)' }}>{f.okCount}</span>}
              <button className="btn btn-sm" onClick={() => navigate(`/${tenantSlug}/documents?fascicoloId=${f.id}`)}
                style={{ padding: '1px 4px', background: 'transparent', border: '1px solid var(--border-secondary)' }} title="Vedi documenti">
                <FileText size={9} style={{ color: 'var(--accent-purple)' }} />
              </button>
              {canEdit && (
                <button className="btn btn-sm" onClick={() => delFasc.mutate(f.id)}
                  style={{ padding: '1px 4px', background: 'transparent', border: '1px solid var(--border-secondary)', color: 'var(--accent-red)' }} title="Elimina fascicolo">
                  <Trash2 size={9} />
                </button>
              )}
            </div>
          ))}
          {fascicoli.length === 0 && (
            <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', padding: '2px var(--space-sm)' }}>
              Nessun fascicolo{canEdit ? ' — usa + per crearne uno' : ''}
            </p>
          )}
        </div>
      )}

      {createFasc && (
        <CreateDialog type="fascicolo" parentId={prog.id} onClose={() => setCreateFasc(false)} onCreated={onRefresh} />
      )}
    </div>
  );
}

function TreeNode({ dept, onRefresh, canEdit }) {
  const [expanded, setExpanded] = useState(false);
  const [createType, setCreateType] = useState(null);
  const [createParentId, setCreateParentId] = useState(null);
  const navigate = useNavigate();
  const { tenantSlug } = useParams();
  const showToast = useUIStore(s => s.showToast);
  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: ({ type, id }) => {
      if (type === 'dipartimento') return api.deleteDipartimento(id);
      return api.deleteProgetto(id);
    },
    onSuccess: () => { onRefresh(); showToast('Eliminato', 'success'); },
    onError: (err) => showToast(err.message, 'error'),
  });

  return (
    <div style={{ marginBottom: 'var(--space-sm)' }}>
      {/* Dipartimento level */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', padding: 'var(--space-sm) var(--space-md)', background: 'rgba(0,102,204, 0.04)', borderRadius: 'var(--radius-md)', cursor: 'pointer', color: 'var(--text-primary)' }}
        onClick={() => setExpanded(!expanded)}>
        {expanded ? <ChevronDown size={16} style={{ color: 'var(--text-secondary)' }} /> : <ChevronRight size={16} style={{ color: 'var(--text-secondary)' }} />}
        <FolderTree size={18} style={{ color: 'var(--accent-cyan)' }} />
        <span style={{ fontWeight: 600, flex: 1, color: 'var(--text-primary)' }}>{dept.nome}</span>
        {dept.koCount > 0 && <span className="badge" style={{ fontSize: '0.72rem', background: 'rgba(196,49,75,0.15)', color: 'var(--accent-red)', border: '1px solid rgba(196,49,75,0.3)' }}>{dept.koCount} KO</span>}
        {dept.okCount > 0 && <span className="badge" style={{ fontSize: '0.72rem', background: 'rgba(0,128,85,0.12)', color: 'var(--accent-green)', border: '1px solid rgba(0,128,85,0.3)' }}>{dept.okCount} OK</span>}
        <span className="badge badge-purple" style={{ fontSize: '0.72rem' }}>{dept._count?.progetti || 0} prog</span>
        
        <button className="btn btn-sm" onClick={e => { e.stopPropagation(); navigate(`/${tenantSlug}/documents?dipartimentoId=${dept.id}`); }}
          style={{ padding: '2px 6px', background: 'transparent', border: '1px solid rgba(255,255,255,0.25)' }} title="Vedi documenti">
          <FileText size={12} style={{ color: 'var(--accent-purple)' }} />
        </button>
        {canEdit && (
          <button className="btn btn-sm" onClick={e => { e.stopPropagation(); setCreateType('progetto'); setCreateParentId(dept.id); }}
            style={{ padding: '2px 6px', background: 'transparent', border: '1px solid var(--border-secondary)' }} title="Aggiungi Progetto">
            <Plus size={12} style={{ color: 'var(--accent-purple)' }} />
          </button>
        )}
        {canEdit && (
          <button className="btn btn-sm" onClick={e => { e.stopPropagation(); deleteMutation.mutate({ type: 'dipartimento', id: dept.id }); }}
            style={{ padding: '2px 6px', background: 'transparent', border: '1px solid var(--border-secondary)', color: 'var(--accent-red)' }} title="Elimina">
            <Trash2 size={12} />
          </button>
        )}
      </div>

      {/* Progetti */}
      {expanded && (
        <div style={{ marginLeft: 24, marginTop: 'var(--space-xs)' }}>
          {(dept.progetti || []).map(prog => (
            <ProgettoRow key={prog.id} prog={prog} canEdit={canEdit} onRefresh={onRefresh} tenantSlug={tenantSlug} navigate={navigate} />
          ))}
          {(!dept.progetti || dept.progetti.length === 0) && (
            <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', padding: 'var(--space-xs) var(--space-sm)' }}>Nessun progetto</p>
          )}
        </div>
      )}

      {createType && (
        <CreateDialog
          type={createType}
          parentId={createParentId}
          onClose={() => { setCreateType(null); setCreateParentId(null); }}
          onCreated={onRefresh}
        />
      )}
    </div>
  );
}

// Lotto B: gestione delle aree Open Space (albero, create/annida/rinomina/elimina)
function AreaManagerSection({ canEdit }) {
  const queryClient = useQueryClient();
  const showToast = useUIStore(s => s.showToast);
  const [newName, setNewName] = useState('');

  const { data } = useQuery({ queryKey: ['areas'], queryFn: () => api.getAreas() });
  const areas = data?.areas || [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['areas'] });
    queryClient.invalidateQueries({ queryKey: ['documents'] });
  };
  const createMut = useMutation({ mutationFn: (payload) => api.createArea(payload), onSuccess: () => { invalidate(); showToast('Area creata', 'success'); }, onError: (e) => showToast(e.message, 'error') });
  const updateMut = useMutation({ mutationFn: ({ id, data: d }) => api.updateArea(id, d), onSuccess: () => { invalidate(); showToast('Area aggiornata', 'success'); }, onError: (e) => showToast(e.message, 'error') });
  const deleteMut = useMutation({ mutationFn: (id) => api.deleteArea(id), onSuccess: () => { invalidate(); showToast('Area eliminata', 'success'); }, onError: (e) => showToast(e.message, 'error') });

  const addRoot = () => { const n = newName.trim(); if (!n) return; createMut.mutate({ nome: n }); setNewName(''); };
  const addChild = (parentId) => { const n = (window.prompt('Nome della sotto-area') || '').trim(); if (n) createMut.mutate({ nome: n, parentId }); };
  const rename = (a) => { const n = (window.prompt('Rinomina area', a.nome) || '').trim(); if (n && n !== a.nome) updateMut.mutate({ id: a.id, data: { nome: n } }); };
  const remove = (a) => { if (window.confirm(`Eliminare l'area "${a.nome}"? Le sotto-aree salgono di livello e i documenti vengono scollegati (restano in Open Space).`)) deleteMut.mutate(a.id); };

  const renderRow = (a, depth = 0) => (
    <div key={a.id}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', border: '0.5px solid var(--border-primary)', borderRadius: 4, marginLeft: depth * 22, marginBottom: 4 }}>
        <Folder size={15} style={{ color: 'var(--accent-purple)', flexShrink: 0 }} />
        <span style={{ fontSize: '0.85rem', color: 'var(--text-primary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.nome}</span>
        {a.docCount > 0 && <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{a.docCount} doc</span>}
        {canEdit && (
          <>
            <button className="btn btn-sm" onClick={() => addChild(a.id)} title="Aggiungi sotto-area" style={{ padding: '2px 6px', background: 'transparent', border: '1px solid var(--border-secondary)' }}><Plus size={12} /></button>
            <button className="btn btn-sm" onClick={() => rename(a)} title="Rinomina" style={{ padding: '2px 6px', background: 'transparent', border: '1px solid var(--border-secondary)' }}><Edit3 size={12} /></button>
            <button className="btn btn-sm" onClick={() => remove(a)} title="Elimina" style={{ padding: '2px 6px', background: 'transparent', border: '1px solid var(--border-secondary)', color: 'var(--accent-red)' }}><Trash2 size={12} /></button>
          </>
        )}
      </div>
      {(a.children || []).map(c => renderRow(c, depth + 1))}
    </div>
  );

  return (
    <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)' }}>
        <FlaskConical size={18} style={{ color: 'var(--accent-purple)' }} />
        <h3 style={{ fontSize: 'var(--font-size-md)', margin: 0 }}>Aree dell'Open Space</h3>
        <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>— organizzazione libera, senza dipartimento</span>
      </div>
      {canEdit && (
        <div style={{ display: 'flex', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)' }}>
          <input className="form-input" placeholder="Nuova area (es. Bozze, Note personali, Gara ponte Nord)" value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addRoot(); }} maxLength={80} style={{ flex: 1 }} />
          <button className="btn btn-primary" onClick={addRoot} disabled={createMut.isPending || !newName.trim()}>
            {createMut.isPending ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : <><Plus size={14} /> Aggiungi</>}
          </button>
        </div>
      )}
      {areas.length === 0 ? (
        <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)', margin: 0 }}>
          Nessuna area.{canEdit ? ' Creane una qui sopra; il ＋ su una riga aggiunge una sotto-area.' : ''}
        </p>
      ) : areas.map(a => renderRow(a))}
    </div>
  );
}

export default function CatalogPage({ embedded = false }) {
  const queryClient = useQueryClient();
  const showToast = useUIStore(s => s.showToast);
  const navigate = useNavigate();
  const { tenantSlug } = useParams();
  const [showCreateDept, setShowCreateDept] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('catalog'); // Definizione ambito: 'open' | 'catalog' | 'tipologie'
  const authUser = useAuthStore(s => s.user);
  const userRole = authUser?.role || 'USER';
  const userDipartimentoId = authUser?.dipartimentoId || null;
  const canEdit = userRole === 'ADMIN';
  const canCreate = userRole === 'ADMIN';
  // REVIEWER can view their dept tree and create projects (but not departments)
  const canCreateProject = userRole === 'ADMIN' || userRole === 'REVIEWER';

  const { data: treeData, isLoading } = useQuery({
    queryKey: ['catalog-tree'],
    queryFn: () => api.getCatalogTree(),
  });

  const handleRefresh = () => queryClient.invalidateQueries({ queryKey: ['catalog-tree'] });

  const tree = treeData?.tree || [];
  const unassigned = treeData?.unassignedCount || 0;

  // RBAC: USER and REVIEWER only see their assigned department
  const filteredByRole = (userRole === 'ADMIN')
    ? tree
    : userDipartimentoId
      ? tree.filter(d => d.id === userDipartimentoId)
      : tree;

  const filteredTree = searchTerm
    ? filteredByRole.filter(d => d.nome.toLowerCase().includes(searchTerm.toLowerCase()) || d.codice.toLowerCase().includes(searchTerm.toLowerCase()))
    : filteredByRole;

  return (
    <div>
      {!embedded ? (
        <div className="page-header">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h1>Definizione ambito</h1>
              <p>Crea e organizza gli ambiti del navigatore: Open Space, dipartimenti e progetti, tipologie.</p>
            </div>
            {canCreate && activeTab === 'catalog' && (
              <button className="btn btn-primary" onClick={() => setShowCreateDept(true)}>
                <Plus size={16} /> Nuovo Dipartimento
              </button>
            )}
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
          <h2 style={{ fontSize: 'var(--font-size-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <Shapes size={18} style={{ color: 'var(--accent-cyan)' }} /> Definizione ambito
          </h2>
          {canCreate && activeTab === 'catalog' && (
            <button className="btn btn-primary btn-sm" onClick={() => setShowCreateDept(true)}>
              <Plus size={16} /> Nuovo Dipartimento
            </button>
          )}
        </div>
      )}

      {/* Schede: Open Space · Dipartimenti e progetti · Tipologie */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border-primary)', marginBottom: 'var(--space-lg)' }}>
        {[{ key: 'open', label: 'Open Space', icon: FlaskConical }, { key: 'catalog', label: 'Dipartimenti e progetti', icon: FolderTree }, { key: 'tipologie', label: 'Tipologie', icon: Tag }].map(t => {
          const active = activeTab === t.key; const Icon = t.icon;
          return (
            <button key={t.key} onClick={() => setActiveTab(t.key)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', fontSize: 'var(--font-size-sm)', padding: '8px 14px', marginBottom: -1, color: active ? 'var(--accent-cyan)' : 'var(--text-secondary)', borderBottom: active ? '2px solid var(--accent-cyan)' : '2px solid transparent' }}>
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Open Space — gestione aree (Lotto B) */}
      {activeTab === 'open' && (
        <AreaManagerSection canEdit={canCreateProject} />
      )}

      {activeTab === 'catalog' && (
      <>
        {/* Stats - clickable to show filtered documents */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-md)', marginBottom: 'var(--space-xl)' }}>
        {/* Dipartimenti card */}
        <div className="glass-card" style={{ padding: 'var(--space-md)', textAlign: 'center', cursor: 'pointer', transition: 'transform 0.15s' }}
          onClick={() => {
            // For USER/REVIEWER: filter by their specific department
            if (userRole !== 'ADMIN' && userDipartimentoId) {
              navigate(`/${tenantSlug}/documents?dipartimentoId=${userDipartimentoId}`);
            } else {
              navigate(`/${tenantSlug}/documents`);
            }
          }}
          onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
          onMouseLeave={e => e.currentTarget.style.transform = ''}>
          <FolderTree size={24} style={{ color: '#0066cc', marginBottom: 'var(--space-xs)' }} />
          <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--text-primary)' }}>{filteredByRole.length}</div>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{userRole === 'ADMIN' ? 'Dipartimenti' : 'Il Tuo Dipartimento'}</div>
        </div>
        {/* Progetti card — total projects count; click navigates to all docs */}
        <div className="glass-card" style={{ padding: 'var(--space-md)', textAlign: 'center', cursor: 'default', transition: 'transform 0.15s' }}
          onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
          onMouseLeave={e => e.currentTarget.style.transform = ''}>
          <Briefcase size={24} style={{ color: '#008055', marginBottom: 'var(--space-xs)' }} />
          <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--text-primary)' }}>{filteredByRole.reduce((sum, d) => sum + (d.progetti?.length || 0), 0)}</div>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Progetti configurati</div>
        </div>
        {/* Non-catalogued docs — ADMIN only — passes unassigned=true */}
        {userRole === 'ADMIN' && (
          <div className="glass-card" style={{ padding: 'var(--space-md)', textAlign: 'center', cursor: 'pointer', transition: 'transform 0.15s' }}
            onClick={() => navigate(`/${tenantSlug}/documents?unassigned=true`)}
            onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-3px)'}
            onMouseLeave={e => e.currentTarget.style.transform = ''}>
            <FileText size={24} style={{ color: '#a66300', marginBottom: 'var(--space-xs)' }} />
            <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--text-primary)' }}>{unassigned}</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Non catalogati</div>
          </div>
        )}
      </div>

      {/* Search */}
      <div style={{ position: 'relative', marginBottom: 'var(--space-lg)' }}>
        <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
        <input className="form-input" placeholder="Cerca dipartimento..." value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)} style={{ paddingLeft: 36 }} />
      </div>

      {/* Tree */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
        {!userDipartimentoId && userRole !== 'ADMIN' && (
          <div style={{ padding: 'var(--space-md)', marginBottom: 'var(--space-md)', borderRadius: 'var(--radius-sm)', background: 'rgba(166,99,0,0.08)', border: '1px solid rgba(166,99,0,0.2)', fontSize: 'var(--font-size-sm)', color: 'var(--accent-yellow)' }}>
            Il tuo account non è assegnato a un dipartimento. Contatta l'amministratore.
          </div>
        )}
        {isLoading ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-xl)' }}><div className="spinner lg" /></div>
        ) : filteredTree.length > 0 ? (
          filteredTree.map(dept => (
            <TreeNode key={dept.id} dept={dept} onRefresh={handleRefresh} canEdit={canEdit || (userRole === 'REVIEWER' && dept.id === userDipartimentoId)} />
          ))
        ) : (
          <div style={{ textAlign: 'center', padding: 'var(--space-xl)', color: 'var(--text-tertiary)' }}>
            <FolderTree size={48} style={{ opacity: 0.3, marginBottom: 'var(--space-md)' }} />
            <h3>{userRole === 'ADMIN' ? 'Nessun dipartimento configurato' : 'Nessun dipartimento assegnato'}</h3>
            <p>{userRole === 'ADMIN' ? 'Crea il primo dipartimento per catalogare i tuoi documenti' : 'Contatta l\'amministratore per l\'assegnazione al tuo dipartimento'}</p>
          </div>
        )}
      </div>

      </>
      )}

      {/* #7: tipologie documentali (categorie) */}
      {activeTab === 'tipologie' && (
        <CategorySection canEdit={canCreateProject} />
      )}

      {showCreateDept && (
        <CreateDialog type="dipartimento" onClose={() => setShowCreateDept(false)} onCreated={handleRefresh} />
      )}
    </div>
  );
}
