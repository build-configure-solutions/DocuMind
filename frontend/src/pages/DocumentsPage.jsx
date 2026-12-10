import { useState, useCallback, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams, useParams } from 'react-router-dom';
import JSZip from 'jszip';
import { api } from '../api/client.js';
import { ForensicStatusBadge, isForensicBlocked } from '../components/ForensicPanel.jsx';
import { formatCategory } from '../utils/labels.js';
import { socket } from '../api/socket.js';
import { useUIStore } from '../stores/uiStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { Upload, FileText, Trash2, Play, Search, Building2, Download, Archive, CheckSquare, Square, ShieldAlert, CheckCircle2, XCircle, RotateCcw, Clock, AlertTriangle, PenTool, FileCheck, CircleStop, Table, Bookmark, CloudUpload, MoreHorizontal, SlidersHorizontal, ChevronRight, X } from 'lucide-react';
import CatalogSelector from '../components/CatalogSelector.jsx';
import BulkRerunPipelineDialog from '../components/processing/BulkRerunPipelineDialog.jsx';
import InspectorDrawer from '../components/workspace/InspectorDrawer.jsx';
import SasViyaDeployDialog from '../components/workspace/SasViyaDeployDialog.jsx';
import BulkMenu from '../components/workspace/BulkMenu.jsx';
import { isSasViyaDemo } from '../utils/featureFlags.js';

/* ─── Review status config ─── */
const REVIEW_STATUS_STYLE = {
  // Esito come pallino colorato + testo (design 4.3: niente "pillole")
  APPROVED:         { dot: 'var(--accent-green)',   label: 'Approvato' },
  UNDER_REVIEW:     { dot: 'var(--accent-yellow)',  label: 'In revisione' },
  UNDER_EVALUATION: { dot: 'var(--accent-blue)',    label: 'In valutazione' },
  BATCH_ANOMALY:    { dot: 'var(--accent-red)',     label: 'Anomalia' },
  REJECTED:         { dot: 'var(--text-tertiary)',  label: 'Rifiutato' },
  NONE:             { dot: 'var(--text-tertiary)',  label: '—' },
};

/* ─── Queue tab definitions ─── */
const QUEUE_TABS = [
  { key: 'all',              countKey: 'ALL',              label: 'Tutti',          color: 'var(--accent-purple)', bg: 'rgba(0,102,204,0.15)', border: 'rgba(0,102,204,0.5)' },
  { key: 'UNDER_EVALUATION', countKey: 'UNDER_EVALUATION', label: 'In Valutazione', short: 'In valutazione', color: 'var(--accent-blue)', bg: 'rgba(0,102,204,0.12)',  border: 'rgba(0,102,204,0.4)' },
  { key: 'UNDER_REVIEW',     countKey: 'UNDER_REVIEW',     label: 'In Revisione', short: 'In revisione',   color: 'var(--accent-yellow)', bg: 'rgba(166,99,0,0.12)',  border: 'rgba(166,99,0,0.4)' },
  { key: 'BATCH_ANOMALY',    countKey: 'BATCH_ANOMALY',    label: 'Anomalia', short: 'Anomalie',       color: 'var(--accent-red)', bg: 'rgba(196,49,75,0.12)',   border: 'rgba(196,49,75,0.4)'  },
  { key: 'APPROVED',         countKey: 'APPROVED',         label: 'Approvati',      color: 'var(--accent-green)', bg: 'rgba(0,128,85,0.12)',  border: 'rgba(0,128,85,0.4)' },
  { key: 'REJECTED',         countKey: 'REJECTED',         label: 'Rifiutati',      color: 'var(--text-secondary)', bg: 'rgba(100,116,139,0.12)', border: 'rgba(100,116,139,0.35)' },
  { key: 'compliance',       countKey: null,               label: 'Compliance KO',  color: 'var(--accent-cyan)', bg: 'rgba(0,102,204,0.12)',   border: 'rgba(0,102,204,0.4)',  icon: ShieldAlert },
];

/* ─── Disposition buttons ─── */
function DispositionButtons({ doc, onDone }) {
  const showToast = useUIStore(s => s.showToast);
  const queryClient = useQueryClient();
  const [rejectNote, setRejectNote] = useState(null); // null=hidden, ''=open

  const mutation = useMutation({
    mutationFn: ({ action, note }) => api.setDisposition(doc.id, action, note),
    onSuccess: (_, { action }) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['queue-counts'] });
      const labels = { approve: 'Approvato', reject: 'Rifiutato', send_review: 'Inviato in revisione', reopen: 'Riaperto' };
      showToast(labels[action] || 'Aggiornato', 'success');
      onDone?.();
    },
    onError: err => showToast(err.message, 'error'),
  });

  const act = (action, note) => mutation.mutate({ action, note });
  const pending = mutation.isPending;
  const rs = doc.reviewStatus;

  const btnStyle = (color) => ({
    background: 'none', border: `1px solid ${color}40`, borderRadius: 5,
    cursor: 'pointer', padding: '3px 7px', display: 'flex', alignItems: 'center', gap: 3,
    color, fontSize: '0.75rem', fontWeight: 600, opacity: pending ? 0.5 : 1,
  });

  return (
    <>
      <div style={{ display: 'flex', gap: 3, flexWrap: 'nowrap' }}>
        {/* Approve */}
        {rs !== 'APPROVED' && (
          <button style={btnStyle('var(--accent-green)')} title="Approva" disabled={pending}
            onClick={() => act('approve')}>
            <CheckCircle2 size={12} /> App
          </button>
        )}
        {/* Send to review */}
        {rs !== 'UNDER_REVIEW' && rs !== 'APPROVED' && rs !== 'REJECTED' && (
          <button style={btnStyle('var(--accent-yellow)')} title="Invia in revisione" disabled={pending}
            onClick={() => act('send_review')}>
            <Clock size={12} /> Rev
          </button>
        )}
        {/* Reject */}
        {rs !== 'REJECTED' && (
          <button style={btnStyle('var(--accent-red)')} title="Rifiuta" disabled={pending}
            onClick={() => setRejectNote('')}>
            <XCircle size={12} /> Rif
          </button>
        )}
        {/* Reopen */}
        {(rs === 'APPROVED' || rs === 'REJECTED') && (
          <button style={btnStyle('var(--text-secondary)')} title="Riapri" disabled={pending}
            onClick={() => act('reopen')}>
            <RotateCcw size={12} /> Riapri
          </button>
        )}
      </div>

      {/* Reject note modal */}
      {rejectNote !== null && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000 }}
          onClick={() => setRejectNote(null)}>
          <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 400, width: '90%' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 var(--space-md)' }}>Rifiuta documento</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 'var(--space-md)' }}>
              {doc.originalName}
            </p>
            <textarea
              className="form-input"
              placeholder="Motivazione (opzionale)..."
              value={rejectNote}
              onChange={e => setRejectNote(e.target.value)}
              rows={3}
              style={{ resize: 'vertical', fontFamily: 'inherit' }}
            />
            <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end', marginTop: 'var(--space-md)' }}>
              <button className="btn btn-secondary" onClick={() => setRejectNote(null)}>Annulla</button>
              <button className="btn btn-primary" style={{ background: 'rgba(196,49,75,0.15)', borderColor: 'rgba(196,49,75,0.4)', color: 'var(--accent-red)' }}
                disabled={pending}
                onClick={() => { act('reject', rejectNote); setRejectNote(null); }}>
                <XCircle size={14} /> Rifiuta
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ReviewBadge({ status, validationResults }) {
  if (!status || status === 'NONE') return <span style={{ color: 'var(--text-tertiary)' }}>—</span>;
  const s = REVIEW_STATUS_STYLE[status] || { dot: 'var(--text-tertiary)', label: status };

  // Anomalia batch: il tooltip deve raccogliere TUTTE le cause dell'anomalia.
  // Una regola di compliance non superata, a seconda della severità, viene registrata in punti diversi:
  //   - severità "anomaly"         → validationResults.businessRulesResults
  //   - severità "error"/"warning" → validationResults.errors / warnings (con rule === 'compliance')
  // Le uniamo (insieme alle regole business fallite) così passando il mouse sul badge
  // viene sempre mostrato il dettaglio dell'anomalia, comprese le regole di compliance.
  let failedRules = [];
  if (status === 'BATCH_ANOMALY' && validationResults) {
    const fromRules = (validationResults.businessRulesResults || [])
      .filter(r => !r.passed)
      .map(r => ({ rule: r.rule, message: r.message }));
    const fromCompliance = [...(validationResults.errors || []), ...(validationResults.warnings || [])]
      .filter(e => e.rule === 'compliance')
      .map(e => ({ rule: `Compliance: ${e.field}`, message: e.message }));
    failedRules = [...fromRules, ...fromCompliance];
  }

  const tooltip = failedRules.length > 0
    ? failedRules.map(r => `✗ ${r.rule}${r.message ? `\n  → ${r.message}` : ''}`).join('\n\n')
    : undefined;

  return (
    <span
      className="status-dot"
      title={tooltip}
      style={{ '--dot': s.dot, cursor: tooltip ? 'help' : undefined }}
    >
      {s.label}
      {failedRules.length > 0 && <span style={{ fontWeight: 700, color: 'var(--accent-red)' }}>({failedRules.length})</span>}
    </span>
  );
}

