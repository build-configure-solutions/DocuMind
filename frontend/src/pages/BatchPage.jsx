import { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useUIStore } from '../stores/uiStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { socket } from '../api/socket.js';
import CatalogSelector from '../components/CatalogSelector.jsx';
import {
  FolderOpen, Plus, Play, Pause, Trash2, FileText, CheckCircle, XCircle,
  Clock, Building2, ChevronDown, ChevronRight, RefreshCw, AlertTriangle,
  Loader2, Terminal, Edit3, Save, Cloud, HardDrive, Tag,
} from 'lucide-react';

const STATUS_COLORS = {
  COMPLETED: 'var(--accent-green)',
  FAILED: 'var(--accent-red)',
  REVIEWING: 'var(--accent-yellow)',
  CLASSIFIED: 'var(--accent-blue)',
  EXTRACTING: 'var(--accent-purple)',
  VALIDATING: 'var(--accent-cyan)',
  UPLOADED: 'var(--text-tertiary)',
};

function StatusBadge({ status }) {
  // Stato del job con pallino + testo in italiano (design 4.3)
  const map = {
    ACTIVE: ['var(--accent-green)', 'Attivo'], PAUSED: ['var(--accent-yellow)', 'In pausa'],
    COMPLETED: ['var(--accent-blue)', 'Completato'], FAILED: ['var(--accent-red)', 'Errore'],
  };
  const [dot, label] = map[status] || ['var(--text-tertiary)', status];
  return <span className="status-dot" style={{ '--dot': dot }} title={status}>{label}</span>;
}

function DocStatusDot({ status }) {
  const color = STATUS_COLORS[status] || 'var(--text-tertiary)';
  return <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />;
}

function ProgressBar({ processed, failed, total }) {
  if (total === 0) return null;
  const successPct = (processed / total) * 100;
  const failPct = (failed / total) * 100;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ height: 8, background: 'var(--border-secondary)', borderRadius: 'var(--radius-full)', overflow: 'hidden', display: 'flex' }}>
        <div style={{ width: `${successPct}%`, background: 'var(--accent-green)', transition: 'width 0.3s' }} />
        <div style={{ width: `${failPct}%`, background: 'var(--accent-red)', transition: 'width 0.3s' }} />
      </div>
      <div style={{ display: 'flex', gap: 'var(--space-md)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
        <span><CheckCircle size={10} style={{ color: 'var(--accent-green)' }} /> {processed} elaborati</span>
        <span><XCircle size={10} style={{ color: 'var(--accent-red)' }} /> {failed} falliti</span>
        <span><Clock size={10} /> {total - processed - failed} in attesa</span>
      </div>
    </div>
  );
}