/* ─── Hover preview ─── */
function DocumentHoverName({ doc, openDoc, meta = null }) {
  const [show, setShow] = useState(false);
  const extraction = doc.extractedFields || {};
  const hasFields = Object.keys(extraction).length > 0;

  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}
         onMouseEnter={() => setShow(true)}
         onMouseLeave={() => setShow(false)}>
      <FileText size={16} style={{ color: meta ? 'var(--text-tertiary)' : 'var(--accent-purple)', flexShrink: 0 }} />
      {meta ? (
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}
            onClick={() => openDoc(doc.id)} title={doc.originalName}>{doc.originalName}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>{meta}</div>
        </div>
      ) : (
        <span style={{ fontWeight: 500, cursor: 'pointer', textDecoration: 'underline' }}
          onClick={() => openDoc(doc.id)}>
          {doc.originalName}
        </span>
      )}
      {show && hasFields && (
        <div className="glass-card" style={{
          position: 'absolute', top: '100%', left: 0, marginTop: '8px', zIndex: 100,
          padding: 'var(--space-md)', width: 'max-content', minWidth: '250px', maxWidth: '400px',
          boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
          border: '1px solid var(--accent-purple)'
        }}>
          <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 700, marginBottom: 'var(--space-xs)', color: 'var(--accent-purple)' }}>
            Campi Estratti ({doc.finalCategory || 'N/A'})
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(100px, max-content) 1fr', gap: '4px 8px', fontSize: 'var(--font-size-xs)' }}>
            {Object.entries(extraction).slice(0, 8).map(([k, v], idx) => (
              <div key={idx} style={{ display: 'contents' }}>
                <span style={{ color: 'var(--text-tertiary)', fontWeight: 500 }}>{k}:</span>
                <span style={{ color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block', maxWidth: 200 }} title={typeof v === 'object' ? JSON.stringify(v) : String(v)}>
                  {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                </span>
              </div>
            ))}
            {Object.keys(extraction).length > 8 && (
              <span style={{ gridColumn: 'span 2', color: 'var(--text-tertiary)', fontStyle: 'italic', marginTop: 4 }}>
                ...e altri {Object.keys(extraction).length - 8} campi
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Assign dialog ─── */
function AssignDialog({ docId, docName, currentEnteId, currentDipId, currentProgId, currentFascId, onClose }) {
  const [catalog, setCatalog] = useState({
    enteId: currentEnteId || null,
    dipartimentoId: currentDipId || null,
    progettoId: currentProgId || null,
    fascicoloId: currentFascId || null,
  });
  const queryClient = useQueryClient();
  const showToast = useUIStore(s => s.showToast);

  const assignMutation = useMutation({
    mutationFn: () => api.assignDocument(docId, catalog),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      showToast('Documento assegnato', 'success');
      onClose();
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={onClose}>
      <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 460, width: '90%' }} onClick={e => e.stopPropagation()}>
        <h3 style={{ marginBottom: 'var(--space-xs)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <Building2 size={20} style={{ color: 'var(--accent-purple)' }} /> Assegna a Catalogo
        </h3>
        <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', marginBottom: 'var(--space-lg)' }}>
          {docName}
        </p>
        <CatalogSelector
          dipartimentoId={catalog.dipartimentoId}
          progettoId={catalog.progettoId}
          fascicoloId={catalog.fascicoloId}
          onChange={(next) => setCatalog({ enteId: catalog.enteId, ...next })}
        />
        <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end', marginTop: 'var(--space-lg)' }}>
          <button className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button className="btn btn-primary" onClick={() => assignMutation.mutate()} disabled={assignMutation.isPending}>
            {assignMutation.isPending ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : 'Assegna'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Bulk assign dialog: ambito esistente OPPURE crea nuovo progetto al volo ─── */
function BulkAssignDialog({ ids, onClose }) {
  const [mode, setMode] = useState('existing'); // 'existing' | 'new' | 'area'
  const [catalog, setCatalog] = useState({ dipartimentoId: null, progettoId: null, fascicoloId: null });
  const [deptForNew, setDeptForNew] = useState(''); // '' = scegli | id esistente | 'new'
  const [newDept, setNewDept] = useState({ codice: '', nome: '' });
  const [newProj, setNewProj] = useState({ codice: '', nome: '' });
  const [areaId, setAreaId] = useState('');
  const queryClient = useQueryClient();
  const showToast = useUIStore(s => s.showToast);
  const { data: dipartimenti = [] } = useQuery({ queryKey: ['dipartimenti'], queryFn: () => api.getDipartimenti() });
  const { data: areasData } = useQuery({ queryKey: ['areas'], queryFn: () => api.getAreas() });
  const flatAreas = (() => {
    const out = [];
    const walk = (nodes, depth) => { for (const n of nodes || []) { out.push({ id: n.id, label: `${'  '.repeat(depth)}${n.nome}` }); walk(n.children, depth + 1); } };
    walk(areasData?.areas || [], 0);
    return out;
  })();

  const mutation = useMutation({
    mutationFn: async () => {
      let target = { ...catalog };
      if (mode === 'area') {
        target = { areaId };
      } else if (mode === 'new') {
        let dipartimentoId = deptForNew;
        if (deptForNew === 'new') {
          const d = await api.createDipartimento({ codice: newDept.codice.trim(), nome: newDept.nome.trim() });
          dipartimentoId = d.id;
        }
        const p = await api.createProgetto({ codice: newProj.codice.trim(), nome: newProj.nome.trim(), dipartimentoId });
        target = { dipartimentoId, progettoId: p.id, fascicoloId: null };
      }
      return api.assignDocumentsBulk({ documentIds: ids, ...target });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['catalog-tree'] });
      queryClient.invalidateQueries({ queryKey: ['dipartimenti'] });
      queryClient.invalidateQueries({ queryKey: ['areas'] });
      showToast(`${res?.updated ?? ids.length} documento/i assegnati`, 'success');
      onClose(true);
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const existingInvalid = !catalog.dipartimentoId && !catalog.progettoId && !catalog.fascicoloId;
  const newInvalid = !newProj.codice.trim() || !newProj.nome.trim() || !deptForNew ||
    (deptForNew === 'new' && (!newDept.codice.trim() || !newDept.nome.trim()));
  const areaInvalid = !areaId;
  const disabled = mutation.isPending || (mode === 'existing' ? existingInvalid : mode === 'area' ? areaInvalid : newInvalid);

  const tabBtn = (m, label) => (
    <button onClick={() => setMode(m)} className="btn btn-sm"
      style={{ flex: 1, background: mode === m ? 'rgba(0,102,204,0.15)' : 'transparent', border: '1px solid var(--border-secondary)', color: mode === m ? 'var(--accent-purple)' : 'var(--text-secondary)' }}>
      {label}
    </button>
  );

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={() => onClose(false)}>
      <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 480, width: '92%' }} onClick={e => e.stopPropagation()}>
        <h3 style={{ marginBottom: 'var(--space-md)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <Building2 size={20} style={{ color: 'var(--accent-purple)' }} /> Assegna {ids.length} documenti
        </h3>

        <div style={{ display: 'flex', gap: 'var(--space-sm)', marginBottom: 'var(--space-lg)' }}>
          {tabBtn('existing', 'Ambito esistente')}
          {tabBtn('new', 'Nuovo progetto')}
          {tabBtn('area', 'Area Open Space')}
        </div>

        {mode === 'existing' ? (
          <CatalogSelector
            dipartimentoId={catalog.dipartimentoId}
            progettoId={catalog.progettoId}
            fascicoloId={catalog.fascicoloId}
            onChange={(next) => setCatalog(next)}
          />
        ) : mode === 'area' ? (
          <div>
            <label className="form-label">Area (Open Space)</label>
            <select className="form-select" value={areaId} onChange={e => setAreaId(e.target.value)}>
              <option value="">Seleziona area…</option>
              {flatAreas.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
            {flatAreas.length === 0 && <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 4 }}>Nessuna area. Creale in "Definizione ambito".</p>}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
            <div>
              <label className="form-label">Dipartimento</label>
              <select className="form-select" value={deptForNew} onChange={e => setDeptForNew(e.target.value)}>
                <option value="">Seleziona dipartimento…</option>
                {dipartimenti.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
                <option value="new">Nuovo dipartimento…</option>
              </select>
            </div>
            {deptForNew === 'new' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 'var(--space-sm)' }}>
                <input className="form-input" placeholder="Codice" value={newDept.codice} onChange={e => setNewDept({ ...newDept, codice: e.target.value })} />
                <input className="form-input" placeholder="Nome dipartimento" value={newDept.nome} onChange={e => setNewDept({ ...newDept, nome: e.target.value })} />
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 'var(--space-sm)' }}>
              <input className="form-input" placeholder="Codice" value={newProj.codice} onChange={e => setNewProj({ ...newProj, codice: e.target.value })} />
              <input className="form-input" placeholder="Nome nuovo progetto" value={newProj.nome} onChange={e => setNewProj({ ...newProj, nome: e.target.value })} />
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end', marginTop: 'var(--space-lg)' }}>
          <button className="btn btn-secondary" onClick={() => onClose(false)}>Annulla</button>
          <button className="btn btn-primary" onClick={() => mutation.mutate()} disabled={disabled}>
            {mutation.isPending ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : (mode === 'new' ? 'Crea e assegna' : 'Assegna')}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Stato di ELABORAZIONE in parole semplici (colonna "Elaborazione" del banco) ─── */
const PROCESSING_DONE = { COMPLETED: { label: 'Completato', color: 'var(--text-secondary)' }, FAILED: { label: 'Errore', color: 'var(--accent-red)' }, CANCELLED: { label: 'Interrotto', color: 'var(--text-tertiary)' }, UPLOADED: { label: 'Da elaborare', color: 'var(--text-tertiary)' }, REVIEWING: { label: 'In attesa di revisione', color: 'var(--accent-yellow)' } };
function processingLabel(doc) {
  if (isForensicBlocked(doc.forensicStatus) && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(doc.status)) {
    return { label: 'Bloccato', title: 'Fermo per il controllo forense: vedi il pannello Analisi forense', color: 'var(--accent-yellow)' };
  }
  return PROCESSING_DONE[doc.status] || { label: 'In corso…', color: 'var(--accent-blue)', busy: true };
}
function docKind(doc) {
  if (/sheet|excel/i.test(doc.mimeType || '') || /\.(xlsx|xlsm|xls)$/i.test(doc.originalName || '')) return 'Excel';
  return doc.isDigital ? 'Digitale' : 'Scansione';
}

/* ─── Stile pulsante-icona azioni di riga (coerente, come da mockup) ─── */
const ICON_BTN = { width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 4, border: '1px solid var(--border-secondary)', background: 'transparent', cursor: 'pointer', flexShrink: 0, padding: 0 };

/* ─── Sortable table header ─── */
function SortableTh({ label, field, sort, setSort, style }) {
  const active = sort.by === field;
  const toggle = () => setSort(s => (s.by === field ? { by: field, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { by: field, dir: 'asc' }));
  return (
    <th onClick={toggle} title="Ordina" style={{ ...style, cursor: 'pointer', userSelect: 'none' }}>
      {label}{active ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
    </th>
  );
}

/* ─── Main page ─── */
export default function DocumentsPage({ embedded = false }) {
  const [dragOver, setDragOver] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null); // null = idle | { done, total } durante l'upload a lotti
  const [filter, setFilter] = useState({ status: '', category: '', search: '', dipartimentoId: '', progettoId: '', fascicoloId: '', dateFrom: '', dateTo: '', reviewStatus: '' });
  const [smartTab, setSmartTab] = useState('all'); // 'all' | reviewStatus key | 'compliance'
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [sort, setSort] = useState({ by: 'createdAt', dir: 'desc' });
  const [searchInput, setSearchInput] = useState(''); // input grezzo → filter.search con debounce
  const [assignDoc, setAssignDoc] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [bulkExporting, setBulkExporting] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [selectingAll, setSelectingAll] = useState(false);
  const [bulkActioning, setBulkActioning] = useState(false);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [sasDeployOpen, setSasDeployOpen] = useState(false); // DEMO "Deploy data on SAS Viya"
  const [filtersOpen, setFiltersOpen] = useState(false); // popover "Filtri" del banco (workspace)
  const filtersRef = useRef(null);
  useEffect(() => {
    if (!filtersOpen) return undefined;
    const onDown = (e) => { if (filtersRef.current && !filtersRef.current.contains(e.target)) setFiltersOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setFiltersOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [filtersOpen]);
  const sasViyaDemo = embedded && isSasViyaDemo();
  const [inspectorDocId, setInspectorDocId] = useState(null);
  const selectAllRef = useRef(null);

  // Bulk Rerun state
  const [showBulkRerunDialog, setShowBulkRerunDialog] = useState(false);
  const [rerunFromStep, setRerunFromStep] = useState('quality_analysis');
  const [rerunTemplateId, setRerunTemplateId] = useState('');
  const [selectedProvider, setSelectedProvider] = useState('ollama');
  const [selectedEngine, setSelectedEngine] = useState('');
  const [extractionStrategy, setExtractionStrategy] = useState('AUTO');

  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { tenantSlug } = useParams();
  const queryClient = useQueryClient();
  const showToast = useUIStore((s) => s.showToast);
  const userRole = useAuthStore((s) => s.user)?.role || 'USER';
  const canManage = userRole === 'ADMIN' || userRole === 'REVIEWER';
  // Fase 5: disposition + elimina-soft in blocco sono disponibili anche all'USER (che nel banco vede
  // solo i propri upload); il backend applica lo scope own-uploads + la policy. AUDITOR resta sola-lettura.
  const canDispose = userRole !== 'AUDITOR';

  // Apre il documento: nel workspace nel drawer Inspector, altrimenti in pagina intera
  const openDoc = (id) => { if (embedded) setInspectorDocId(id); else navigate(`/${tenantSlug}/processing/${id}`); };

  // Debounce ricerca: riversa l'input nel filtro dopo 300ms (evita una query per ogni tasto)
  useEffect(() => {
    const t = setTimeout(() => setFilter(f => ({ ...f, search: searchInput })), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Torna a pagina 1 quando cambiano filtri, ordinamento o dimensione pagina
  useEffect(() => { setPage(1); }, [filter.status, filter.category, filter.search, filter.dipartimentoId, filter.progettoId, filter.fascicoloId, filter.dateFrom, filter.dateTo, pageSize, sort.by, sort.dir]);

  const urlDipId = searchParams.get('dipartimentoId') || '';
  const urlProgId = searchParams.get('progettoId') || '';
  const urlFascId = searchParams.get('fascicoloId') || '';
  const urlAreaId = searchParams.get('areaId') || '';
  const urlCategory = searchParams.get('category') || '';
  const urlUnassigned = searchParams.get('unassigned') === 'true';

  const queryFilter = { ...filter };
  if (urlDipId && !filter.dipartimentoId) queryFilter.dipartimentoId = urlDipId;
  if (urlProgId && !filter.progettoId) queryFilter.progettoId = urlProgId;
  if (urlFascId && !filter.fascicoloId) queryFilter.fascicoloId = urlFascId;
  if (urlAreaId) queryFilter.areaId = urlAreaId;
  if (urlCategory && !filter.category) queryFilter.category = urlCategory;
  if (urlUnassigned) {
    queryFilter.unassigned = true;
    delete queryFilter.dipartimentoId;
    delete queryFilter.progettoId;
  }
  // Queue tabs map to reviewStatus filter (all & compliance are special)
  if (['UNDER_EVALUATION', 'UNDER_REVIEW', 'BATCH_ANOMALY', 'APPROVED', 'REJECTED'].includes(smartTab)) queryFilter.reviewStatus = smartTab;

  // Scope per i conteggi delle tab = ambito corrente SENZA reviewStatus (ogni tab ha il suo conteggio)
  const { reviewStatus: _countIgnoreRs, ...countScope } = queryFilter;

  const { data, isLoading } = useQuery({
    queryKey: ['documents', page, pageSize, sort, queryFilter],
    queryFn: () => api.getDocuments({ page, limit: pageSize, sortBy: sort.by, sortDir: sort.dir, ...queryFilter }),
    enabled: smartTab !== 'compliance',
  });

  const { data: queueCounts } = useQuery({
    queryKey: ['queue-counts', countScope],
    queryFn: () => api.getQueueCounts(countScope),
    staleTime: 30000,
  });

  // Categorie dinamiche per il filtro (sostituiscono l'elenco hard-coded)
  const { data: catData } = useQuery({
    queryKey: ['document-categories'],
    queryFn: () => api.getDocumentCategories(),
    staleTime: 60000,
  });
  const documentCategories = catData?.categories || [];

  // Albero catalogo: risolve i nomi (dip/progetto/fascicolo) nelle facce d'ambito
  const { data: ambitoTreeData } = useQuery({ queryKey: ['catalog-tree'], queryFn: () => api.getCatalogTree(), staleTime: 60000 });
  const { data: areasNavData } = useQuery({ queryKey: ['areas'], queryFn: () => api.getAreas(), staleTime: 60000, enabled: embedded });

  // Firma digitale (N+2): mostra il pulsante solo se il microservizio ha un certificato.
  const { data: signCfg } = useQuery({
    queryKey: ['signature-config'],
    queryFn: () => api.getSignatureConfig(),
    staleTime: 300000,
  });
  const signingEnabled = !!signCfg?.configured;

  const { data: complianceData, isLoading: complianceLoading } = useQuery({
    queryKey: ['compliance-documents', page, filter.category],
    queryFn: () => api.getComplianceDocuments({ page, limit: 15, ...(filter.category && { category: filter.category }) }),
    enabled: smartTab === 'compliance',
  });

  // Real-time: refresh document list when any document is updated by the queue worker.
  // Durante un batch il worker emette MOLTI eventi (per documento × per step): invalidare
  // a ogni evento scatenava una raffica di GET /api/documents che saturava il pool DB.
  // → aggiornamento ottimistico immediato della riga + refetch di sfondo DEBOUNCED (1/s).
  useEffect(() => {
    let refetchTimer = null;
    const scheduleRefetch = () => {
      if (refetchTimer) return; // refetch già in coda entro la finestra
      refetchTimer = setTimeout(() => {
        refetchTimer = null;
        queryClient.invalidateQueries({ queryKey: ['documents'] });
        queryClient.invalidateQueries({ queryKey: ['queue-counts'] });
      }, 1000);
    };
    const handler = (payload) => {
      // Update the specific document in the cache without a full refetch when possible
      if (payload?.docId) {
        queryClient.setQueriesData({ queryKey: ['documents'] }, (old) => {
          if (!old?.documents) return old;
          const changed = old.documents.find(d => d.id === payload.docId);
          if (!changed) return old; // doc not in current page, skip
          return {
            ...old,
            documents: old.documents.map(d =>
              d.id === payload.docId
                ? { ...d, ...(payload.status && { status: payload.status }), ...(payload.reviewStatus && { reviewStatus: payload.reviewStatus }), ...(payload.finalCategory && { finalCategory: payload.finalCategory }) }
                : d
            ),
          };
        });
      }
      // Refetch di sfondo (totali paginazione + contatori), coalescendo le raffiche
      scheduleRefetch();
    };
    socket.on('global-document-update', handler);
    return () => { socket.off('global-document-update', handler); if (refetchTimer) clearTimeout(refetchTimer); };
  }, [queryClient]);

  // Dimensione del lotto: selezioni grandi vengono spezzate in più richieste sequenziali
  // (deve restare <= MAX_UPLOAD_FILES del backend, default 50).
  const UPLOAD_BATCH = 25;

  // #5: invalida in un colpo tutti i contatori che dipendono dai documenti
  const invalidateCounts = () => {
    ['documents', 'queue-counts', 'catalog-tree', 'dashboard', 'trash', 'areas'].forEach(k =>
      queryClient.invalidateQueries({ queryKey: [k] }));
  };

  const deleteMutation = useMutation({
    mutationFn: (id) => api.deleteDocument(id),
    onSuccess: () => {
      invalidateCounts();
      showToast('Documento eliminato', 'info');
    },
  });

  const signMutation = useMutation({
    mutationFn: (id) => api.signDocument(id, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      showToast('Documento firmato (PAdES)', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const cancelMutation = useMutation({
    mutationFn: (id) => api.cancelDocument(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['queue-counts'] });
      showToast('Stop richiesto: la pipeline si fermerà al prossimo step', 'info');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const downloadSigned = async (doc) => {
    try {
      const blob = await api.getSignedBlob(doc.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${doc.originalName.replace(/\.pdf$/i, '')}.signed.pdf`;
      document.body.appendChild(a);
      a.click();
      URL.revokeObjectURL(url);
      a.remove();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const { data: templates = [] } = useQuery({
    queryKey: ['templates'],
    queryFn: () => api.getTemplates(),
    staleTime: 60000,
  });

  const bulkRerunMutation = useMutation({
    mutationFn: (data) => api.bulkRerunPipeline(data),
    onSuccess: () => {
      showToast('Rielaborazione massiva avviata in background', 'success');
      setShowBulkRerunDialog(false);
      setSelectedIds(new Set()); // Deselect all after starting
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const handleFiles = useCallback(async (fileList) => {
    const MAX_UPLOAD_SIZE = 50 * 1024 * 1024; // 50MB/file (allineato al backend)
    const all = Array.from(fileList);
    if (all.length === 0) return;

    // #10: scarta i file oltre 50MB — uno solo farebbe fallire l'intero lotto lato multer
    const oversized = all.filter(f => f.size > MAX_UPLOAD_SIZE);
    const files = all.filter(f => f.size <= MAX_UPLOAD_SIZE);
    if (oversized.length) {
      showToast(`${oversized.length} file oltre 50MB saltati: ${oversized.slice(0, 3).map(f => f.name).join(', ')}${oversized.length > 3 ? '…' : ''}`, 'warning');
    }
    if (files.length === 0) return;

    // #9: ambito d'upload corrente — assegna al dipartimento/progetto/fascicolo selezionato
    const upDip = filter.dipartimentoId || searchParams.get('dipartimentoId') || '';
    const upProg = filter.progettoId || searchParams.get('progettoId') || '';
    const upFasc = filter.fascicoloId || searchParams.get('fascicoloId') || '';
    const upArea = searchParams.get('areaId') || ''; // Lotto B: upload dentro un'area Open Space

    // Spezza in lotti e carica in sequenza, aggregando il risultato in un unico toast.
    const chunks = [];
    for (let i = 0; i < files.length; i += UPLOAD_BATCH) chunks.push(files.slice(i, i + UPLOAD_BATCH));

    setUploadProgress({ done: 0, total: chunks.length });
    let uploaded = 0;
    const duplicates = [];
    let failed = 0;
    for (let c = 0; c < chunks.length; c++) {
      const formData = new FormData();
      if (upDip) formData.append('dipartimentoId', upDip);
      if (upProg) formData.append('progettoId', upProg);
      if (upFasc) formData.append('fascicoloId', upFasc);
      if (upArea) formData.append('areaId', upArea);
      chunks[c].forEach((f) => formData.append('files', f));
      try {
        const result = await api.uploadDocuments(formData);
        uploaded += result.count || 0;
        if (result.duplicates?.length) duplicates.push(...result.duplicates);
      } catch (err) {
        failed += chunks[c].length;
        showToast(`Errore nel lotto ${c + 1}/${chunks.length}: ${err.message}`, 'error');
      }
      setUploadProgress({ done: c + 1, total: chunks.length });
    }
    setUploadProgress(null);
    queryClient.invalidateQueries({ queryKey: ['documents'] });
    queryClient.invalidateQueries({ queryKey: ['queue-counts'] });
    queryClient.invalidateQueries({ queryKey: ['catalog-tree'] });

    const msgs = [];
    if (uploaded > 0) msgs.push(`${uploaded} documento/i caricato/i`);
    if (duplicates.length) msgs.push(`${duplicates.length} duplicato/i ignorato/i`);
    if (failed > 0) msgs.push(`${failed} non caricato/i per errore`);
    if (msgs.length) showToast(msgs.join('. '), (duplicates.length || failed) ? 'warning' : 'success');
    else showToast('Nessun documento nuovo caricato', 'info');
  }, [queryClient, showToast, filter, searchParams]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  const handleFileInput = (e) => {
    if (e.target.files.length) handleFiles(e.target.files);
  };

  const documents = data?.documents || [];
  const pagination = data?.pagination || {};

  /* ─── Facce d'ambito (chip componibili removibili) ─── */
  const ambitoTree = ambitoTreeData?.tree || [];
  const deptMap = {}, projMap = {}, fascMap = {}, projDept = {}, fascProj = {};
  ambitoTree.forEach(d => {
    deptMap[d.id] = d.nome;
    (d.progetti || []).forEach(p => {
      projMap[p.id] = p.nome; projDept[p.id] = d.id;
      (p.fascicoli || []).forEach(f => { fascMap[f.id] = f.nome; fascProj[f.id] = p.id; });
    });
  });
  const areaMap = {};
  const walkAreas = (nodes) => (nodes || []).forEach(a => { areaMap[a.id] = a.nome; walkAreas(a.children); });
  walkAreas(areasNavData?.areas);
  const effDip = filter.dipartimentoId || urlDipId;
  const effProg = filter.progettoId || urlProgId;
  const effFasc = filter.fascicoloId || urlFascId;
  const effCat = filter.category || urlCategory;
  const ambitoFacets = [];
  if (urlUnassigned) ambitoFacets.push({ key: 'unassigned', label: 'Spazio aperto' });
  if (effDip) ambitoFacets.push({ key: 'dipartimentoId', label: `Dip.: ${deptMap[effDip] || '…'}` });
  if (effProg) ambitoFacets.push({ key: 'progettoId', label: `Progetto: ${projMap[effProg] || '…'}` });
  if (effFasc) ambitoFacets.push({ key: 'fascicoloId', label: `Fascicolo: ${fascMap[effFasc] || '…'}` });
  if (effCat) ambitoFacets.push({ key: 'category', label: `Tipologia: ${formatCategory(effCat)}` });

  // Titolo + percorso dell'ambito corrente (intestazione del banco nel workspace)
  const CAT_ROOT = 'Dipartimenti e progetti';
  let ambitoTitle = 'Tutti i documenti';
  let ambitoCrumb = [];
  if (urlAreaId) { ambitoTitle = areaMap[urlAreaId] || 'Area'; ambitoCrumb = ['Open Space']; }
  else if (urlUnassigned) { ambitoTitle = 'Open Space'; ambitoCrumb = ['Documenti non ancora assegnati']; }
  else if (effFasc) {
    const pId = fascProj[effFasc]; const dId = projDept[pId];
    ambitoTitle = fascMap[effFasc] || 'Fascicolo';
    ambitoCrumb = [CAT_ROOT, deptMap[dId], projMap[pId]].filter(Boolean);
  } else if (effProg) {
    ambitoTitle = projMap[effProg] || 'Progetto';
    ambitoCrumb = [CAT_ROOT, deptMap[projDept[effProg]]].filter(Boolean);
  } else if (effDip) { ambitoTitle = deptMap[effDip] || 'Dipartimento'; ambitoCrumb = [CAT_ROOT]; }
  else if (effCat) { ambitoTitle = formatCategory(effCat); ambitoCrumb = ['Tipologie']; }
  // tipologia combinata con un ambito di catalogo: mostrata come chip removibile accanto al titolo
  const catCombined = effCat && (effDip || effProg || effFasc || urlUnassigned || urlAreaId);
  const hasAmbito = ambitoFacets.length > 0 || !!urlAreaId;
  // dentro un progetto/fascicolo la colonna "Dipartimento › Progetto" sarebbe uguale su ogni riga
  const showPlaceCol = !(effProg || effFasc);
  // filtri secondari attivi (popover "Filtri")
  const activeFilterCount = [filter.status, filter.dateFrom, filter.dateTo].filter(Boolean).length + (smartTab === 'compliance' ? 1 : 0);

  const removeFacet = (key) => {
    if (key !== 'unassigned') setFilter(f => ({ ...f, [key]: '' }));
    const next = new URLSearchParams(searchParams);
    next.delete(key);
    setSearchParams(next, { replace: true });
    setPage(1);
  };
  const clearAllAmbito = () => {
    setFilter(f => ({ ...f, dipartimentoId: '', progettoId: '', fascicoloId: '', category: '' }));
    setSearchParams(new URLSearchParams(), { replace: true });
    setPage(1);
  };

  /* ─── Selection helpers ─── */
  const allSelected = documents.length > 0 && documents.every(d => selectedIds.has(d.id));
  const someSelected = documents.some(d => selectedIds.has(d.id));
  const selectionCount = selectedIds.size;

  // keep indeterminate state in sync
  if (selectAllRef.current) {
    selectAllRef.current.indeterminate = someSelected && !allSelected;
  }

  const toggleSelect = (id, e) => {
    e.stopPropagation();
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(prev => {
        const next = new Set(prev);
        documents.forEach(d => next.delete(d.id));
        return next;
      });
    } else {
      setSelectedIds(prev => {
        const next = new Set(prev);
        documents.forEach(d => next.add(d.id));
        return next;
      });
    }
  };

  /* ─── Seleziona tutti i risultati del filtro (non solo la pagina) ─── */
  const handleSelectAllMatching = async () => {
    setSelectingAll(true);
    try {
      const res = await api.getDocumentIds(queryFilter);
      setSelectedIds(new Set(res.ids || []));
      showToast(`${res.ids?.length || 0} documento/i selezionati`, 'info');
    } catch (err) {
      showToast('Errore nella selezione: ' + err.message, 'error');
    } finally {
      setSelectingAll(false);
    }
  };

  /* ─── Disposition in blocco (approva / invia in revisione / rifiuta) ─── */
  const handleBulkDisposition = async (action) => {
    const labels = { approve: 'approvare', send_review: 'inviare in revisione', reject: 'rifiutare', reopen: 'riaprire' };
    if (!window.confirm(`Confermi di ${labels[action]} ${selectionCount} documento/i?`)) return;
    setBulkActioning(true);
    try {
      const res = await api.bulkDisposition(Array.from(selectedIds), action);
      invalidateCounts();
      setSelectedIds(new Set());
      showToast(`${res.updated} documento/i aggiornati`, 'success');
    } catch (err) {
      showToast('Errore: ' + err.message, 'error');
    } finally {
      setBulkActioning(false);
    }
  };

  /* ─── Firma PAdES in blocco ─── */
  const handleBulkSign = async () => {
    if (!window.confirm(`Firmare (PAdES) ${selectionCount} documento/i? Verranno firmati solo i PDF non già firmati.`)) return;
    setBulkActioning(true);
    try {
      const res = await api.bulkSignDocuments(Array.from(selectedIds));
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setSelectedIds(new Set());
      const parts = [`${res.signed} firmati`];
      if (res.skipped) parts.push(`${res.skipped} saltati`);
      if (res.failed) parts.push(`${res.failed} falliti`);
      showToast(parts.join(', '), res.failed ? 'warning' : 'success');
    } catch (err) {
      showToast('Errore firma in blocco: ' + err.message, 'error');
    } finally {
      setBulkActioning(false);
    }
  };

  /* ─── Bulk delete ─── */
  const handleBulkDelete = async () => {
    if (!window.confirm(`Eliminare ${selectionCount} documento/i selezionato/i? L'azione è irreversibile.`)) return;
    setBulkDeleting(true);
    try {
      const result = await api.bulkDeleteDocuments(Array.from(selectedIds));
      invalidateCounts();
      setSelectedIds(new Set());
      showToast(
        `${result.deleted} eliminato/i${result.failed > 0 ? `, ${result.failed} errore/i` : ''}`,
        result.failed > 0 ? 'warning' : 'info'
      );
    } catch (err) {
      showToast('Errore durante la cancellazione: ' + err.message, 'error');
    } finally {
      setBulkDeleting(false);
    }
  };

  /* ─── Bulk ZIP export ─── */
  // Esporta i DATI estratti (CSV multi-template) della selezione → Schema Explorer con scope ids
  const handleExportSelection = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    navigate(`/${tenantSlug}/schema-explorer?ids=${encodeURIComponent(ids.join(','))}`);
  };
  // Salva l'ambito corrente (facce) come vista riutilizzabile nel navigatore
  const handleSaveAmbito = async () => {
    const name = window.prompt('Nome dell\'ambito salvato:', '');
    if (!name || !name.trim()) return;
    const facets = {};
    if (urlUnassigned) facets.unassigned = true;
    if (effDip) facets.dipartimentoId = effDip;
    if (effProg) facets.progettoId = effProg;
    if (effFasc) facets.fascicoloId = effFasc;
    if (effCat) facets.category = effCat;
    const type = effProg ? 'project' : (effCat ? 'tipologia' : 'custom');
    try {
      await api.createWorkspaceView({ name: name.trim(), type, facets });
      queryClient.invalidateQueries({ queryKey: ['workspace-views'] });
      showToast('Ambito salvato', 'success');
    } catch {
      showToast('Errore nel salvataggio dell\'ambito', 'error');
    }
  };

  // Esporta i DATI dell'ambito attivo (senza selezione) → Schema Explorer con le facce correnti
  const handleExportAmbito = () => {
    const params = new URLSearchParams();
    if (urlUnassigned) params.set('unassigned', 'true');
    if (effDip) params.set('dipartimentoId', effDip);
    if (effProg) params.set('progettoId', effProg);
    if (effFasc) params.set('fascicoloId', effFasc);
    if (urlAreaId) params.set('areaId', urlAreaId);
    if (effCat) params.set('category', effCat);
    navigate(`/${tenantSlug}/schema-explorer?${params.toString()}`);
  };

  const handleBulkExport = async () => {
    setBulkExporting(true);
    try {
      const zip = new JSZip();
      let exported = 0;
      
      try {
        const exportDataArray = await api.bulkExportDocuments(Array.from(selectedIds));
        for (const item of exportDataArray) {
          if (item && item.data) {
            const safeName = (item.filename || item.id).replace(/[^a-z0-9]/gi, '_').toLowerCase();
            zip.file(`${safeName}.json`, JSON.stringify(item.data, null, 2));
            exported++;
          }
        }
      } catch (err) {
        showToast('Errore durante esportazione bulk', 'error');
        setBulkExporting(false);
        return;
      }

      if (exported === 0) {
        showToast('Nessun documento esportabile tra i selezionati', 'warning');
        return;
      }
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `export_documenti_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      URL.revokeObjectURL(url);
      a.remove();
      showToast(`${exported} JSON esportati in ZIP`, 'success');
    } catch (err) {
      showToast('Errore durante la creazione del ZIP: ' + err.message, 'error');
    } finally {
      setBulkExporting(false);
    }
  };

  const pageDnD = embedded ? {
    onDragOver: (e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); setDragOver(true); } },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragOver(false); },
    onDrop: (e) => { if (e.dataTransfer?.files?.length) handleDrop(e); else setDragOver(false); },
  } : {};

  return (
    <div {...pageDnD} style={embedded ? { position: 'relative', minHeight: '60vh' } : undefined}>
      {embedded && dragOver && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 50, borderRadius: 'var(--radius-lg)', border: '2px dashed var(--accent-blue)',
          background: 'rgba(0,102,204,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <div style={{ background: 'var(--bg-secondary)', padding: '14px 22px', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)', display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }}>
            <Upload size={18} style={{ color: 'var(--accent-blue)' }} /> Rilascia i file per caricarli in «{ambitoTitle}»
          </div>
        </div>
      )}
      {!embedded && (
        <div className="page-header">
          <h1>Document Analyzer</h1>
          <p>Carica, gestisci e analizza i tuoi documenti</p>
        </div>
      )}

      {embedded ? (
        <>
          <input type="file" id="file-input" multiple accept=".pdf,.jpg,.jpeg,.png,.tiff,.bmp,.xlsx,.xlsm,.xls"
            onChange={handleFileInput} style={{ display: 'none' }} />
          {/* Intestazione dell'ambito: percorso + titolo + conteggio, azioni a destra */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-md)', flexWrap: 'wrap', marginBottom: 'var(--space-md)' }}>
            <div style={{ minWidth: 0, flex: '1 1 320px' }}>
              {ambitoCrumb.length > 0 && (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                  {ambitoCrumb.map((c, i) => (
                    <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      {i > 0 && <ChevronRight size={12} />}{c}
                    </span>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--heading)', letterSpacing: '-0.01em' }}>{ambitoTitle}</h1>
                {pagination.total != null && (
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-tertiary)' }}>{pagination.total} document{pagination.total === 1 ? 'o' : 'i'}</span>
                )}
                {catCombined && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.8rem', padding: '2px 9px', borderRadius: 3, background: 'rgba(0,102,204,0.1)', color: 'var(--accent-purple)' }}>
                    {formatCategory(effCat)}
                    <span onClick={() => removeFacet('category')} style={{ cursor: 'pointer', display: 'flex' }} title="Rimuovi tipologia"><X size={12} /></span>
                  </span>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-sm)', alignItems: 'center', flexWrap: 'wrap' }}>
              {hasAmbito && (
                <button className="btn btn-sm" onClick={handleSaveAmbito} title="Salva questo ambito come vista riutilizzabile"
                  style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Bookmark size={14} /> Salva ambito
                </button>
              )}
              <button className="btn btn-sm btn-secondary" onClick={handleExportAmbito} title="Esporta i dati estratti di questo ambito (CSV multi-template)"
                style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <Table size={14} /> Esporta ambito
              </button>
              <button className="btn btn-sm btn-primary" disabled={uploadProgress !== null}
                onClick={() => window.document.getElementById('file-input').click()}
                title="Carica documenti in questo ambito (oppure trascinali sulla pagina)"
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {uploadProgress !== null
                  ? <><div className="spinner" style={{ width: 13, height: 13, borderWidth: 2 }} /> Caricamento{uploadProgress.total > 1 ? ` ${uploadProgress.done}/${uploadProgress.total}` : '…'}</>
                  : <><Upload size={14} /> Carica documenti</>}
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
      {/* Facce d'ambito (chip componibili removibili) */}
      {ambitoFacets.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 'var(--space-md)' }}>
          <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Ambito:</span>
          {ambitoFacets.map(f => (
            <span key={f.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', padding: '3px 10px', borderRadius: 3, background: 'rgba(0,102,204,0.12)', color: 'var(--accent-purple)', border: '1px solid rgba(0,102,204,0.3)' }}>
              {f.label}
              <span onClick={() => removeFacet(f.key)} style={{ cursor: 'pointer', display: 'flex' }} title="Rimuovi"><XCircle size={13} /></span>
            </span>
          ))}
          {ambitoFacets.length > 1 && (
            <button onClick={clearAllAmbito} style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', fontSize: '0.78rem', cursor: 'pointer', textDecoration: 'underline' }}>
              Azzera ambito
            </button>
          )}
          <button onClick={handleSaveAmbito} title="Salva questo ambito come vista riutilizzabile"
            style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', padding: '3px 10px', borderRadius: 4, background: 'none', border: '1px solid var(--border-secondary)', color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <Bookmark size={13} /> Salva ambito
          </button>
          <button onClick={handleExportAmbito} title="Esporta i dati estratti di questo ambito (CSV multi-template)"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', padding: '3px 10px', borderRadius: 4, background: 'none', border: '1px solid var(--border-secondary)', color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <Table size={13} /> Esporta ambito
          </button>
        </div>
      )}

      {/* Upload Zone (barra compatta) */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => window.document.getElementById('file-input').click()}
        style={{ marginBottom: 'var(--space-lg)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', padding: '10px 14px', border: `1px dashed ${dragOver ? 'var(--accent-purple)' : 'var(--border-secondary)'}`, borderRadius: 'var(--radius-md)', color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)', background: dragOver ? 'rgba(0,102,204,0.06)' : 'transparent' }}
      >
        <input type="file" id="file-input" multiple accept=".pdf,.jpg,.jpeg,.png,.tiff,.bmp,.xlsx,.xlsm,.xls"
          onChange={handleFileInput} style={{ display: 'none' }} />
        {uploadProgress !== null ? (
          <>
            <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
            <span>Caricamento in corso{uploadProgress.total > 1 ? ` (lotto ${uploadProgress.done}/${uploadProgress.total})` : ''}...</span>
          </>
        ) : (
          <>
            <Upload size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <span>Trascina qui i documenti, o <span style={{ color: 'var(--accent-purple)' }}>clicca per selezionare</span></span>
            <span style={{ marginLeft: 'auto', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>PDF, JPG, PNG, TIFF, Excel · max 50MB</span>
          </>
        )}
      </div>

        </>
      )}

      {embedded ? (
        /* Esiti (con conteggi) + ricerca + Filtri: una sola riga */
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap', marginBottom: 'var(--space-md)' }}>
          {/* Esiti come schede sottolineate (design 4.3) */}
          <div role="tablist" aria-label="Esito" className="tabs-underline">
            {QUEUE_TABS.filter(t => t.key !== 'compliance').map(tab => {
              const active = smartTab === tab.key;
              const count = queueCounts?.[tab.countKey] ?? null;
              return (
                <button key={tab.key} role="tab" aria-selected={active} className={active ? 'active' : ''}
                  onClick={() => { setSmartTab(tab.key); setPage(1); }}>
                  {tab.short || tab.label}
                  {count !== null && <b>{count}</b>}
                </button>
              );
            })}
          </div>
          <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 360 }}>
            <Search size={15} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input className="form-input" placeholder="Cerca per nome o contenuto…" value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)} style={{ paddingLeft: 34, paddingTop: 7, paddingBottom: 7 }} />
          </div>
          <div ref={filtersRef} style={{ position: 'relative' }}>
            <button className="btn btn-sm btn-secondary" onClick={() => setFiltersOpen(o => !o)} aria-expanded={filtersOpen}
              style={{ display: 'flex', alignItems: 'center', gap: 6, ...(activeFilterCount ? { borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)' } : {}) }}>
              <SlidersHorizontal size={14} /> Filtri{activeFilterCount ? ` (${activeFilterCount})` : ''}
            </button>
            {filtersOpen && (
              <div style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 60, width: 320, padding: 'var(--space-md)', background: 'var(--bg-secondary)',
                border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
                <div>
                  <label className="form-label">Elaborazione</label>
                  <select className="form-select" value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })}>
                    <option value="">Tutte</option>
                    <option value="UPLOADED">Da elaborare</option>
                    <option value="COMPLETED">Completate</option>
                    <option value="REVIEWING">In attesa di revisione</option>
                    <option value="FAILED">In errore</option>
                    <option value="CANCELLED">Interrotte</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Caricati</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', alignItems: 'center', gap: '6px 8px', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                    <span>dal</span>
                    <input type="date" className="form-input" aria-label="Caricati dal" value={filter.dateFrom} onChange={e => setFilter({ ...filter, dateFrom: e.target.value })} style={{ padding: '5px 8px', width: '100%', minWidth: 0 }} />
                    <span>al</span>
                    <input type="date" className="form-input" aria-label="Caricati al" value={filter.dateTo} onChange={e => setFilter({ ...filter, dateTo: e.target.value })} style={{ padding: '5px 8px', width: '100%', minWidth: 0 }} />
                  </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--font-size-sm)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={smartTab === 'compliance'} onChange={e => { setSmartTab(e.target.checked ? 'compliance' : 'all'); setPage(1); }} />
                  <ShieldAlert size={14} style={{ color: 'var(--accent-cyan)' }} /> Solo controlli compliance non superati
                </label>
                {activeFilterCount > 0 && (
                  <button className="btn btn-sm" style={{ alignSelf: 'flex-start', background: 'none', border: 'none', padding: 0, color: 'var(--accent-blue)' }}
                    onClick={() => { setFilter(f => ({ ...f, status: '', dateFrom: '', dateTo: '' })); if (smartTab === 'compliance') setSmartTab('all'); }}>
                    Azzera filtri
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
      {/* Queue tab-bar */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 'var(--space-md)', flexWrap: 'wrap' }}>
        {QUEUE_TABS.map(tab => {
          const active = smartTab === tab.key;
          const count = tab.countKey ? (queueCounts?.[tab.countKey] ?? null) : null;
          const Icon = tab.icon;
          return (
            <button key={tab.key}
              onClick={() => { setSmartTab(tab.key); setPage(1); }}
              style={{
                padding: '5px 13px', borderRadius: 3, border: '1px solid', fontSize: '0.82rem',
                cursor: 'pointer', fontWeight: active ? 700 : 400,
                display: 'flex', alignItems: 'center', gap: 5,
                background: active ? tab.bg : 'transparent',
                borderColor: active ? tab.border : 'rgba(255,255,255,0.1)',
                color: active ? tab.color : 'var(--text-secondary)',
                transition: 'all 120ms',
              }}>
              {Icon && <Icon size={13} />}
              {tab.label}
              {count !== null && (
                <span style={{
                  background: active ? tab.color + '25' : 'rgba(255,255,255,0.08)',
                  color: active ? tab.color : 'var(--text-tertiary)',
                  borderRadius: 3, padding: '0 6px', fontSize: '0.78rem', fontWeight: 700, minWidth: 18, textAlign: 'center',
                }}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="glass-card" style={{ padding: 'var(--space-md)', marginBottom: 'var(--space-lg)', display: 'flex', gap: 'var(--space-md)', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 250px' }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
          <input className="form-input" placeholder="Cerca documenti..." value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            style={{ paddingLeft: 36 }} />
        </div>
        <select className="form-select" value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })}
          style={{ width: 'auto', minWidth: 150 }}>
          <option value="">Tutti gli stati</option>
          <option value="UPLOADED">Caricato</option>
          <option value="COMPLETED">Completato</option>
          <option value="REVIEWING">In revisione</option>
          <option value="FAILED">Fallito</option>
          <option value="CANCELLED">Interrotto</option>
        </select>
        <select className="form-select" value={filter.category} onChange={(e) => setFilter({ ...filter, category: e.target.value })}
          style={{ width: 'auto', minWidth: 150 }}>
          <option value="">Tutte le categorie</option>
          {documentCategories.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <CatalogSelector
          compact={true}
          dipartimentoId={filter.dipartimentoId}
          progettoId={filter.progettoId}
          fascicoloId={filter.fascicoloId}
          onChange={({ dipartimentoId, progettoId, fascicoloId }) => setFilter({ ...filter, dipartimentoId: dipartimentoId || '', progettoId: progettoId || '', fascicoloId: fascicoloId || '' })}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
          <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>Da:</span>
          <input type="date" className="form-input" style={{ width: 'auto', padding: 'var(--space-xs)' }}
            value={filter.dateFrom} onChange={e => setFilter({ ...filter, dateFrom: e.target.value })} />
          <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>A:</span>
          <input type="date" className="form-input" style={{ width: 'auto', padding: 'var(--space-xs)' }}
            value={filter.dateTo} onChange={e => setFilter({ ...filter, dateTo: e.target.value })} />
        </div>
      </div>

        </>
      )}

      {/* Bulk action toolbar — azioni raggruppate: Esito ▾ · Assegna · Firma · Esporta ▾ · ⋯ | Elimina · azione primaria */}
      {selectionCount > 0 && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap',
          padding: '8px 12px',
          marginBottom: 'var(--space-sm)',
          background: 'rgba(0,102,204,0.08)',
          border: '1px solid rgba(0,102,204,0.28)',
          borderRadius: 'var(--radius-md)',
        }}>
          {/* Selezione */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginRight: 'var(--space-sm)' }}>
            <CheckSquare size={16} style={{ color: 'var(--accent-purple)' }} />
            <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', whiteSpace: 'nowrap' }}>
              {selectionCount} selezionat{selectionCount === 1 ? 'o' : 'i'}
            </span>
            {(pagination.total || 0) > selectionCount && (
              <button type="button" onClick={handleSelectAllMatching} disabled={selectingAll}
                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--accent-purple)', fontSize: 'var(--font-size-xs)', cursor: 'pointer', textDecoration: 'underline', whiteSpace: 'nowrap' }}>
                {selectingAll ? '…' : `Seleziona tutti i ${pagination.total}`}
              </button>
            )}
            <button type="button" onClick={() => setSelectedIds(new Set())}
              style={{ background: 'none', border: 'none', padding: 0, color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)', cursor: 'pointer', textDecoration: 'underline' }}>
              Deseleziona
            </button>
          </div>

          <div style={{ width: 1, alignSelf: 'stretch', background: 'rgba(0,102,204,0.25)' }} />

          {/* Azioni raggruppate */}
          <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap', alignItems: 'center' }}>
            {canDispose && (
              <BulkMenu label="Esito" icon={CheckCircle2} disabled={bulkActioning} title="Approva, invia in revisione, rifiuta o riapri"
                items={[
                  { key: 'approve', label: 'Approva', icon: CheckCircle2, color: 'var(--accent-green)', onClick: () => handleBulkDisposition('approve') },
                  { key: 'review', label: 'Invia in revisione', icon: Clock, color: 'var(--accent-yellow)', onClick: () => handleBulkDisposition('send_review') },
                  { key: 'reject', label: 'Rifiuta', icon: XCircle, color: 'var(--accent-red)', onClick: () => handleBulkDisposition('reject') },
                  { key: 'reopen', label: 'Riapri', icon: RotateCcw, onClick: () => handleBulkDisposition('reopen') },
                ]} />
            )}
            <button className="btn btn-sm btn-secondary" onClick={() => setBulkAssignOpen(true)}
              style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <Building2 size={13} style={{ color: 'var(--accent-purple)' }} /> Assegna
            </button>
            {/* Firma sempre visibile (come nella pagina del documento): disattivata con spiegazione se non disponibile */}
            <button className="btn btn-sm btn-secondary" onClick={handleBulkSign}
              disabled={bulkActioning || !canManage || !signingEnabled}
              title={!canManage ? 'Firma riservata ad ADMIN e REVIEWER'
                : !signingEnabled ? 'Certificato di firma non configurato (stato in Impostazioni → Forense)'
                  : 'Firma PAdES dei PDF selezionati'}
              style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <PenTool size={13} style={{ color: 'var(--accent-blue)' }} /> Firma
            </button>
            <BulkMenu label={bulkExporting ? 'Esportando…' : 'Esporta'} icon={Download} disabled={bulkExporting}
              items={[
                { key: 'data', label: 'Dati estratti (CSV)', icon: Table, color: 'var(--accent-cyan)', onClick: handleExportSelection, title: 'CSV multi-template della selezione' },
                { key: 'zip', label: 'Archivio JSON (ZIP)', icon: Archive, color: 'var(--accent-cyan)', onClick: handleBulkExport },
              ]} />
            <BulkMenu label="Altro" icon={MoreHorizontal} iconOnly title="Altre azioni"
              items={[
                { key: 'rerun', label: 'Riesegui pipeline', icon: RotateCcw, color: 'var(--accent-purple)', onClick: () => setShowBulkRerunDialog(true) },
              ]} />
          </div>

          {/* A destra: elimina (discreto) + azione primaria */}
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 'var(--space-sm)', alignItems: 'center' }}>
            {canDispose && (
              <button className="btn btn-sm btn-secondary"
                onClick={handleBulkDelete}
                disabled={bulkDeleting}
                title="Sposta i selezionati nel Cestino"
                aria-label="Sposta i selezionati nel Cestino"
                style={{ color: 'var(--accent-red)', display: 'flex', alignItems: 'center', padding: '4px 8px' }}>
                {bulkDeleting
                  ? <div className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />
                  : <Trash2 size={14} />}
              </button>
            )}
            {sasViyaDemo && (
              <button className="btn btn-sm"
                onClick={() => setSasDeployOpen(true)}
                title="Anteprima integrazione: caricamento dei dati estratti in una tabella CAS di SAS Viya (via SAS MCP Server)"
                style={{
                  display: 'flex', alignItems: 'center', gap: 6, color: '#fff', fontWeight: 600,
                  padding: '6px 14px', border: 'none',
                  background: 'linear-gradient(135deg, #0b6aad 0%, #0a9bb5 100%)',
                  boxShadow: '0 4px 14px rgba(0,102,204,0.35)',
                }}>
                <CloudUpload size={15} /> Deploy data on SAS Viya
              </button>
            )}
          </div>
        </div>
      )}

      {/* Compliance Documents Table */}
      {smartTab === 'compliance' && (
        <div className="glass-card">
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nome File</th>
                  <th>Categoria</th>
                  <th>Dipartimento / Progetto</th>
                  <th>Controlli KO</th>
                  <th>Data</th>
                  <th>Azioni</th>
                </tr>
              </thead>
              <tbody>
                {complianceLoading ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: 'var(--space-xl)' }}>
                    <div className="spinner" style={{ margin: '0 auto' }} />
                  </td></tr>
                ) : (complianceData?.documents || []).length === 0 ? (
                  <tr><td colSpan={6} className="empty-state">
                    <div className="empty-icon"><CheckCircle2 size={36} strokeWidth={1.5} /></div>
                    <h3>Nessuna anomalia compliance</h3>
                    <p>Tutti i documenti analizzati superano i controlli configurati</p>
                  </td></tr>
                ) : (complianceData?.documents || []).map(doc => {
                  const failedResults = (doc.complianceResults || []).filter(r => !r.passed);
                  const errorCount = failedResults.filter(r => r.control.severity === 'error').length;
                  return (
                    <tr key={doc.id} onClick={() => openDoc(doc.id)} style={{ cursor: 'pointer' }}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                          <FileText size={16} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
                          <span style={{ fontWeight: 500 }}>{doc.originalName}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-${doc.finalCategory ? 'purple' : 'gray'}`}>{doc.finalCategory || '—'}</span>
                      </td>
                      <td>
                        <div style={{ fontSize: 'var(--font-size-xs)' }}>
                          {doc.dipartimento?.nome && <div style={{ fontWeight: 500 }}>{doc.dipartimento.nome}</div>}
                          {doc.progetto?.nome && <div style={{ color: 'var(--text-tertiary)' }}>{doc.progetto.nome}</div>}
                          {!doc.dipartimento?.nome && <span style={{ color: 'var(--text-tertiary)' }}>—</span>}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          {failedResults.map(r => (
                            <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <ShieldAlert size={11} style={{ color: r.control.severity === 'error' ? 'var(--accent-red)' : 'var(--accent-yellow)', flexShrink: 0 }} />
                              <span style={{ fontSize: '0.75rem', color: r.control.severity === 'error' ? 'var(--accent-red)' : 'var(--text-secondary)' }}>
                                {r.control.name}
                              </span>
                              <span className={`badge ${r.control.severity === 'error' ? 'badge-red' : 'badge-yellow'}`} style={{ fontSize: '0.72rem' }}>
                                {r.control.severity}
                              </span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)' }}>
                        {new Date(doc.createdAt).toLocaleDateString('it-IT')}
                      </td>
                      <td onClick={e => e.stopPropagation()}>
                        <button className="btn btn-sm btn-primary"
                          onClick={() => openDoc(doc.id)}
                          title="Elabora">
                          <Play size={14} />
                        </button>
                        {canManage && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(doc.status) && (
                          <button className="btn btn-sm btn-secondary"
                            disabled={cancelMutation.isPending}
                            onClick={() => { if (window.confirm('Interrompere l\'analisi di questo documento? La pipeline si fermerà al prossimo step.')) cancelMutation.mutate(doc.id); }}
                            title="Interrompi analisi"
                            style={{ color: 'var(--accent-red)', marginLeft: 4 }}>
                            <CircleStop size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {(complianceData?.pages || 0) > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: 'var(--space-sm)', padding: 'var(--space-lg)' }}>
              <button className="btn btn-sm btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Precedente</button>
              <span style={{ padding: 'var(--space-xs) var(--space-md)', color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)', display: 'flex', alignItems: 'center' }}>
                Pagina {page} di {complianceData.pages}
              </span>
              <button className="btn btn-sm btn-secondary" disabled={page >= complianceData.pages} onClick={() => setPage(page + 1)}>Successiva</button>
            </div>
          )}
        </div>
      )}

      {/* Documents Table */}
      {smartTab !== 'compliance' && <div className="glass-card">
        {embedded ? (
        <div className="table-container">
          <table className="data-table data-table-compact">
            <thead>
              <tr>
                <th style={{ width: 40, textAlign: 'center' }}>
                  <input type="checkbox" ref={selectAllRef} checked={allSelected} onChange={toggleSelectAll}
                    style={{ cursor: 'pointer', width: 15, height: 15 }} title="Seleziona tutti" aria-label="Seleziona tutti" />
                </th>
                <SortableTh label="Documento" field="originalName" sort={sort} setSort={setSort} />
                <SortableTh label="Tipologia" field="finalCategory" sort={sort} setSort={setSort} />
                {showPlaceCol && <th title="Dipartimento › Progetto (o Open Space)">Collocazione</th>}
                <th>Esito</th>
                <SortableTh label="Elaborazione" field="status" sort={sort} setSort={setSort} />
                <SortableTh label="Elaborato il" field="processedAt" sort={sort} setSort={setSort} />
                <th style={{ width: 1 }}></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={showPlaceCol ? 8 : 7} style={{ textAlign: 'center', padding: 'var(--space-xl)' }}>
                  <div className="spinner" style={{ margin: '0 auto' }} />
                </td></tr>
              ) : documents.length === 0 ? (
                <tr><td colSpan={showPlaceCol ? 8 : 7} className="empty-state">
                  <div className="empty-icon"><FileText size={36} strokeWidth={1.5} /></div>
                  <h3>Nessun documento in questo ambito</h3>
                  <p>Usa «Carica documenti» o trascina qui i file.</p>
                </td></tr>
              ) : documents.map((doc) => {
                const isSelected = selectedIds.has(doc.id);
                const proc = processingLabel(doc);
                const ocrHint = doc.qualityDetails?.preAnalysis && doc.qualityDetails?.recommendedRoute === 'OCR';
                const forensicIssue = doc.forensicStatus && !['CLEAN', 'INHERITED', 'SKIPPED_CERTIFIED', 'OVERRIDDEN'].includes(doc.forensicStatus);
                const meta = (
                  <>
                    {docKind(doc)} · {new Date(doc.createdAt).toLocaleDateString('it-IT')}
                    {ocrHint && <span style={{ color: 'var(--accent-orange)' }}> · consiglia OCR</span>}
                    {forensicIssue && <> · <ForensicStatusBadge status={doc.forensicStatus} size="0.6rem" /></>}
                  </>
                );
                return (
                  <tr key={doc.id} onClick={() => openDoc(doc.id)}
                    style={{ cursor: 'pointer', background: isSelected ? 'rgba(0,102,204,0.05)' : undefined }}>
                    <td style={{ textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={isSelected} onChange={e => toggleSelect(doc.id, e)}
                        style={{ cursor: 'pointer', width: 15, height: 15 }} aria-label={`Seleziona ${doc.originalName}`} />
                    </td>
                    <td><DocumentHoverName doc={doc} openDoc={openDoc} meta={meta} /></td>
                    <td>
                      {doc.finalCategory
                        ? <span style={{ color: 'var(--text-primary)', whiteSpace: 'nowrap' }} title={doc.finalCategory}>{formatCategory(doc.finalCategory)}</span>
                        : <span style={{ color: 'var(--text-tertiary)' }}>—</span>}
                    </td>
                    {showPlaceCol && (
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }} title={[doc.dipartimento?.nome, doc.progetto?.nome].filter(Boolean).join(' › ')}>
                        <div style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {doc.dipartimento
                            ? <>{doc.dipartimento.nome}{doc.progetto && <><span style={{ color: 'var(--text-tertiary)' }}> › </span>{doc.progetto.nome}</>}</>
                            : <span style={{ color: 'var(--text-tertiary)' }}>{doc.areaId ? 'Open Space' : 'Non assegnato'}</span>}
                        </div>
                      </td>
                    )}
                    <td><ReviewBadge status={doc.reviewStatus} validationResults={doc.validationResults} /></td>
                    <td style={{ fontSize: '0.82rem', color: proc.color, whiteSpace: 'nowrap' }} title={proc.title}>
                      {proc.busy && <span className="spinner" style={{ display: 'inline-block', width: 10, height: 10, borderWidth: 2, marginRight: 6, verticalAlign: 'middle' }} />}
                      {proc.label}
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}
                      title={doc.processedAt ? `Fine elaborazione: ${new Date(doc.processedAt).toLocaleString('it-IT')}` : 'Non ancora elaborato'}>
                      {doc.processedAt
                        ? new Date(doc.processedAt).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit' })
                        : <span style={{ color: 'var(--text-tertiary)' }}>—</span>}
                    </td>
                    <td onClick={e => e.stopPropagation()}>
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center', justifyContent: 'flex-end' }}>
                        {doc.signedAt && (
                          <button style={{ ...ICON_BTN, width: 28, height: 28 }} title={`Scarica PDF firmato (${new Date(doc.signedAt).toLocaleDateString('it-IT')})`}
                            onClick={() => downloadSigned(doc)}>
                            <FileCheck size={14} style={{ color: 'var(--accent-green)' }} />
                          </button>
                        )}
                        {canManage && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(doc.status) && (
                          <button style={{ ...ICON_BTN, width: 28, height: 28 }} title="Interrompi analisi" disabled={cancelMutation.isPending}
                            onClick={() => { if (window.confirm('Interrompere l\'analisi di questo documento? La pipeline si fermerà al prossimo step.')) cancelMutation.mutate(doc.id); }}>
                            <CircleStop size={14} style={{ color: 'var(--accent-red)' }} />
                          </button>
                        )}
                        <button onClick={() => openDoc(doc.id)} title="Apri dettaglio" aria-label="Apri dettaglio"
                          style={{ background: 'none', border: 'none', padding: 2, cursor: 'pointer', display: 'inline-flex' }}>
                          <ChevronRight size={16} style={{ color: 'var(--text-tertiary)' }} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        ) : (
        <div className="table-container">
          <table className="data-table" style={{ minWidth: 1200 }}>
            <thead>
              <tr>
                <th style={{ width: 36, textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    ref={selectAllRef}
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    style={{ cursor: 'pointer', width: 15, height: 15 }}
                    title="Seleziona tutti"
                  />
                </th>
                <SortableTh label="Nome File" field="originalName" sort={sort} setSort={setSort} style={{ minWidth: 200 }} />
                <th style={{ width: 90 }}>Tipo</th>
                <SortableTh label="Categoria" field="finalCategory" sort={sort} setSort={setSort} style={{ width: 120 }} />
                <th style={{ width: 110 }}>Disposition</th>
                <th style={{ width: 120 }}>Dipartimento</th>
                <th style={{ width: 110 }}>Progetto</th>
                <SortableTh label="Stato" field="status" sort={sort} setSort={setSort} style={{ width: 110, whiteSpace: 'nowrap' }} />
                <SortableTh label="Data" field="createdAt" sort={sort} setSort={setSort} style={{ width: 90 }} />
                <th className="sticky-col-right" style={{ width: 72, whiteSpace: 'nowrap' }}></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={10} style={{ textAlign: 'center', padding: 'var(--space-xl)' }}>
                  <div className="spinner" style={{ margin: '0 auto' }} />
                </td></tr>
              ) : documents.length === 0 ? (
                <tr><td colSpan={10} className="empty-state">
                  <div className="empty-icon"><FileText size={36} strokeWidth={1.5} /></div>
                  <h3>Nessun documento</h3>
                  <p>Carica il tuo primo documento per iniziare l'analisi</p>
                </td></tr>
              ) : documents.map((doc) => {
                const isSelected = selectedIds.has(doc.id);
                return (
                  <tr key={doc.id}
                    onClick={() => openDoc(doc.id)}
                    style={{ cursor: 'pointer', background: isSelected ? 'rgba(0,102,204,0.07)' : undefined }}>
                    <td style={{ textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={e => toggleSelect(doc.id, e)}
                        style={{ cursor: 'pointer', width: 15, height: 15 }}
                      />
                    </td>
                    <td>
                      <DocumentHoverName doc={doc} openDoc={openDoc} />
                    </td>
                    <td>
                      <span className={`badge ${doc.isDigital ? 'badge-blue' : 'badge-yellow'}`}>
                        {doc.isDigital ? 'Digitale' : 'Immagine'}
                      </span>
                      {/* Pre-analisi qualità (digitali, prima dell'elaborazione): qualità testo + rotta consigliata */}
                      {doc.qualityScore != null && doc.qualityDetails?.preAnalysis && (
                        <div style={{ marginTop: 3, fontSize: '0.72rem', lineHeight: 1.3, whiteSpace: 'nowrap' }}
                          title="Pre-analisi del testo estratto (pdf-parse), prima dell'elaborazione">
                          <span style={{ fontWeight: 600, color: doc.qualityScore >= 0.7 ? 'var(--accent-green)' : doc.qualityScore >= 0.5 ? 'var(--accent-yellow)' : 'var(--accent-red)' }}>
                            Qualità {Math.round(doc.qualityScore * 100)}%
                          </span>
                          {doc.qualityDetails?.recommendedRoute && (
                            <span style={{ color: doc.qualityDetails.recommendedRoute === 'OCR' ? 'var(--accent-orange)' : 'var(--text-tertiary)' }}>
                              {' · '}{doc.qualityDetails.recommendedRoute === 'OCR' ? 'consiglia OCR' : 'OK PDFParse'}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`badge badge-${doc.finalCategory ? 'purple' : 'gray'}`}>
                        {doc.finalCategory || '—'}
                      </span>
                      {doc.forensicStatus && (
                        <div style={{ marginTop: 3 }}><ForensicStatusBadge status={doc.forensicStatus} size="0.6rem" /></div>
                      )}
                    </td>
                    <td>
                      <ReviewBadge status={doc.reviewStatus} validationResults={doc.validationResults} />
                    </td>
                    <td>
                      {doc.dipartimento
                        ? <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 500 }}>{doc.dipartimento.nome}</div>
                        : <span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>—</span>}
                    </td>
                    <td>
                      {doc.progetto
                        ? <span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>{doc.progetto.nome}</span>
                        : <span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>—</span>}
                    </td>
                    <td>
                      <span className={`badge ${doc.status === 'COMPLETED' ? 'badge-green' : doc.status === 'FAILED' ? 'badge-red' : doc.status === 'CANCELLED' ? 'badge-gray' : 'badge-yellow'}`}>
                        {doc.status === 'CANCELLED' ? 'INTERROTTO' : doc.status}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)' }}>
                      {new Date(doc.createdAt).toLocaleDateString('it-IT')}
                    </td>
                    <td className="sticky-col-right" onClick={e => e.stopPropagation()}>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                        {/* Scarica PDF firmato — solo se firmato */}
                        {doc.signedAt && (
                          <button style={ICON_BTN} title={`Scarica PDF firmato (${new Date(doc.signedAt).toLocaleDateString('it-IT')})`}
                            onClick={() => downloadSigned(doc)}>
                            <FileCheck size={15} style={{ color: 'var(--accent-green)' }} />
                          </button>
                        )}
                        {/* Interrompi — solo su documenti in elaborazione */}
                        {canManage && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(doc.status) && (
                          <button style={ICON_BTN} title="Interrompi analisi" disabled={cancelMutation.isPending}
                            onClick={() => { if (window.confirm('Interrompere l\'analisi di questo documento? La pipeline si fermerà al prossimo step.')) cancelMutation.mutate(doc.id); }}>
                            <CircleStop size={15} style={{ color: 'var(--accent-red)' }} />
                          </button>
                        )}
                        {/* Apri nell'Inspector — le altre azioni sono nella toolbar (su selezione) e nell'Inspector */}
                        <button className="btn btn-sm btn-primary" style={{ width: 30, height: 30, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                          onClick={() => openDoc(doc.id)} title="Apri (Inspector)">
                          <Play size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        )}

        {/* Pagination */}
        {(pagination.total || 0) > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-md)', padding: 'var(--space-lg)', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)' }}>
              <span><strong style={{ color: 'var(--text-primary)' }}>{pagination.total}</strong> documenti</span>
              <span style={{ color: 'var(--text-tertiary)' }}>·</span>
              <span>per pagina</span>
              <select className="form-select" value={pageSize} onChange={e => setPageSize(Number(e.target.value))} style={{ width: 'auto', padding: '2px 8px' }}>
                {[15, 30, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
              <button className="btn btn-sm btn-secondary" disabled={page <= 1} onClick={() => setPage(1)} title="Prima pagina">«</button>
              <button className="btn btn-sm btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Precedente</button>
              <span style={{ padding: 'var(--space-xs) var(--space-md)', color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)' }}>
                Pagina {page} di {pagination.totalPages || 1}
              </span>
              <button className="btn btn-sm btn-secondary" disabled={page >= (pagination.totalPages || 1)} onClick={() => setPage(page + 1)}>Successiva</button>
              <button className="btn btn-sm btn-secondary" disabled={page >= (pagination.totalPages || 1)} onClick={() => setPage(pagination.totalPages || 1)} title="Ultima pagina">»</button>
            </div>
          </div>
        )}
      </div>}

      {/* Assign Dialog */}
      {assignDoc && (
        <AssignDialog
          docId={assignDoc.id}
          docName={assignDoc.originalName}
          currentEnteId={assignDoc.enteId}
          currentDipId={assignDoc.dipartimentoId}
          currentProgId={assignDoc.progettoId}
          currentFascId={assignDoc.fascicoloId}
          onClose={() => setAssignDoc(null)}
        />
      )}

      {/* Inspector drawer (workspace): apre il dettaglio senza lasciare il banco */}
      {inspectorDocId && (
        <InspectorDrawer docId={inspectorDocId} onClose={() => setInspectorDocId(null)} />
      )}

      {/* Bulk Assign Dialog */}
      {bulkAssignOpen && (
        <BulkAssignDialog
          ids={Array.from(selectedIds)}
          onClose={(ok) => { setBulkAssignOpen(false); if (ok) setSelectedIds(new Set()); }}
        />
      )}

      {/* DEMO: Deploy data on SAS Viya (simulazione, nessuna chiamata a Viya) */}
      {sasDeployOpen && (
        <SasViyaDeployDialog
          ids={Array.from(selectedIds)}
          documents={documents}
          ambitoLabel={ambitoFacets.map(f => f.label.replace(/^[^:]+:\s*/, '')).join('_')}
          onClose={() => setSasDeployOpen(false)}
        />
      )}

      {/* Bulk Rerun Dialog */}
      {showBulkRerunDialog && (
        <BulkRerunPipelineDialog
          documentIds={Array.from(selectedIds)}
          templates={templates}
          rerunFromStep={rerunFromStep}
          setRerunFromStep={setRerunFromStep}
          rerunTemplateId={rerunTemplateId}
          setRerunTemplateId={setRerunTemplateId}
          selectedProvider={selectedProvider}
          setSelectedProvider={setSelectedProvider}
          selectedEngine={selectedEngine}
          setSelectedEngine={setSelectedEngine}
          extractionStrategy={extractionStrategy}
          setExtractionStrategy={setExtractionStrategy}
          bulkRerunMutation={bulkRerunMutation}
          onClose={() => setShowBulkRerunDialog(false)}
        />
      )}
    </div>
  );
}