/** Expandable execution log for a single batch job */
function BatchJobLog({ jobId }) {
  const { data: job, isLoading, refetch } = useQuery({
    queryKey: ['batch-job', jobId],
    queryFn: () => api.getBatchJob(jobId),
    staleTime: 5000,
  });

  useEffect(() => {
    const handler = (payload) => {
      if (payload?.batchJobId === jobId || payload?.event === 'batch-update') {
        refetch();
      }
    };
    socket.on('global-document-update', handler);
    socket.on('batch-job-updated', handler);
    return () => {
      socket.off('global-document-update', handler);
      socket.off('batch-job-updated', handler);
    };
  }, [jobId, refetch]);

  if (isLoading) {
    return (
      <div style={{ padding: 'var(--space-md)', textAlign: 'center' }}>
        <Loader2 size={16} className="spin" style={{ color: 'var(--text-tertiary)' }} />
      </div>
    );
  }

  const docs = job?.documents || [];

  return (
    <div style={{ marginTop: 'var(--space-md)', borderTop: '1px solid var(--border-secondary)', paddingTop: 'var(--space-md)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-sm)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', fontWeight: 600 }}>
          <Terminal size={14} style={{ color: 'var(--accent-purple)' }} />
          Log Esecuzione ({docs.length} documenti)
        </div>
        <button className="btn btn-sm btn-secondary" onClick={() => refetch()} title="Aggiorna">
          <RefreshCw size={12} />
        </button>
      </div>

      {docs.length === 0 ? (
        <div style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)', padding: 'var(--space-md)' }}>
          Nessun documento elaborato ancora
        </div>
      ) : (
        <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {docs.map(doc => (
            <div key={doc.id}
              style={{
                display: 'flex', alignItems: 'center', gap: 'var(--space-sm)',
                padding: '5px var(--space-sm)',
                background: 'var(--bg-glass)',
                borderRadius: 'var(--radius-sm)',
                fontSize: 'var(--font-size-xs)',
              }}>
              <DocStatusDot status={doc.status} />
              <FileText size={11} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                {doc.originalName}
              </span>
              <span style={{ color: STATUS_COLORS[doc.status] || 'var(--text-tertiary)', fontWeight: 600, flexShrink: 0 }}>
                {doc.status}
              </span>
              {doc.finalCategory && (
                <span style={{ color: 'var(--text-tertiary)', flexShrink: 0 }}>{doc.finalCategory}</span>
              )}
              {doc.processingTime && (
                <span style={{ color: 'var(--text-tertiary)', flexShrink: 0 }}>{(doc.processingTime / 1000).toFixed(1)}s</span>
              )}
              {doc.status === 'FAILED' && (
                <AlertTriangle size={11} style={{ color: 'var(--accent-red)', flexShrink: 0 }} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── EditBatchModal ─── */
function EditBatchModal({ job, onClose, onSaved, activeTemplates }) {
  const showToast = useUIStore(s => s.showToast);
  const queryClient = useQueryClient();
  const opts = job.processingOpts || {};
  const [form, setForm] = useState({
    name: job.name || '',
    outputFolder: job.outputFolder || '',
    provider: opts.provider || 'claude',
    engine: opts.engine || '',
    extractionStrategy: opts.extractionStrategy || 'AUTO',
    forcedTemplateId: opts.forcedTemplateId || '',
    dipartimentoId: job.dipartimentoId || null,
    progettoId: job.progettoId || null,
  });

  const mutation = useMutation({
    mutationFn: () => api.updateBatchJob(job.id, {
      name: form.name,
      outputFolder: form.outputFolder || undefined,
      dipartimentoId: form.dipartimentoId,
      progettoId: form.progettoId,
      processingOpts: {
        provider: form.provider,
        engine: form.engine || undefined,
        extractionStrategy: form.extractionStrategy,
        forcedTemplateId: form.forcedTemplateId || undefined,
      },
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['batch-jobs'] });
      showToast('Batch aggiornato', 'success');
      onSaved();
      onClose();
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={onClose}>
      <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 540, width: '92%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}>
        <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Edit3 size={18} style={{ color: 'var(--accent-purple)' }} /> Modifica Batch Job
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <div>
            <label className="form-label">Nome</label>
            <input className="form-input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Nome batch" />
          </div>
          <div>
            <label className="form-label">Cartella/Prefisso Input</label>
            <input className="form-input" value={job.watchFolder} readOnly disabled style={{ opacity: 0.6, cursor: 'not-allowed' }} />
            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
              {job.sourceType === 'blob' ? 'Prefisso Azure Blob — non modificabile' : 'La cartella monitorata non può essere modificata dopo la creazione'}
            </span>
          </div>
          {job.sourceType !== 'blob' && (
            <div>
              <label className="form-label">Cartella Output JSON (opzionale)</label>
              <input className="form-input" value={form.outputFolder} onChange={e => setForm({ ...form, outputFolder: e.target.value })} placeholder="/app/output" />
              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Dove salvare OCR.json e Output.json dopo ogni elaborazione</span>
            </div>
          )}
          {job.sourceType === 'blob' && (
            <div style={{ padding: 'var(--space-sm)', background: 'rgba(0,102,204,0.06)', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(0,102,204,0.15)', fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
              <Cloud size={11} style={{ color: 'var(--accent-cyan)', marginRight: 4 }} />
              Output scritto automaticamente su <code>output/export_OK/</code> o <code>output/export_KO/</code> nel container Azure
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
            <div>
              <label className="form-label">Provider LLM</label>
              <select className="form-select" value={form.provider} onChange={e => setForm({ ...form, provider: e.target.value })}>
                <option value="ollama">Ollama (Locale / Gratis)</option>
                <option value="claude">Claude (Azure AI Foundry)</option>
                <option value="openai">OpenAI (Azure OpenAI)</option>
              </select>
            </div>
            <div>
              <label className="form-label">Engine OCR</label>
              <select className="form-select" value={form.engine} onChange={e => setForm({ ...form, engine: e.target.value })}>
                <option value="">Automatico (raccomandato)</option>
                <option value="tesseract">Tesseract (Locale / Gratis)</option>
                <option value="azure_di">Azure Document Intelligence</option>
              </select>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Usato solo per documenti non-digitali</span>
            </div>
          </div>
          <div>
            <label className="form-label">Template da utilizzare</label>
            <select className="form-select"
              disabled={job.structure === 'fascicoli'}
              style={job.structure === 'fascicoli' ? { opacity: 0.6, cursor: 'not-allowed' } : {}}
              value={job.structure === 'fascicoli' ? 'AUTO' : (form.extractionStrategy === 'AUTO' ? 'AUTO' : form.forcedTemplateId)}
              onChange={e => {
                const val = e.target.value;
                if (val === 'AUTO') {
                  setForm({ ...form, extractionStrategy: 'AUTO', forcedTemplateId: '' });
                } else {
                  setForm({ ...form, extractionStrategy: 'FORCED', forcedTemplateId: val });
                }
              }}
            >
              <option value="AUTO">Automatico (Riconoscimento tramite LLM)</option>
              <optgroup label="Forza Template Specifico">
                {activeTemplates.map(t => (
                  <option key={t.id} value={t.id}>{t.name} ({t.category})</option>
                ))}
              </optgroup>
            </select>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
              {job.structure === 'fascicoli'
                ? 'Cartella di fascicoli: riconoscimento sempre Automatico (tipi misti, classificazione per documento).'
                : 'Scegli se far riconoscere automaticamente il tipo all\'AI o forzare un template specifico (cartelle mono-tipologia).'}
            </span>
          </div>
          <div style={{ padding: 'var(--space-md)', background: 'rgba(0,102,204,0.04)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(0,102,204,0.1)' }}>
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 'var(--space-sm)' }}>
              <Building2 size={13} style={{ color: 'var(--accent-purple)' }} /> Catalogazione
            </label>
            <CatalogSelector
              dipartimentoId={form.dipartimentoId}
              progettoId={form.progettoId}
              onChange={(catalog) => setForm({ ...form, ...catalog })}
            />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end', marginTop: 'var(--space-lg)' }}>
          <button className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button className="btn btn-primary" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : <><Save size={14} /> Salva</>}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BatchPage({ embedded = false }) {
  const navigate = useNavigate();
  const { tenantSlug } = useParams();
  const queryClient = useQueryClient();
  const showToast = useUIStore(s => s.showToast);
  const user = useAuthStore(s => s.user);
  const [showCreate, setShowCreate] = useState(false);
  const [editJob, setEditJob] = useState(null); // batch job being edited
  const [expandedJobs, setExpandedJobs] = useState({});
  const [formData, setFormData] = useState({
    name: '', watchFolder: '/app/watch', outputFolder: '', sourceType: 'local', structure: 'flat', provider: 'claude',
    method: '', engine: '', extractionStrategy: 'AUTO', forcedTemplateId: '',
    dipartimentoId: null, progettoId: null, forcedCategory: '',
  });

  // Ambito di lavoro attivo (quando l'Ingestione vive dentro il Workspace): pre-compila la catalogazione.
  // Se l'ambito è una "tipologia" → modalità tipologia (forcedCategory), senza Dipartimento/Progetto.
  const [searchParams] = useSearchParams();
  const ambitoDip = searchParams.get('dipartimentoId') || null;
  const ambitoProg = searchParams.get('progettoId') || null;
  const ambitoCategory = searchParams.get('category') || '';
  const tipologiaMode = !!ambitoCategory;
  const hasAmbito = !!(ambitoDip || ambitoProg || ambitoCategory);
  // Apre la form "Nuovo Batch" pre-compilando la catalogazione dall'ambito ("Cataloga in: <ambito>")
  const openCreate = () => {
    if (tipologiaMode) {
      setFormData(prev => ({ ...prev, forcedCategory: ambitoCategory, dipartimentoId: null, progettoId: null }));
    } else {
      setFormData(prev => ({ ...prev, dipartimentoId: ambitoDip, progettoId: ambitoProg, forcedCategory: '' }));
    }
    setShowCreate(true);
  };

  const { data: categoriesData } = useQuery({ queryKey: ['compliance-categories'], queryFn: () => api.getComplianceCategories(), staleTime: 60000 });
  const documentCategories = categoriesData?.categories || [];

  const { data: templatesData } = useQuery({ 
    queryKey: ['templates'], 
    queryFn: () => api.getTemplates() 
  });
  // Backend returns array directly OR {templates:[]} — handle both
  const activeTemplates = (Array.isArray(templatesData)
    ? templatesData
    : templatesData?.templates || []
  ).filter(t => t.isActive);

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ['batch-jobs'],
    queryFn: () => api.getBatchJobs(),
    refetchInterval: 10000,
  });

  // Real-time socket updates for batch progress
  useEffect(() => {
    const handler = () => queryClient.invalidateQueries({ queryKey: ['batch-jobs'] });
    socket.on('batch-job-created', handler);
    socket.on('batch-job-updated', handler);
    socket.on('batch-job-deleted', handler);
    return () => {
      socket.off('batch-job-created', handler);
      socket.off('batch-job-updated', handler);
      socket.off('batch-job-deleted', handler);
    };
  }, [queryClient]);

  const createMutation = useMutation({
    mutationFn: () => api.createBatchJob({
      name: formData.name,
      watchFolder: formData.watchFolder,
      outputFolder: formData.outputFolder || undefined,
      sourceType: formData.sourceType,
      structure: formData.sourceType === 'local' ? formData.structure : 'flat',
      dipartimentoId: formData.dipartimentoId,
      progettoId: formData.progettoId,
      processingOpts: {
        provider: formData.provider,
        method: formData.method || undefined,
        engine: formData.engine || undefined,
        extractionStrategy: formData.extractionStrategy,
        forcedTemplateId: formData.forcedTemplateId || undefined,
        forcedCategory: formData.forcedCategory || undefined, // tipologia forzata (modalità tipologia)
      },
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['batch-jobs'] });
      setShowCreate(false);
      setFormData({ name: '', watchFolder: '/app/watch', outputFolder: '', sourceType: 'local', structure: 'flat', provider: 'claude', method: '', engine: '', extractionStrategy: 'AUTO', forcedTemplateId: '', dipartimentoId: null, progettoId: null, forcedCategory: '' });
      showToast('Batch job creato — monitoraggio cartella attivo', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => api.updateBatchJob(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['batch-jobs'] });
      showToast('Aggiornato', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.deleteBatchJob(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['batch-jobs'] });
      showToast('Batch job eliminato', 'info');
    },
  });

  const toggleExpand = (id) => setExpandedJobs(prev => ({ ...prev, [id]: !prev[id] }));

  const canDelete = user?.role === 'ADMIN';
  const canCreate = user?.role === 'ADMIN';
  const canEdit = user?.role === 'ADMIN';
  const isUser = user?.role === 'USER';

  return (
    <div>
      {!embedded && (
        <div className="page-header">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h1>Elaborazione Batch</h1>
              <p>Elabora automaticamente documenti da cartelle monitorate</p>
            </div>
            {canCreate && (
              <button className="btn btn-primary" onClick={openCreate}>
                <Plus size={16} /> Nuovo Batch
              </button>
            )}
          </div>
        </div>
      )}
      {embedded && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
          <h2 style={{ fontSize: 'var(--font-size-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <FolderOpen size={18} style={{ color: 'var(--accent-purple)' }} /> Elaborazione Batch
          </h2>
          {canCreate && (
            <button className="btn btn-primary btn-sm" onClick={openCreate}>
              <Plus size={16} /> Nuovo Batch
            </button>
          )}
        </div>
      )}

      {/* Info Banner */}
      <div className="glass-card" style={{ padding: 'var(--space-md)', marginBottom: 'var(--space-xl)', display: 'flex', alignItems: 'center', gap: 'var(--space-md)', background: 'rgba(0,102,204, 0.05)', border: '1px solid rgba(0,102,204, 0.15)' }}>
        <FolderOpen size={24} style={{ color: 'var(--accent-purple)', flexShrink: 0 }} />
        <div style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)' }}>
          {isUser
            ? 'Visualizza i batch job assegnati al tuo profilo. Puoi espandere i dettagli e mettere in pausa le elaborazioni.'
            : 'Crea un batch job per monitorare una cartella. I documenti aggiunti verranno elaborati automaticamente. Espandi un job per vedere il log di esecuzione in tempo reale.'}
        </div>
      </div>

      {/* Jobs List */}
      {isLoading ? (
        <div style={{ textAlign: 'center', padding: 'var(--space-3xl)' }}><div className="spinner lg" /></div>
      ) : jobs.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          {jobs.map(job => (
            <div key={job.id} className="glass-card" style={{ padding: 'var(--space-lg)' }}>
              {/* Header row */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', marginBottom: 'var(--space-md)' }}>
                <FolderOpen size={20} style={{ color: 'var(--accent-purple)' }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{job.name || 'Batch Job'}</div>
                  <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
                    {job.sourceType === 'blob' ? `Azure Blob (Prefisso: ${job.watchFolder})` : `In: ${job.watchFolder}`}
                  </div>
                  {job.outputFolder && (
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--accent-cyan)', fontFamily: 'monospace' }}>
                      Out: {job.outputFolder}
                    </div>
                  )}
                </div>
                <StatusBadge status={job.status} />

                {/* Actions */}
                <div style={{ display: 'flex', gap: 'var(--space-xs)' }}>
                  {/* Expand/collapse log */}
                  <button className="btn btn-sm btn-secondary"
                    onClick={() => toggleExpand(job.id)}
                    title={expandedJobs[job.id] ? 'Nascondi log' : 'Mostra log esecuzione'}
                    style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Terminal size={13} />
                    {expandedJobs[job.id] ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  </button>

                  {/* Edit (ADMIN only) */}
                  {canEdit && (
                    <button className="btn btn-sm btn-secondary"
                      onClick={() => setEditJob(job)}
                      title="Modifica">
                      <Edit3 size={13} />
                    </button>
                  )}

                  {job.status === 'ACTIVE' && (
                    <button className="btn btn-sm btn-secondary"
                      onClick={() => updateMutation.mutate({ id: job.id, data: { status: 'PAUSED' } })} title="Pausa">
                      <Pause size={14} />
                    </button>
                  )}
                  {/* Resume only for ADMIN */}
                  {job.status === 'PAUSED' && canEdit && (
                    <button className="btn btn-sm btn-primary"
                      onClick={() => updateMutation.mutate({ id: job.id, data: { status: 'ACTIVE' } })} title="Riprendi">
                      <Play size={14} />
                    </button>
                  )}
                  {canDelete && (
                    <button className="btn btn-sm btn-secondary"
                      onClick={() => deleteMutation.mutate(job.id)}
                      style={{ color: 'var(--accent-red)' }} title="Elimina">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              <ProgressBar processed={job.processedFiles} failed={job.failedFiles} total={job.totalFiles} />

              <div style={{ display: 'flex', gap: 'var(--space-lg)', marginTop: 'var(--space-md)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', flexWrap: 'wrap' }}>
                <span>Creato: {new Date(job.createdAt).toLocaleDateString('it-IT')}</span>
                <span>Da: {job.createdBy?.displayName}</span>
                <span>Documenti totali: {job._count?.documents || 0}</span>
                {job.dipartimentoId && (
                  <span onClick={() => navigate(`/${tenantSlug}/documents?${job.progettoId ? `progettoId=${job.progettoId}` : `dipartimentoId=${job.dipartimentoId}`}`)}
                    style={{ cursor: 'pointer', color: 'var(--accent-purple)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    title="Apri i documenti di questa sorgente nel banco">
                    <Building2 size={10} /> Vedi nel banco →
                  </span>
                )}
              </div>

              {/* Expandable execution log */}
              {expandedJobs[job.id] && <BatchJobLog jobId={job.id} />}
            </div>
          ))}
        </div>
      ) : (
        <div className="glass-card" style={{ padding: 'var(--space-3xl)', textAlign: 'center' }}>
          <FolderOpen size={48} style={{ color: 'var(--text-tertiary)', opacity: 0.3, marginBottom: 'var(--space-md)' }} />
          <h3>Nessun batch job</h3>
          <p style={{ color: 'var(--text-tertiary)' }}>Crea il primo batch job per iniziare l'elaborazione automatica</p>
        </div>
      )}

      {/* Create Dialog */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
          onClick={() => setShowCreate(false)}>
          <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 540, width: '90%', maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginBottom: 'var(--space-lg)' }}>Nuovo Batch Job</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
              <div>
                <label className="form-label">Nome</label>
                <input className="form-input" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="es. Fatture Q1 2026" />
              </div>
              <div>
                <label className="form-label">Sorgente Batch</label>
                <select className="form-select" value={formData.sourceType} onChange={e => {
                  const st = e.target.value;
                  setFormData({ ...formData, sourceType: st, watchFolder: st === 'blob' ? 'input/' : '/app/watch', outputFolder: '' });
                }}>
                  <option value="local">Directory Locale (Docker)</option>
                  <option value="blob">Azure Blob Storage</option>
                </select>
              </div>

              {/* Cartella input — locale */}
              {formData.sourceType === 'local' && (
                <div>
                  <label className="form-label">Cartella Monitorata (Input) *</label>
                  <input className="form-input" value={formData.watchFolder}
                    onChange={e => setFormData({ ...formData, watchFolder: e.target.value })}
                    placeholder="/app/watch" />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Percorso nel container: /app/watch/&lt;sottocartelle&gt;. Puoi incollare anche il percorso
                    Windows (es. D:/Watch/…) se è dentro la cartella montata con WATCH_FOLDER_20.
                  </span>
                </div>
              )}

              {/* Struttura cartella — locale */}
              {formData.sourceType === 'local' && (
                <div>
                  <label className="form-label">Struttura della cartella</label>
                  <select className="form-select" value={formData.structure}
                    onChange={e => {
                      const s = e.target.value;
                      // In modalità fascicoli i tipi possono essere misti → forza il riconoscimento AUTO
                      setFormData(prev => ({ ...prev, structure: s, ...(s === 'fascicoli' ? { extractionStrategy: 'AUTO', forcedTemplateId: '' } : {}) }));
                    }}>
                    <option value="flat">Cartella di documenti (tutti i file insieme)</option>
                    <option value="fascicoli">Cartella di fascicoli (una sottocartella = un fascicolo)</option>
                  </select>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    {formData.structure === 'fascicoli'
                      ? 'Ogni sottocartella diventa un fascicolo del progetto selezionato; i file dentro vengono assegnati a quel fascicolo. Richiede un progetto.'
                      : 'Tutti i file della cartella vengono elaborati e assegnati al Dipartimento/Progetto qui sotto.'}
                  </span>
                </div>
              )}

              {/* Blob: mostra info prefisso fisso */}
              {formData.sourceType === 'blob' && (
                <div style={{ padding: 'var(--space-md)', background: 'rgba(0,102,204,0.06)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(0,102,204,0.2)', fontSize: 'var(--font-size-sm)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, marginBottom: 8, color: 'var(--accent-cyan)' }}>
                    <Cloud size={14} /> Struttura Azure Blob
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px', fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Polling da:</span>
                    <code style={{ color: 'var(--accent-cyan)' }}>input/</code>
                    <span style={{ color: 'var(--text-tertiary)' }}>Output OK:</span>
                    <code style={{ color: 'var(--accent-green)' }}>output/export_OK/</code>
                    <span style={{ color: 'var(--text-tertiary)' }}>Output KO:</span>
                    <code style={{ color: 'var(--accent-red)' }}>output/export_KO/</code>
                    <span style={{ color: 'var(--text-tertiary)' }}>Frequenza:</span>
                    <span>polling ogni 10s · file eliminati da input dopo download</span>
                  </div>
                </div>
              )}

              {/* Cartella output — solo per locale */}
              {formData.sourceType === 'local' && (
                <div>
                  <label className="form-label">Cartella Output JSON (opzionale)</label>
                  <input className="form-input" value={formData.outputFolder}
                    onChange={e => setFormData({ ...formData, outputFolder: e.target.value })}
                    placeholder="es. /app/output o /mnt/share/export" />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Dove salvare i file <code>OCR.json</code> e <code>Output.json</code> al termine di ogni elaborazione
                  </span>
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
                <div>
                  <label className="form-label">Provider LLM</label>
                  <select className="form-select" value={formData.provider} onChange={e => setFormData({ ...formData, provider: e.target.value })}>
                    <option value="ollama">Ollama (Locale / Gratis)</option>
                    <option value="claude">Claude (Azure AI Foundry)</option>
                    <option value="openai">OpenAI (Azure OpenAI)</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Engine OCR</label>
                  <select className="form-select" value={formData.engine} onChange={e => setFormData({ ...formData, engine: e.target.value })}>
                    <option value="">Automatico (raccomandato)</option>
                    <option value="tesseract">Tesseract (Locale / Gratis)</option>
                    <option value="azure_di">Azure Document Intelligence</option>
                  </select>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Usato solo per documenti non-digitali</span>
                </div>
              </div>
              
              <div>
                <label className="form-label">Template da utilizzare</label>
                <select className="form-select"
                  disabled={formData.structure === 'fascicoli'}
                  style={formData.structure === 'fascicoli' ? { opacity: 0.6, cursor: 'not-allowed' } : {}}
                  value={formData.structure === 'fascicoli' ? 'AUTO' : (formData.extractionStrategy === 'AUTO' ? 'AUTO' : formData.forcedTemplateId)}
                  onChange={e => {
                    const val = e.target.value;
                    if (val === 'AUTO') {
                      setFormData({ ...formData, extractionStrategy: 'AUTO', forcedTemplateId: '' });
                    } else {
                      setFormData({ ...formData, extractionStrategy: 'FORCED', forcedTemplateId: val });
                    }
                  }}
                >
                  <option value="AUTO">Automatico (Riconoscimento tramite LLM)</option>
                  <optgroup label="Forza Template Specifico">
                    {activeTemplates.map(t => (
                      <option key={t.id} value={t.id}>{t.name} ({t.category})</option>
                    ))}
                  </optgroup>
                </select>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                  {formData.structure === 'fascicoli'
                    ? 'In modalità "cartella di fascicoli" il riconoscimento è sempre Automatico: un fascicolo può contenere tipologie diverse, quindi ogni documento viene classificato singolarmente.'
                    : 'Scegli se far riconoscere automaticamente il tipo all\'AI, oppure forza un template specifico (utile solo per cartelle mono-tipologia, es. soli certificati APE).'}
                </span>
              </div>

              <div style={{ padding: 'var(--space-md)', background: 'rgba(0,102,204, 0.04)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(0,102,204, 0.1)' }}>
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginBottom: 'var(--space-sm)' }}>
                  {tipologiaMode
                    ? <><Tag size={14} style={{ color: 'var(--accent-purple)' }} /> Tipologia documento</>
                    : <><Building2 size={14} style={{ color: 'var(--accent-purple)' }} /> Catalogazione automatica</>}
                </label>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)' }}>
                  {tipologiaMode
                    ? 'I documenti elaborati verranno classificati con questa tipologia (la classificazione automatica viene saltata).'
                    : (formData.structure === 'fascicoli'
                      ? 'In modalità "cartella di fascicoli" il Progetto è obbligatorio: ogni sottocartella diventa un suo fascicolo.'
                      : 'I documenti elaborati verranno assegnati automaticamente a questo Dipartimento/Progetto')}
                </p>
                {hasAmbito && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--accent-purple)', marginBottom: 'var(--space-sm)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    {tipologiaMode ? <Tag size={12} /> : <Building2 size={12} />} Pre-compilato dall'ambito di lavoro attivo (puoi modificarlo)
                  </div>
                )}
                {tipologiaMode ? (
                  <select className="form-select" value={formData.forcedCategory}
                    onChange={e => setFormData({ ...formData, forcedCategory: e.target.value })}>
                    <option value="">— Seleziona una tipologia —</option>
                    {[...new Set([formData.forcedCategory, ...documentCategories].filter(Boolean))].map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                ) : (
                  <CatalogSelector
                    dipartimentoId={formData.dipartimentoId}
                    progettoId={formData.progettoId}
                    showFascicolo={false}
                    onChange={(catalog) => setFormData({ ...formData, ...catalog })}
                  />
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end', marginTop: 'var(--space-lg)' }}>
              <button className="btn btn-secondary" onClick={() => setShowCreate(false)}>Annulla</button>
              <button className="btn btn-primary"
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending || (formData.sourceType === 'local' && !formData.watchFolder) || (formData.structure === 'fascicoli' && !formData.progettoId) || (tipologiaMode && !formData.forcedCategory)}>
                {createMutation.isPending
                  ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                  : <><Plus size={14} /> Crea e Avvia</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editJob && (
        <EditBatchModal
          job={editJob}
          activeTemplates={activeTemplates}
          onClose={() => setEditJob(null)}
          onSaved={() => setEditJob(null)}
        />
      )}
    </div>
  );
}
