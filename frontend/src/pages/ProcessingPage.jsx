import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useUIStore } from '../stores/uiStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { useState, useEffect, useRef, memo } from 'react';
import { Play, CheckCircle, XCircle, AlertTriangle, Zap, FileText, Shield, ShieldCheck, ShieldAlert, Cpu, RotateCcw, ChevronDown, Building2, Save, Tag, Plus, RefreshCw, Send, MessageSquare, Info, ThumbsUp, ExternalLink, Fingerprint, FileCheck, PenTool, Download, CircleStop, Trash2 } from 'lucide-react';
import PipelineStepper, { PIPELINE_STEPS } from '../components/PipelineStepper.jsx';
import ForensicPanel, { ForensicStatusBadge, isForensicBlocked } from '../components/ForensicPanel.jsx';
import CatalogSelector from '../components/CatalogSelector.jsx';
import RerunPipelineDialog from '../components/processing/RerunPipelineDialog.jsx';
import CreateTemplateDialog from '../components/processing/CreateTemplateDialog.jsx';
import { socket } from '../api/socket.js';

/**
 * Inline PDF / image viewer — fetches the file with auth headers and renders it.
 */
function DocViewer({ docId, mimeType, fileName }) {
  const [objectUrl, setObjectUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);

  useEffect(() => {
    let url;
    api.getDocumentFileBlob(docId)
      .then(blob => {
        url = URL.createObjectURL(blob);
        setObjectUrl(url);
      })
      .catch(e => setErr(e.message))
      .finally(() => setLoading(false));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [docId]);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 500 }}>
        <div className="spinner lg" />
      </div>
    );
  }
  if (err || !objectUrl) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 300, gap: 8, color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
        <FileText size={36} style={{ opacity: 0.3 }} />
        <span>Anteprima non disponibile</span>
      </div>
    );
  }
  if (mimeType?.startsWith('image/')) {
    return (
      <div style={{ overflow: 'auto', maxHeight: '75vh', display: 'flex', justifyContent: 'center', background: 'var(--bg-secondary)', padding: 16 }}>
        <img src={objectUrl} alt="documento" style={{ maxWidth: '100%', height: 'auto', display: 'block', borderRadius: 4 }} />
      </div>
    );
  }
  // Solo il PDF si visualizza inline. Per altri formati (Excel, Word, …) l'iframe
  // forzerebbe il DOWNLOAD del file all'apertura dell'Inspector → mostriamo invece un
  // placeholder con download esplicito (il testo è comunque nella scheda "Documento").
  if (mimeType === 'application/pdf') {
    return (
      <iframe
        src={objectUrl}
        style={{ width: '100%', height: '65vh', border: 'none', display: 'block' }}
        title="documento originale"
      />
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 300, gap: 12, color: 'var(--text-tertiary)', fontSize: '0.85rem', background: 'var(--bg-secondary)', padding: 24, borderRadius: 4 }}>
      <FileText size={40} style={{ opacity: 0.35 }} />
      <span>Anteprima non disponibile per questo formato.</span>
      <a href={objectUrl} download={fileName || 'documento'} className="btn btn-secondary btn-sm"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}>
        <Download size={14} /> Scarica il file originale
      </a>
    </div>
  );
}

/**
 * Renders a single field value (scalar, object, or array) recursively.
 * Arrays of objects are flattened into individual labeled field cards.
 * Memoized: only re-renders when value or fieldName change (shallow compare).
 */
const FieldValue = memo(function FieldValue({ value, fieldName }) {
  if (value === null || value === undefined) return <span style={{ color: 'var(--text-tertiary)' }}>{'\u2014'}</span>;
  if (typeof value === 'boolean') return <span className={`badge ${value ? 'badge-green' : 'badge-red'}`}>{value ? 'S\u00ec' : 'No'}</span>;
  if (typeof value !== 'object') return <span style={{ fontWeight: 500, wordBreak: 'break-word' }}>{String(value)}</span>;

  if (Array.isArray(value)) {
    if (value.length === 0) return <span style={{ color: 'var(--text-tertiary)' }}>{'\u2014'}</span>;
    if (typeof value[0] !== 'object') return <span style={{ fontWeight: 500 }}>{value.join(', ')}</span>;

    // Flatten array of objects: each item becomes a row of individual field cards
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)', marginTop: 'var(--space-xs)' }}>
        {value.map((row, i) => (
          <div key={i} style={{ padding: 'var(--space-sm) var(--space-md)', background: 'rgba(0,102,204, 0.04)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--accent-purple)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 'var(--space-xs)' }}>
              {fieldName ? fieldName.replace(/_/g, ' ') : 'Elemento'} #{i + 1}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 'var(--space-xs) var(--space-md)' }}>
              {Object.entries(row).map(([k, v]) => (
                <div key={k} style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{k.replace(/_/g, ' ')}</span>
                  <span style={{ fontWeight: 500, fontSize: 'var(--font-size-sm)', wordBreak: 'break-word' }}>{v != null ? String(v) : '\u2014'}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Plain object: grid of sub-fields
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '4px 12px', marginTop: 'var(--space-xs)' }}>
      {Object.entries(value).map(([k, v]) => (
        <div key={k} style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{k.replace(/_/g, ' ')}</span>
          <FieldValue value={v} fieldName={k} />
        </div>
      ))}
    </div>
  );
});

const FieldsRenderer = memo(function FieldsRenderer({ fields }) {
  if (!fields || typeof fields !== 'object') return null;
  const scalarFields = [];
  const objectFields = [];
  for (const [key, value] of Object.entries(fields)) {
    if (value !== null && typeof value === 'object') {
      objectFields.push([key, value]);
    } else {
      scalarFields.push([key, value]);
    }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
      {scalarFields.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 'var(--space-sm)' }}>
          {scalarFields.map(([key, value]) => (
            <div key={key} style={{ padding: 'var(--space-sm) var(--space-md)', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', borderLeft: '3px solid var(--accent-purple)' }}>
              <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 2 }}>{key.replace(/_/g, ' ')}</span>
              <div><FieldValue value={value} fieldName={key} /></div>
            </div>
          ))}
        </div>
      )}
      {objectFields.map(([key, value]) => (
        <details key={key} open style={{ background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', padding: 'var(--space-md)', borderLeft: '3px solid var(--accent-cyan)' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 'var(--font-size-sm)', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--accent-purple)', userSelect: 'none', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            {key.replace(/_/g, ' ')}
            {Array.isArray(value) && <span className="badge badge-blue" style={{ fontSize: '0.72rem' }}>{value.length} {value.length === 1 ? 'elemento' : 'elementi'}</span>}
          </summary>
          <div style={{ marginTop: 'var(--space-sm)' }}><FieldValue value={value} fieldName={key} /></div>
        </details>
      ))}
    </div>
  );
});

/**
 * Build stepper state from existing processing logs
 */
function buildStepperFromLogs(logs) {
  if (!logs?.length) return null;

  const stepMap = {};
  const STEP_MAPPING = {
    'quality_analysis': 'quality_analysis', 'analyze': 'quality_analysis', 'analyzing': 'quality_analysis',
    'text_extraction': 'text_extraction', 'ocr': 'text_extraction', 'processing': 'text_extraction',
    'route': 'text_extraction', 'routing': 'text_extraction', 'ocr_processing': 'text_extraction',
    'llm_processing': 'text_extraction',
    'classification': 'classification', 'classify': 'classification', 'classifying': 'classification',
    'template': 'template', 'template_generation': 'template',
    'extraction': 'extraction', 'extract': 'extraction', 'extracting': 'extraction',
    'validation': 'validation', 'validate': 'validation', 'validating': 'validation',
    'embedding': 'embedding', 'embed': 'embedding', 'chunking': 'embedding',
  };

  for (const log of logs) {
    const mappedKey = STEP_MAPPING[log.step] || log.step;
    if (PIPELINE_STEPS.find(s => s.key === mappedKey)) {
      // Keep latest status for each step
      stepMap[mappedKey] = {
        key: mappedKey,
        status: log.status === 'completed' ? 'completed' : log.status === 'failed' ? 'failed' : log.status,
        duration: log.duration,
        error: log.details?.error,
      };
    }
  }

  return PIPELINE_STEPS.map(def => stepMap[def.key] || { key: def.key, status: 'pending' });
}

export default function ProcessingPage({ embedded = false, docId = null, onClose = null }) {
  const { id: routeId, tenantSlug } = useParams();
  const navigate = useNavigate();
  const id = docId || routeId;
  const queryClient = useQueryClient();
  const showToast = useUIStore((s) => s.showToast);
  const user = useAuthStore((s) => s.user);
  const userRole = user?.role || 'USER';
  const canEdit = userRole === 'ADMIN' || userRole === 'REVIEWER';
  const [analysis, setAnalysis] = useState(null);
  const [tab, setTab] = useState('documento'); // Inspector a 5 schede
  const catalogRef = useRef(null); // per lo scroll dal pulsante "Assegna"
  const [showReviewDialog, setShowReviewDialog] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [pipelineRunning, setPipelineRunning] = useState(false);
  const [pipelineComplete, setPipelineComplete] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [selectedProvider, setSelectedProvider] = useState('claude');
  const [extractionStrategy, setExtractionStrategy] = useState('AUTO');
  const [stepStatuses, setStepStatuses] = useState(null);
  const [showRerunDialog, setShowRerunDialog] = useState(false);
  const [rerunFromStep, setRerunFromStep] = useState('quality_analysis');
  const [selectedEngine, setSelectedEngine] = useState('');
  const [showApprovedConfirm, setShowApprovedConfirm] = useState(false);
  const [editAlertKey, setEditAlertKey] = useState(null);
  const [editAlertValue, setEditAlertValue] = useState('');
  const [rerunTemplateId, setRerunTemplateId] = useState('');
  const [showCreateTemplate, setShowCreateTemplate] = useState(false);
  const [newTemplate, setNewTemplate] = useState({ name: '', category: '', description: '', promptTemplate: '' });
  const [newTemplateFields, setNewTemplateFields] = useState([]);
  const [localTemplateId, setLocalTemplateId] = useState('');
  const pipelineStartRef = useRef(null);

  const { data: doc, isLoading } = useQuery({
    queryKey: ['document', id],
    queryFn: () => api.getDocument(id),
    enabled: !!id,
    // Poll every 3s while pipeline is running (fallback if socket join is rejected)
    refetchInterval: pipelineRunning ? 3000 : false,
  });

  const { data: templates = [] } = useQuery({
    queryKey: ['templates'],
    queryFn: () => api.getTemplates(),
  });

  // Detect pipeline completion from document status (polled every 3s).
  // State machine: we must see at least one processing status before we
  // accept a terminal status as "pipeline done". This prevents false
  // completion when doc.status is still the OLD terminal value.
  const PROCESSING_STATUSES = ['PROCESSING', 'QUALITY_ANALYSIS', 'EXTRACTING_TEXT', 'TEXT_EXTRACTION',
    'CLASSIFYING', 'CLASSIFICATION', 'TEMPLATE_GENERATION', 'EXTRACTING', 'EXTRACTION',
    'VALIDATING', 'VALIDATION', 'EMBEDDING', 'REVIEWING'];
  useEffect(() => {
    if (!pipelineRunning || !doc?.status) return;
    const isProcessing = PROCESSING_STATUSES.includes(doc.status);
    if (isProcessing) {
      // Backend has started processing — mark that we've seen it
      pipelineStartRef.current = 'seen';
    } else if (pipelineStartRef.current === 'seen') {
      // We previously saw a processing status, and now it's terminal → done!
      setPipelineRunning(false);
      setPipelineComplete(true);
      pipelineStartRef.current = null;
      queryClient.invalidateQueries({ queryKey: ['document', id] });
    }
    // If pipelineStartRef.current !== 'seen' and status is not processing,
    // it means the backend hasn't started yet — we just wait.
  }, [doc?.status, pipelineRunning, queryClient, id]);

  // Build stepper from processing logs (only when pipeline is NOT running,
  // otherwise old logs would overwrite the real-time step updates)
  useEffect(() => {
    if (doc?.processingLogs?.length > 0 && !pipelineRunning) {
      const built = buildStepperFromLogs(doc.processingLogs);
      if (built) setStepStatuses(built);
    }
  }, [doc?.processingLogs, pipelineRunning]);

  // Sync localTemplateId whenever doc changes (initial load or after pipeline)
  useEffect(() => {
    if (doc?.templateId) {
      setLocalTemplateId(doc.templateId);
    }
  }, [doc?.templateId]);

  // Use the global socket for real-time updates
  useEffect(() => {
    if (!id) return;

    const handlePipelineStep = (data) => {
      setStepStatuses(prev => {
        const base = prev || PIPELINE_STEPS.map(s => ({ key: s.key, status: 'pending' }));
        return base.map(s => s.key === data.step ? { ...s, status: data.status, duration: data.duration, error: data.error, progress: data.progress } : s);
      });
    };

    const handleGlobalUpdate = (data) => {
      if (data.docId === id && (data.status === 'COMPLETED' || data.status === 'FAILED')) {
        setPipelineRunning(false);
        setPipelineComplete(true);
        queryClient.invalidateQueries({ queryKey: ['document', id] });
      }
    };

    const handlePipelinePaused = (data) => {
      setPipelineRunning(false);
      showToast('Pipeline in pausa: revisione necessaria', 'warning');
      queryClient.invalidateQueries({ queryKey: ['document', id] });
    };

    const handlePipelineError = (data) => {
      setPipelineRunning(false);
      showToast(data.error || 'Errore pipeline', 'error');
      queryClient.invalidateQueries({ queryKey: ['document', id] });
    };

    // If already connected, join the document room
    if (socket.connected) {
      socket.emit('join-document', { documentId: id, tenantSlug });
    }
    
    // Re-join on reconnection
    const handleConnect = () => {
      socket.emit('join-document', { documentId: id, tenantSlug });
    };

    socket.on('connect', handleConnect);
    socket.on('pipeline-step-update', handlePipelineStep);
    socket.on('global-document-update', handleGlobalUpdate);
    socket.on('pipeline-paused', handlePipelinePaused);
    socket.on('pipeline-error', handlePipelineError);

    return () => {
      socket.emit('leave-document', id);
      socket.off('connect', handleConnect);
      socket.off('pipeline-step-update', handlePipelineStep);
      socket.off('global-document-update', handleGlobalUpdate);
      socket.off('pipeline-paused', handlePipelinePaused);
      socket.off('pipeline-error', handlePipelineError);
    };
  }, [id, tenantSlug, queryClient, showToast]);

  const analyzeMutation = useMutation({
    mutationFn: () => api.analyzeDocument(id),
    onSuccess: (data) => {
      setAnalysis(data);
      showToast('Analisi qualit\u00e0 completata', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const pipelineMutation = useMutation({
    mutationFn: (opts) => api.runFullPipeline(id, opts),
    onMutate: () => {
      pipelineStartRef.current = 'waiting';
      setPipelineRunning(true);
      setPipelineComplete(false);
      setStepStatuses(PIPELINE_STEPS.map(s => ({ key: s.key, status: 'pending' })));
    },
    onSuccess: (data) => {
      if (data.startedAsync) {
        showToast('Pipeline avviata in background...', 'info');
      } else {
        // Fallback backward compatibility se la risposta è sincrona
        queryClient.invalidateQueries({ queryKey: ['document', id] });
        if (data.needsReview) {
          showToast('Pipeline in pausa: revisione necessaria', 'warning');
        } else {
          showToast('Pipeline completata!', 'success');
        }
        setPipelineRunning(false);
        setPipelineComplete(true);
      }
    },
    onError: (err) => {
      showToast(err.message, 'error');
      setPipelineRunning(false);
    },
  });

  const rerunMutation = useMutation({
    mutationFn: (opts) => api.rerunPipeline(id, opts),
    onMutate: () => {
      pipelineStartRef.current = 'waiting';
      setPipelineRunning(true);
      setPipelineComplete(false);
      // Only reset steps from rerunFromStep onward; keep earlier steps as completed
      const fromIndex = PIPELINE_STEPS.findIndex(s => s.key === rerunFromStep);
      setStepStatuses(prev => {
        const base = prev || PIPELINE_STEPS.map(s => ({ key: s.key, status: 'pending' }));
        return base.map((s, i) => i >= fromIndex ? { ...s, status: 'pending', duration: undefined, error: undefined } : s);
      });
      setShowRerunDialog(false);
    },
    onSuccess: (data) => {
      if (data.startedAsync) {
        showToast('Rerun avviato in background...', 'info');
      } else {
        queryClient.invalidateQueries({ queryKey: ['document', id] });
        showToast('Pipeline rieseguita con successo!', 'success');
        setPipelineRunning(false);
        setPipelineComplete(true);
      }
    },
    onError: (err) => {
      showToast(err.message, 'error');
      setPipelineRunning(false);
    },
  });

  const [catalogData, setCatalogData] = useState({
    dipartimentoId: null,
    progettoId: null,
    areaId: null,
  });
  const [catalogDirty, setCatalogDirty] = useState(false);
  const { data: areasData } = useQuery({ queryKey: ['areas'], queryFn: () => api.getAreas(), staleTime: 60000 });
  const flatAreas = (() => {
    const out = [];
    const walk = (nodes, depth) => { for (const n of nodes || []) { out.push({ id: n.id, label: `${'  '.repeat(depth)}${n.nome}` }); walk(n.children, depth + 1); } };
    walk(areasData?.areas || [], 0);
    return out;
  })();

  // Sync catalog state when doc loads
  useEffect(() => {
    if (doc) {
      setCatalogData({
        dipartimentoId: doc.dipartimentoId || null,
        progettoId: doc.progettoId || null,
        areaId: doc.areaId || null,
      });
      setCatalogDirty(false);
    }
  }, [doc?.id, doc?.dipartimentoId, doc?.progettoId, doc?.areaId]);

  // Sync localTemplateId whenever doc changes (initial load or after pipeline)
  useEffect(() => {
    if (doc?.templateId) {
      setLocalTemplateId(doc.templateId);
    }
  }, [doc?.templateId]);

  const assignMutation = useMutation({
    mutationFn: () => api.assignDocument(id, catalogData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['document', id] });
      queryClient.invalidateQueries({ queryKey: ['areas'] });
      queryClient.invalidateQueries({ queryKey: ['catalog-tree'] });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-by-ambito'] });
      showToast('Catalogazione aggiornata', 'success');
      setCatalogDirty(false);
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const handleCatalogChange = (newCatalog) => {
    // Catalogo formale e Area sono alternativi: scegliere dip/prog azzera l'area.
    setCatalogData(prev => ({ ...prev, ...newCatalog, areaId: (newCatalog.dipartimentoId || newCatalog.progettoId) ? null : prev.areaId }));
    setCatalogDirty(true);
  };

  const handleRerunStep = (stepKey) => {
    setRerunFromStep(stepKey);
    if (doc?.reviewStatus === 'APPROVED') {
      setShowApprovedConfirm(true);
    } else {
      setShowRerunDialog(true);
    }
  };

  const approveMutation = useMutation({
    mutationFn: (note) => api.approveDocument(id, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['document', id] });
      showToast('Documento approvato!', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const dispositionMutation = useMutation({
    mutationFn: (data) => api.alertDisposition(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['document', id] });
      showToast('Azione registrata', 'success');
      setEditAlertKey(null);
    },
    onError: (err) => showToast(err.message, 'error')
  });

  const createTemplateMutation = useMutation({
    mutationFn: (data) => api.createTemplate(data),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['templates'] });
      showToast(`Template "${created.name}" creato!`, 'success');
      setShowCreateTemplate(false);
      setNewTemplate({ name: '', category: '', description: '', promptTemplate: '' });
      setNewTemplateFields([]);
      // Auto-assign new template to document
      api.assignDocumentTemplate(id, created.id).then(() => {
        queryClient.invalidateQueries({ queryKey: ['document', id] });
        showToast('Template assegnato al documento', 'success');
      }).catch(err => showToast('Template creato ma assegnazione fallita: ' + err.message, 'warning'));
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const quickAssignMutation = useMutation({
    mutationFn: (templateId) => api.assignDocumentTemplate(id, templateId),
    onSuccess: (_data, templateId) => {
      setLocalTemplateId(templateId);
      queryClient.invalidateQueries({ queryKey: ['document', id] });
      showToast('Template assegnato', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const sendToReviewMutation = useMutation({
    mutationFn: (note) => api.sendToReview(id, note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['document', id] });
      showToast('Documento inviato in revisione', 'success');
      setShowReviewDialog(false);
      setReviewNote('');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  // Firma: mostra il pulsante solo se il microservizio ha un certificato
  const { data: signCfg } = useQuery({ queryKey: ['signature-config'], queryFn: () => api.getSignatureConfig(), staleTime: 300000 });
  const signingEnabled = !!signCfg?.configured;

  const dispMut = useMutation({
    mutationFn: ({ action, note }) => api.setDisposition(id, action, note),
    onSuccess: (_, { action }) => {
      queryClient.invalidateQueries({ queryKey: ['document', id] });
      queryClient.invalidateQueries({ queryKey: ['queue-counts'] });
      const labels = { approve: 'Approvato', reject: 'Rifiutato', send_review: 'Inviato in revisione', reopen: 'Riaperto' };
      showToast(labels[action] || 'Aggiornato', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });
  const signMut = useMutation({
    mutationFn: () => api.signDocument(id, {}),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['document', id] }); showToast('Documento firmato (PAdES)', 'success'); },
    onError: (err) => showToast(err.message, 'error'),
  });
  const cancelMut = useMutation({
    mutationFn: () => api.cancelDocument(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['document', id] }); showToast('Stop richiesto: la pipeline si fermerà al prossimo step', 'info'); },
    onError: (err) => showToast(err.message, 'error'),
  });
  const deleteMut = useMutation({
    mutationFn: () => api.deleteDocument(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      showToast('Documento eliminato', 'info');
      if (embedded && onClose) onClose(); else navigate(`/${tenantSlug}/workspace`);
    },
    onError: (err) => showToast(err.message, 'error'),
  });
  const downloadSignedPdf = async () => {
    try {
      const blob = await api.getSignedBlob(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${(doc?.originalName || 'documento').replace(/\.pdf$/i, '')}.signed.pdf`;
      document.body.appendChild(a); a.click(); URL.revokeObjectURL(url); a.remove();
    } catch (err) { showToast(err.message, 'error'); }
  };
  const exportJson = async () => {
    try {
      const data = await api.exportDocumentJSON(id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `export_${(doc?.originalName || id).replace(/[^a-z0-9]/gi, '_').toLowerCase()}.json`;
      document.body.appendChild(a); a.click(); URL.revokeObjectURL(url); a.remove();
    } catch (err) { showToast(err.message, 'error'); }
  };

  // Conditional returns AFTER all hooks
  if (isLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-3xl)' }}><div className="spinner lg" /></div>;
  }

  if (!doc) {
    return <div className="empty-state"><h3>Documento non trovato</h3></div>;
  }

  const recommendation = analysis?.recommendation;
  const canRerun = (doc.status === 'COMPLETED' || doc.status === 'FAILED') && !pipelineRunning;
  const canStartPipeline = (doc.status === 'UPLOADED' || doc.status === 'ROUTING' || doc.status === 'ANALYZING_QUALITY') && !pipelineRunning && !pipelineComplete;
  // Fase 5: l'USER può gestire i PROPRI upload (disposition/interrompi/elimina-soft/assegna); la Firma resta ADMIN/REVIEWER
  const isOwner = !!(user && doc.uploadedById && doc.uploadedById === (user.userId || user.id));
  const canManage = canEdit || isOwner;

  return (
    <div>
      {!embedded && (
        <div className="page-header">
          <h1>Elaborazione Documento</h1>
          <p>{doc.originalName}</p>
        </div>
      )}

      {/* ── Schede Inspector ── */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border-primary)', marginBottom: 'var(--space-lg)', flexWrap: 'wrap' }}>
        {[
          { k: 'documento', label: 'Documento' },
          { k: 'estrazione', label: 'Estrazione' },
          { k: 'validazione', label: 'Validazione' },
          { k: 'pipeline', label: 'Pipeline' },
          { k: 'revisione', label: 'Revisione' },
        ].map(t => (
          <button key={t.k} onClick={() => setTab(t.k)}
            style={{ background: 'none', border: 'none', padding: '8px 12px', fontSize: '0.85rem', cursor: 'pointer',
              color: tab === t.k ? 'var(--accent-purple)' : 'var(--text-secondary)',
              borderBottom: tab === t.k ? '2px solid var(--accent-purple)' : '2px solid transparent',
              fontWeight: tab === t.k ? 600 : 400 }}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Documento: viewer + info + azioni ── */}
      {tab === 'documento' && (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: 'auto auto', gap: 'var(--space-lg)', alignItems: 'start' }}>

        {/* ── PDF Viewer — col 1, riga 1 ── */}
        <div className="glass-card" style={{ padding: 0, overflow: 'hidden', gridColumn: '1', gridRow: '1' }}>
          <div style={{ padding: '0.75rem 1.25rem', borderBottom: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileText size={16} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
            <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>Documento Originale</span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{doc.originalName}</span>
            <a href={`/api/documents/${doc.id}/file`} target="_blank" rel="noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', color: 'var(--text-tertiary)', textDecoration: 'none', flexShrink: 0 }}
              title="Apri in nuova scheda">
              <ExternalLink size={13} />
            </a>
          </div>
          <DocViewer docId={doc.id} mimeType={doc.mimeType} fileName={doc.originalName} />
        </div>

        {/* ── Doc Info — col 2, righe 1-2 (occupa tutta l'altezza) ── */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)', gridColumn: '2', gridRow: '1 / 3' }}>
          <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <FileText size={20} style={{ color: 'var(--accent-purple)' }} /> Informazioni Documento
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
            <div><span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>Nome</span>
              <p style={{ fontWeight: 500 }}>{doc.originalName}</p></div>
            <div><span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>Tipo</span>
              <p><span className={`badge ${doc.isDigital ? 'badge-blue' : 'badge-yellow'}`}>
                {doc.isDigital ? 'Digitale' : 'Immagine/Scansione'}</span></p></div>
            <div><span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>Dimensione</span>
              <p>{(doc.fileSize / 1024).toFixed(0)} KB</p></div>
            <div><span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>Pagine</span>
              <p>{doc.pageCount || 1}</p></div>
            <div><span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>Stato</span>
              <p><span className={`badge ${doc.status === 'COMPLETED' ? 'badge-green' : doc.status === 'FAILED' ? 'badge-red' : 'badge-yellow'}`}>{doc.status}</span></p></div>
            <div><span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>Categoria</span>
              <p><span className="badge badge-purple">{doc.finalCategory || 'Non classificato'}</span></p></div>
            {doc.retryCount > 0 && (
              <div><span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>Tentativi</span>
                <p><span className="badge badge-yellow">{doc.retryCount}</span></p></div>
            )}
          </div>

          {/* Analisi Forense — sempre visibile quando il documento ha un esito forense */}
          {doc.forensicStatus && (
            <div style={{ marginTop: 'var(--space-lg)', padding: 'var(--space-md)', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginBottom: 'var(--space-sm)' }}>
                <Fingerprint size={16} style={{ color: 'var(--accent-purple)' }} />
                <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>Analisi Forense</span>
              </div>
              <ForensicPanel forensicStatus={doc.forensicStatus} forensicReport={doc.forensicReport} source={doc.source} docId={doc.id} />
            </div>
          )}

          {/* Catalog assignment */}
          <div ref={catalogRef} style={{ marginTop: 'var(--space-lg)', padding: 'var(--space-md)', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-sm)' }}>
              <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                <Building2 size={16} style={{ color: 'var(--accent-purple)' }} /> Catalogazione
              </span>
              {catalogDirty && (
                <button className="btn btn-sm btn-primary" onClick={() => assignMutation.mutate()}
                  disabled={assignMutation.isPending} style={{ padding: '4px 12px', fontSize: 'var(--font-size-xs)' }}>
                  {assignMutation.isPending
                    ? <div className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />
                    : <><Save size={12} /> Salva</>}
                </button>
              )}
            </div>
            <CatalogSelector
              dipartimentoId={catalogData.dipartimentoId}
              progettoId={catalogData.progettoId}
              onChange={handleCatalogChange}
            />
            <div style={{ marginTop: 'var(--space-sm)' }}>
              <label style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', display: 'block', marginBottom: 4 }}>Oppure Area (Open Space)</label>
              <select className="form-select" value={catalogData.areaId || ''}
                onChange={e => { const v = e.target.value || null; setCatalogData(prev => ({ ...prev, areaId: v, ...(v ? { dipartimentoId: null, progettoId: null } : {}) })); setCatalogDirty(true); }}>
                <option value="">— Nessuna area —</option>
                {flatAreas.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            </div>
          </div>

          {/* Template Assignment */}
          <div style={{ marginTop: 'var(--space-lg)', padding: 'var(--space-md)', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-sm)' }}>
              <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                <Tag size={16} style={{ color: 'var(--accent-cyan)' }} /> Template
              </span>
              {canEdit && (
                <button className="btn btn-sm" onClick={() => setShowCreateTemplate(true)}
                  style={{ padding: '4px 10px', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 4, background: 'rgba(0,102,204, 0.1)', border: '1px solid rgba(0,102,204, 0.3)', color: 'var(--accent-purple)', borderRadius: 4, cursor: 'pointer' }}>
                  <Plus size={12} /> Nuovo
                </button>
              )}
            </div>
            {(() => {
              const displayTemplate = templates.find(t => t.id === localTemplateId) || doc.template;
              return displayTemplate ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 8 }}>
                  Attuale: <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{displayTemplate.name}</span>
                  <span className="badge badge-purple" style={{ fontSize: '9px', marginLeft: 6 }}>{displayTemplate.category}</span>
                  {displayTemplate.version && <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginLeft: 6 }}>v{displayTemplate.version}</span>}
                </div>
              ) : null;
            })()}
            <div style={{ display: 'flex', gap: 'var(--space-sm)', alignItems: 'center' }}>
              <select className="form-select" style={{ flex: 1, fontSize: '0.82rem', padding: '6px 10px' }}
                value={localTemplateId || ''}
                onChange={e => {
                  const newId = e.target.value;
                  setLocalTemplateId(newId);
                  if (newId && newId !== doc.templateId) quickAssignMutation.mutate(newId);
                }}>
                <option value="">— Nessun template —</option>
                {templates.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} [{t.category}] — {t.extractionSchema?.fields?.length || 0} campi
                  </option>
                ))}
              </select>
              {localTemplateId && (doc.status === 'COMPLETED' || doc.status === 'FAILED') && !pipelineRunning && (
                <button className="btn btn-sm btn-primary" title="Riesegui con questo template"
                  style={{ padding: '6px 10px', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}
                  onClick={() => { setRerunFromStep('extraction'); setShowRerunDialog(true); }}>
                  <RefreshCw size={12} /> Riesegui
                </button>
              )}
            </div>
          </div>

          {/* Info Pipeline widget */}
          {(doc.ocrEngine || doc.llmProvider || doc.lastExtractionStrategy) && (
            <div style={{ marginTop: 'var(--space-lg)', padding: 'var(--space-md)', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)' }}>
              <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', display: 'flex', alignItems: 'center', gap: 'var(--space-xs)', marginBottom: 'var(--space-sm)' }}>
                <Info size={15} style={{ color: 'var(--accent-cyan)' }} /> Info Pipeline
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 12px', fontSize: 'var(--font-size-xs)' }}>
                {doc.ocrEngine && (
                  <div>
                    <span style={{ color: 'var(--text-tertiary)' }}>OCR</span>
                    <div style={{ fontWeight: 600 }}>{doc.ocrEngine}</div>
                  </div>
                )}
                {doc.llmProvider && (
                  <div>
                    <span style={{ color: 'var(--text-tertiary)' }}>LLM</span>
                    <div style={{ fontWeight: 600 }}>{doc.llmProvider}{doc.llmModel ? ` / ${doc.llmModel}` : ''}</div>
                  </div>
                )}
                {doc.lastExtractionStrategy && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Strategia estrazione</span>
                    <div style={{ fontWeight: 600 }}>{doc.lastExtractionStrategy}</div>
                  </div>
                )}
              </div>
              {/* Review status badge */}
              {doc.reviewStatus && doc.reviewStatus !== 'NONE' && (
                <div style={{ marginTop: 'var(--space-sm)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>Workflow:</span>
                  <span className={`badge ${doc.reviewStatus === 'APPROVED' ? 'badge-green' : doc.reviewStatus === 'UNDER_REVIEW' ? 'badge-yellow' : 'badge-blue'}`} style={{ fontSize: '0.75rem' }}>
                    {doc.reviewStatus}
                  </span>
                  {doc.reviewStatus !== 'APPROVED' && canEdit && doc.status === 'COMPLETED' && (
                    <button className="btn btn-sm btn-primary" style={{ padding: '2px 10px', fontSize: '0.75rem' }}
                      onClick={() => approveMutation.mutate()}
                      disabled={approveMutation.isPending}>
                      <ThumbsUp size={11} /> Approva
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Quality Info */}
          {doc.qualityScore != null && (
            <div style={{ marginTop: 'var(--space-lg)', padding: 'var(--space-md)', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-sm)' }}>
                <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>Qualità Sorgente (Leggibilità)</span>
                <span className={`badge ${doc.qualityScore > 0.7 ? 'badge-green' : doc.qualityScore > 0.4 ? 'badge-yellow' : 'badge-red'}`}>
                  {(doc.qualityScore * 100).toFixed(0)}%
                </span>
              </div>
              <div style={{ height: 6, background: 'var(--border-primary)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${doc.qualityScore * 100}%`, background: doc.qualityScore > 0.7 ? 'var(--accent-green)' : 'var(--accent-yellow)', borderRadius: 'var(--radius-full)', transition: 'width 0.5s ease' }} />
              </div>
            </div>
          )}
        </div>

        {/* ── Azioni — col 1, riga 2 (sotto il viewer) ── */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)', gridColumn: '1', gridRow: '2' }}>
          <h3 style={{ marginBottom: 'var(--space-md)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <Zap size={20} style={{ color: 'var(--accent-yellow)' }} /> Azioni
          </h3>

          {/* Azioni sul documento — set completo (legenda); disabilitate quando non applicabili */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 'var(--space-lg)' }}>
            <button className="btn btn-sm" style={{ background: 'rgba(0,128,85,0.12)', border: '1px solid rgba(0,128,85,0.4)', color: 'var(--accent-green)', display: 'flex', alignItems: 'center', gap: 4 }}
              disabled={!(canManage && doc.status === 'COMPLETED' && doc.reviewStatus !== 'APPROVED') || dispMut.isPending}
              title={doc.reviewStatus === 'APPROVED' ? 'Già approvato' : (doc.status !== 'COMPLETED' ? 'Disponibile a elaborazione completata' : 'Approva il documento')}
              onClick={() => dispMut.mutate({ action: 'approve' })}>
              <ThumbsUp size={14} /> Approva
            </button>
            <button className="btn btn-sm btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: 4 }}
              disabled={!(canManage && doc.status === 'COMPLETED' && doc.reviewStatus !== 'UNDER_REVIEW' && doc.reviewStatus !== 'APPROVED')}
              title={doc.reviewStatus === 'UNDER_REVIEW' ? 'Già in revisione' : 'Invia in revisione'}
              onClick={() => setShowReviewDialog(true)}>
              <Send size={14} /> In revisione
            </button>
            <button className="btn btn-sm btn-secondary" style={{ color: 'var(--accent-red)', display: 'flex', alignItems: 'center', gap: 4 }}
              disabled={!(canManage && doc.status === 'COMPLETED' && doc.reviewStatus !== 'REJECTED') || dispMut.isPending}
              title={doc.reviewStatus === 'REJECTED' ? 'Già rifiutato' : 'Rifiuta il documento'}
              onClick={() => { const note = window.prompt('Motivo del rifiuto (opzionale):', ''); if (note !== null) dispMut.mutate({ action: 'reject', note }); }}>
              <XCircle size={14} /> Rifiuta
            </button>
            <button className="btn btn-sm btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: 4 }}
              disabled={!(canManage && (doc.reviewStatus === 'APPROVED' || doc.reviewStatus === 'REJECTED')) || dispMut.isPending}
              title="Riapri (annulla approvazione/rifiuto)"
              onClick={() => dispMut.mutate({ action: 'reopen' })}>
              <RotateCcw size={14} /> Riapri
            </button>
            <button className="btn btn-sm btn-secondary" style={{ color: 'var(--accent-purple)', display: 'flex', alignItems: 'center', gap: 4 }}
              disabled={!canManage}
              title="Assegna a dipartimento / progetto / fascicolo"
              onClick={() => { setTab('documento'); setTimeout(() => catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); }}>
              <Building2 size={14} /> Assegna
            </button>
            {doc.signedAt ? (
              <button className="btn btn-sm btn-secondary" style={{ color: 'var(--accent-green)', display: 'flex', alignItems: 'center', gap: 4 }} onClick={downloadSignedPdf}>
                <FileCheck size={14} /> Scarica firmato
              </button>
            ) : (
              <button className="btn btn-sm btn-secondary" style={{ color: 'var(--accent-blue)', display: 'flex', alignItems: 'center', gap: 4 }}
                disabled={!(canEdit && signingEnabled && doc.status === 'COMPLETED' && doc.mimeType === 'application/pdf') || signMut.isPending}
                title={!signingEnabled ? 'Certificato di firma non configurato (stato in Impostazioni → Forense)' : (doc.mimeType !== 'application/pdf' ? 'Solo PDF' : (doc.status !== 'COMPLETED' ? 'Disponibile a elaborazione completata' : 'Firma PAdES'))}
                onClick={() => { if (window.confirm('Firmare digitalmente (PAdES) questo documento?')) signMut.mutate(); }}>
                <PenTool size={14} /> Firma
              </button>
            )}
            <button className="btn btn-sm btn-secondary" style={{ color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: 4 }} onClick={exportJson}>
              <Download size={14} /> Esporta JSON
            </button>
            <button className="btn btn-sm btn-secondary" style={{ color: 'var(--accent-red)', display: 'flex', alignItems: 'center', gap: 4 }}
              disabled={!(canManage && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(doc.status)) || cancelMut.isPending}
              title={['COMPLETED', 'FAILED', 'CANCELLED'].includes(doc.status) ? 'Nessuna elaborazione in corso' : 'Interrompi la pipeline'}
              onClick={() => { if (window.confirm('Interrompere l\'analisi? La pipeline si fermerà al prossimo step.')) cancelMut.mutate(); }}>
              <CircleStop size={14} /> Interrompi
            </button>
            {canManage && (
              <button className="btn btn-sm btn-secondary" style={{ color: 'var(--accent-red)', display: 'flex', alignItems: 'center', gap: 4 }}
                disabled={deleteMut.isPending}
                title="Elimina il documento"
                onClick={() => { if (window.confirm('Eliminare questo documento? L\'azione è irreversibile.')) deleteMut.mutate(); }}>
                <Trash2 size={14} /> Elimina
              </button>
            )}
          </div>

          {/* Pipeline Launch */}
          {canStartPipeline && (
            <div>
              {recommendation && (
                <div style={{ padding: 'var(--space-md)', background: 'rgba(0,102,204, 0.08)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-lg)', border: '1px solid rgba(0,102,204, 0.2)' }}>
                  <div style={{ fontWeight: 600, marginBottom: 'var(--space-xs)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                    <Cpu size={16} /> Raccomandazione: {recommendation.primaryRoute}
                    {recommendation.engine && ` → ${recommendation.engine}`}
                  </div>
                  <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)' }}>{recommendation.reason}</p>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)', marginBottom: 'var(--space-lg)' }}>
                <div style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', marginBottom: 'var(--space-xs)' }}>
                  Metodo di elaborazione testo:
                </div>

                {doc.isDigital && (
                  <label className="glass-card" style={{ padding: 'var(--space-md)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 'var(--space-md)', border: selectedRoute === 'llm-digital' || !selectedRoute ? '2px solid var(--accent-purple)' : '1px solid var(--border-primary)' }}>
                    <input type="radio" name="route" value="llm-digital" checked={selectedRoute === 'llm-digital' || !selectedRoute} onChange={() => setSelectedRoute('llm-digital')} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                        <FileText size={16} style={{ color: 'var(--accent-purple)' }} /> Estrazione Diretta (Digitale)
                      </div>
                      <div style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' }}>Testo già estratto — nessun OCR necessario</div>
                    </div>
                    <span className="badge badge-green">Gratis</span>
                  </label>
                )}

                <label className="glass-card" style={{ padding: 'var(--space-md)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 'var(--space-md)', border: selectedRoute === 'tesseract' ? '2px solid var(--accent-green)' : '1px solid var(--border-primary)' }}>
                  <input type="radio" name="route" value="tesseract" checked={selectedRoute === 'tesseract'} onChange={() => setSelectedRoute('tesseract')} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                      <Cpu size={16} style={{ color: 'var(--accent-green)' }} /> OCR Locale (Tesseract)
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' }}>Gratuito — elaborazione locale</div>
                  </div>
                  <span className="badge badge-green">Gratis</span>
                </label>

                <label className="glass-card" style={{ padding: 'var(--space-md)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 'var(--space-md)', border: selectedRoute === 'azure_di' ? '2px solid var(--accent-cyan)' : '1px solid var(--border-primary)' }}>
                  <input type="radio" name="route" value="azure_di" checked={selectedRoute === 'azure_di'} onChange={() => setSelectedRoute('azure_di')} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                      <Zap size={16} style={{ color: 'var(--accent-cyan)' }} /> Azure Document Intelligence
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' }}>Cloud — ottimale per tabelle e layout complessi</div>
                  </div>
                  <span className="badge badge-cyan">${(recommendation?.costComparison?.azure_di?.cost || 0.015).toFixed(3)}</span>
                </label>

                <div style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', marginTop: 'var(--space-md)', marginBottom: 'var(--space-xs)' }}>
                  Provider LLM (classificazione, estrazione, validazione):
                </div>

                <label className="glass-card" style={{ padding: 'var(--space-md)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 'var(--space-md)', border: selectedProvider === 'ollama' ? '2px solid var(--accent-green)' : '1px solid var(--border-primary)' }}>
                  <input type="radio" name="provider" value="ollama" checked={selectedProvider === 'ollama'} onChange={() => setSelectedProvider('ollama')} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                      <Cpu size={16} style={{ color: 'var(--accent-green)' }} /> Ollama (LLM Locale)
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' }}>Locale e gratuito — privacy massima</div>
                  </div>
                  <span className="badge badge-green">Gratis</span>
                </label>

                <label className="glass-card" style={{ padding: 'var(--space-md)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 'var(--space-md)', border: selectedProvider === 'claude' ? '2px solid var(--accent-purple)' : '1px solid var(--border-primary)' }}>
                  <input type="radio" name="provider" value="claude" checked={selectedProvider === 'claude'} onChange={() => setSelectedProvider('claude')} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                      <Zap size={16} style={{ color: 'var(--accent-purple)' }} /> Claude (Azure AI Foundry)
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' }}>Cloud — alta qualità</div>
                  </div>
                  <span className="badge badge-purple">Cloud</span>
                </label>

                <label className="glass-card" style={{ padding: 'var(--space-md)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 'var(--space-md)', border: selectedProvider === 'openai' ? '2px solid var(--accent-cyan)' : '1px solid var(--border-primary)' }}>
                  <input type="radio" name="provider" value="openai" checked={selectedProvider === 'openai'} onChange={() => setSelectedProvider('openai')} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                      <Zap size={16} style={{ color: 'var(--accent-cyan)' }} /> OpenAI (Azure OpenAI)
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' }}>Cloud — GPT models</div>
                  </div>
                  <span className="badge badge-cyan">Cloud</span>
                </label>

                <div style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', marginTop: 'var(--space-md)', marginBottom: 'var(--space-xs)' }}>
                  Strategia Estrazione Estesa (&gt;25k char):
                </div>
                <select className="form-select" style={{ padding: '8px 12px', fontSize: 'var(--font-size-sm)', background: 'var(--bg-secondary)' }} value={extractionStrategy} onChange={e => setExtractionStrategy(e.target.value)}>
                  <option value="AUTO">Automatica (Raccomandata)</option>
                  <option value="RAG">Ottimizzata / RAG (Veloce, minor costo LLM)</option>
                  <option value="MAP_REDUCE">Integrale / Map-Reduce (Precisa per tabelle lunghe)</option>
                </select>
              </div>

              {isForensicBlocked(doc?.forensicStatus) && (
                <div className="glass-card" style={{ padding: 'var(--space-md)', marginBottom: 'var(--space-md)', borderLeft: '3px solid var(--accent-red)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 'var(--space-sm)' }}>
                    <ShieldAlert size={16} style={{ color: 'var(--accent-red)' }} />
                    <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>Analisi bloccata dal controllo forense</span>
                    <ForensicStatusBadge status={doc.forensicStatus} />
                  </div>
                  <ForensicPanel forensicStatus={doc.forensicStatus} forensicReport={doc.forensicReport} source={doc.source} docId={doc.id} />
                  <div style={{ marginTop: 'var(--space-sm)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                    Gestisci l'anomalia in <b>Analisi Forense</b> (un amministratore può sbloccarla con override).
                  </div>
                </div>
              )}

              <button className="btn btn-primary btn-lg" style={{ width: '100%' }}
                disabled={isForensicBlocked(doc?.forensicStatus)}
                onClick={() => {
                  const opts = { provider: selectedProvider, extractionStrategy };
                  if (selectedRoute === 'tesseract' || selectedRoute === 'azure_di') {
                    opts.method = 'OCR';
                    opts.engine = selectedRoute;
                  } else if (selectedRoute === 'llm-digital') {
                    opts.method = 'LLM';
                  }
                  // If no specific route is chosen, the backend runFullPipeline will
                  // generate the recommendation and use it automatically.
                  pipelineMutation.mutate(opts);
                }}>
                <Play size={18} /> Avvia Pipeline Completa
              </button>
            </div>
          )}

          {/* Pipeline Running - Show Stepper */}
          {pipelineRunning && (
            <div style={{ padding: 'var(--space-md)' }}>
              <h4 style={{ marginBottom: 'var(--space-md)', color: 'var(--accent-purple)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> Pipeline in esecuzione...
              </h4>
              <PipelineStepper stepStatuses={stepStatuses} />
            </div>
          )}

          {/* Pipeline Complete */}
          {pipelineComplete && !pipelineRunning && (
            <div style={{ textAlign: 'center', padding: 'var(--space-lg)' }}>
              <CheckCircle size={48} style={{ color: 'var(--accent-green)', marginBottom: 'var(--space-md)' }} />
              <h3>Pipeline completata!</h3>
              <p style={{ color: 'var(--text-secondary)', marginTop: 'var(--space-sm)' }}>Tutti gli step sono stati eseguiti.</p>
            </div>
          )}

          {/* Already processed / Failed - Show Re-run */}
          {canRerun && !pipelineComplete && (
            <div style={{ textAlign: 'center', padding: 'var(--space-lg)' }}>
              {doc.status === 'COMPLETED' ? (
                <CheckCircle size={48} style={{ color: 'var(--accent-green)', marginBottom: 'var(--space-md)' }} />
              ) : (
                <XCircle size={48} style={{ color: 'var(--accent-red)', marginBottom: 'var(--space-md)' }} />
              )}
              <h3>{doc.status === 'COMPLETED' ? 'Documento elaborato' : 'Elaborazione fallita'}</h3>
              <p style={{ color: 'var(--text-secondary)', marginTop: 'var(--space-sm)', marginBottom: 'var(--space-lg)' }}>
                {doc.status === 'FAILED' ? 'Puoi rieseguire la pipeline per riprovare.' : 'Puoi rieseguire la pipeline con parametri diversi.'}
              </p>
              <button className="btn btn-primary" onClick={() => setShowRerunDialog(true)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                <RotateCcw size={16} /> Riesegui Pipeline
              </button>
            </div>
          )}
        </div>
      </div>
      )}

      {/* ── Revisione: storico cicli + nuova richiesta ── */}
      {tab === 'revisione' && (doc.status === 'COMPLETED' || doc.status === 'CLASSIFIED' || doc.status === 'REVIEWING') && (
            <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
              
              <h4 style={{ marginBottom: 'var(--space-md)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                <MessageSquare size={16} /> Storico Revisioni {doc.reviewCycles > 0 && <span className="badge badge-yellow">{doc.reviewCycles}/5 cicli</span>}
              </h4>

              {doc.feedbacks && doc.feedbacks.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)', maxHeight: 300, overflowY: 'auto', marginBottom: 'var(--space-md)', paddingRight: 4 }}>
                  {[...doc.feedbacks].reverse().map(fb => {
                    const isReviewer = fb.author?.role === 'REVIEWER' || fb.author?.role === 'ADMIN';
                    return (
                      <div key={fb.id} style={{ 
                        padding: 'var(--space-sm)', 
                        background: isReviewer ? 'rgba(0,102,204, 0.08)' : 'rgba(251, 191, 36, 0.08)',
                        borderRadius: 'var(--radius-md)', 
                        border: `1px solid ${isReviewer ? 'rgba(0,102,204, 0.2)' : 'rgba(251, 191, 36, 0.2)'}`,
                        marginLeft: isReviewer ? 0 : '10%',
                        marginRight: isReviewer ? '10%' : 0
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                          <span style={{ fontSize: 'var(--font-size-xs)', color: isReviewer ? 'var(--accent-cyan)' : 'var(--accent-yellow)', fontWeight: 600 }}>
                            {fb.author?.displayName} {isReviewer && <span className="badge badge-cyan" style={{fontSize:'0.72rem', marginLeft:4}}>{fb.action}</span>}
                          </span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                            {new Date(fb.createdAt).toLocaleString('it-IT')}
                          </span>
                        </div>
                        <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', margin: 0, whiteSpace: 'pre-wrap' }}>{fb.message}</p>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {/* Show button if it is not currently in review or under evaluation */}
              {doc.reviewStatus !== 'UNDER_REVIEW' && doc.reviewStatus !== 'APPROVED' && (
                <>
                  <button className="btn btn-secondary" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-sm)' }}
                    onClick={() => setShowReviewDialog(true)}>
                    <Send size={16} /> Nuova Richiesta di Revisione
                  </button>
                  <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', textAlign: 'center', marginTop: 6 }}>
                    Attenzione: massimi 5 cicli di revisione per documento.
                  </p>
                </>
              )}
            </div>
          )}

      {/* Send-to-review dialog */}
      {showReviewDialog && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
          onClick={() => setShowReviewDialog(false)}>
          <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 480, width: '90%' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginBottom: 'var(--space-md)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
              <MessageSquare size={20} style={{ color: 'var(--accent-yellow)' }} />
              Invia a Revisione
            </h3>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', marginBottom: 'var(--space-md)' }}>
              Descrivi il problema o cosa deve essere migliorato (es. campi mancanti, template errato, classificazione sbagliata).
            </p>
            <textarea
              className="form-input"
              rows={4}
              value={reviewNote}
              onChange={e => setReviewNote(e.target.value)}
              placeholder="es. Il template non estrae correttamente il numero di protocollo e la data del documento. La classificazione 'fattura' sembra errata, potrebbe essere un ordinativo."
              style={{ resize: 'vertical', fontFamily: 'inherit', marginBottom: 'var(--space-md)' }}
            />
            <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowReviewDialog(false)}>Annulla</button>
              <button className="btn btn-primary"
                onClick={() => sendToReviewMutation.mutate(reviewNote)}
                disabled={sendToReviewMutation.isPending}>
                {sendToReviewMutation.isPending
                  ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                  : <><Send size={14} /> Invia</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ConfirmDialog: rerun su documento APPROVED */}
      {showApprovedConfirm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100 }}
          onClick={() => setShowApprovedConfirm(false)}>
          <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 440, width: '90%' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginBottom: 'var(--space-md)', display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-yellow)' }}>
              <AlertTriangle size={20} /> Documento Approvato
            </h3>
            <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', marginBottom: 'var(--space-lg)' }}>
              Questo documento è stato <strong>approvato</strong>. Rieseguire la pipeline lo riporterà in stato
              <strong> UNDER_EVALUATION</strong> e lo rimuoverà temporaneamente dalle code batch attive.
              Continuare?
            </p>
            <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowApprovedConfirm(false)}>Annulla</button>
              <button className="btn btn-primary" onClick={() => { setShowApprovedConfirm(false); setShowRerunDialog(true); }}>
                <RotateCcw size={14} /> Riesegui comunque
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rerun Dialog */}
      {showRerunDialog && (
        <RerunPipelineDialog
          doc={doc}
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
          rerunMutation={rerunMutation}
          onClose={() => setShowRerunDialog(false)}
          showToast={showToast}
        />
      )}

      {/* Pipeline Stepper (retrospective, for completed/failed docs) */}
      {tab === 'pipeline' && stepStatuses && !pipelineRunning && (doc.status === 'COMPLETED' || doc.status === 'FAILED') && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)', marginTop: 'var(--space-lg)' }}>
          <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <Cpu size={20} style={{ color: 'var(--accent-purple)' }} /> Pipeline Steps
          </h3>
          <PipelineStepper stepStatuses={stepStatuses} onRerunStep={handleRerunStep} />
        </div>
      )}

      {/* Extracted Fields */}
      {tab === 'estrazione' && doc.extractedFields && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)', marginTop: 'var(--space-lg)' }}>
          <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <Shield size={20} style={{ color: 'var(--accent-green)' }} /> Campi Estratti
          </h3>
          <FieldsRenderer fields={doc.extractedFields} />
        </div>
      )}

      {/* Validation Results */}
      {tab === 'validazione' && doc.validationResults && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)', marginTop: 'var(--space-lg)' }}>
          <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            {doc.validationResults.passed
              ? <><CheckCircle size={20} style={{ color: 'var(--accent-green)' }} /> Validazione Superata</>
              : <><XCircle size={20} style={{ color: 'var(--accent-red)' }} /> Validazione Fallita</>}
            {doc.validationResults.score != null && (
              <span className={`badge ${doc.validationResults.score >= 80 ? 'badge-green' : doc.validationResults.score >= 50 ? 'badge-yellow' : 'badge-red'}`} style={{ marginLeft: 'auto' }}>
                Score: {doc.validationResults.score}/100
              </span>
            )}
          </h3>
          {(doc.validationResults.errors || []).map((err, i) => {
            const isResolved = err.resolved;
            const isEditing = editAlertKey === `errors-${i}`;
            return (
              <div key={`err-${i}`} style={{ padding: 'var(--space-sm) var(--space-md)', background: isResolved ? 'rgba(255,255,255,0.05)' : 'rgba(196,49,75, 0.08)', borderRadius: 'var(--radius-sm)', marginBottom: 'var(--space-xs)', display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', opacity: isResolved ? 0.5 : 1 }}>
                  <XCircle size={14} style={{ color: 'var(--accent-red)', flexShrink: 0 }} />
                  <span style={{ fontSize: 'var(--font-size-sm)', flex: 1 }}><strong>{err.field}</strong>: {err.message}</span>
                  {isResolved && <span className="badge badge-gray" style={{ fontSize: '0.72rem' }}>{err.disposition}</span>}
                </div>
                {!isResolved && !isEditing && (
                  <div style={{ display: 'flex', gap: 'var(--space-sm)', paddingLeft: 22 }}>
                    <button className="btn btn-sm btn-primary" onClick={() => dispositionMutation.mutate({ type: 'errors', index: i, disposition: 'confirm' })} disabled={dispositionMutation.isPending}>Ignora</button>
                    <button className="btn btn-sm btn-secondary" onClick={() => dispositionMutation.mutate({ type: 'errors', index: i, disposition: 'reject' })} disabled={dispositionMutation.isPending}>Falso Positivo</button>
                    <button className="btn btn-sm btn-secondary" onClick={() => { setEditAlertKey(`errors-${i}`); setEditAlertValue(doc.extractedFields?.[err.field] || ''); }}>Modifica Valore</button>
                  </div>
                )}
                {isEditing && (
                  <div style={{ display: 'flex', gap: 'var(--space-sm)', paddingLeft: 22, alignItems: 'center' }}>
                    <input className="form-input" style={{ flex: 1, padding: '4px 8px' }} value={editAlertValue} onChange={e => setEditAlertValue(e.target.value)} />
                    <button className="btn btn-sm btn-primary" onClick={() => dispositionMutation.mutate({ type: 'errors', index: i, disposition: 'modify', field: err.field, newValue: editAlertValue })} disabled={dispositionMutation.isPending}>Salva</button>
                    <button className="btn btn-sm btn-secondary" onClick={() => setEditAlertKey(null)}>Annulla</button>
                  </div>
                )}
              </div>
            );
          })}
          {(doc.validationResults.warnings || []).map((warn, i) => {
            const isResolved = warn.resolved;
            const isEditing = editAlertKey === `warnings-${i}`;
            return (
              <div key={`warn-${i}`} style={{ padding: 'var(--space-sm) var(--space-md)', background: isResolved ? 'rgba(255,255,255,0.05)' : 'rgba(166,99,0, 0.08)', borderRadius: 'var(--radius-sm)', marginBottom: 'var(--space-xs)', display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', opacity: isResolved ? 0.5 : 1 }}>
                  <AlertTriangle size={14} style={{ color: 'var(--accent-yellow)', flexShrink: 0 }} />
                  <span style={{ fontSize: 'var(--font-size-sm)', flex: 1 }}><strong>{warn.field}</strong>: {warn.message}</span>
                  {isResolved && <span className="badge badge-gray" style={{ fontSize: '0.72rem' }}>{warn.disposition}</span>}
                </div>
                {!isResolved && !isEditing && (
                  <div style={{ display: 'flex', gap: 'var(--space-sm)', paddingLeft: 22 }}>
                    <button className="btn btn-sm btn-primary" onClick={() => dispositionMutation.mutate({ type: 'warnings', index: i, disposition: 'confirm' })} disabled={dispositionMutation.isPending}>Ignora</button>
                    <button className="btn btn-sm btn-secondary" onClick={() => dispositionMutation.mutate({ type: 'warnings', index: i, disposition: 'reject' })} disabled={dispositionMutation.isPending}>Falso Positivo</button>
                    <button className="btn btn-sm btn-secondary" onClick={() => { setEditAlertKey(`warnings-${i}`); setEditAlertValue(doc.extractedFields?.[warn.field] || ''); }}>Modifica Valore</button>
                  </div>
                )}
                {isEditing && (
                  <div style={{ display: 'flex', gap: 'var(--space-sm)', paddingLeft: 22, alignItems: 'center' }}>
                    <input className="form-input" style={{ flex: 1, padding: '4px 8px' }} value={editAlertValue} onChange={e => setEditAlertValue(e.target.value)} />
                    <button className="btn btn-sm btn-primary" onClick={() => dispositionMutation.mutate({ type: 'warnings', index: i, disposition: 'modify', field: warn.field, newValue: editAlertValue })} disabled={dispositionMutation.isPending}>Salva</button>
                    <button className="btn btn-sm btn-secondary" onClick={() => setEditAlertKey(null)}>Annulla</button>
                  </div>
                )}
              </div>
            );
          })}

          {/* Business Rules Results */}
          {(doc.validationResults.businessRulesResults || []).length > 0 && (
            <div style={{ marginTop: 'var(--space-md)', borderTop: '1px solid var(--border-secondary)', paddingTop: 'var(--space-md)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 'var(--space-sm)' }}>
                <Shield size={15} style={{ color: doc.reviewStatus === 'BATCH_ANOMALY' ? 'var(--accent-red)' : 'var(--accent-green)' }} />
                <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>Regole Business</span>
                {doc.reviewStatus === 'BATCH_ANOMALY' && (
                  <span className="badge badge-red" style={{ fontSize: '0.72rem' }}>BATCH ANOMALY</span>
                )}
              </div>
              {doc.validationResults.businessRulesResults.map((r, i) => (
                <div key={i} style={{
                  display: 'flex', flexDirection: 'column', gap: 4,
                  padding: 'var(--space-sm) var(--space-md)',
                  background: r.passed ? 'rgba(0,128,85,0.06)' : 'rgba(196,49,75,0.08)',
                  border: `1px solid ${r.passed ? 'rgba(0,128,85,0.2)' : 'rgba(196,49,75,0.25)'}`,
                  borderRadius: 'var(--radius-sm)', marginBottom: 'var(--space-xs)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-sm)' }}>
                    {r.passed
                      ? <CheckCircle size={14} style={{ color: 'var(--accent-green)', flexShrink: 0, marginTop: 2 }} />
                      : <XCircle size={14} style={{ color: 'var(--accent-red)', flexShrink: 0, marginTop: 2 }} />}
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: r.passed ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                        {r.rule}
                      </div>
                      {r.message && (
                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', marginTop: 2 }}>
                          {r.message}
                        </div>
                      )}
                    </div>
                    <span className={`badge ${r.passed ? 'badge-green' : 'badge-red'}`} style={{ fontSize: '0.72rem', flexShrink: 0 }}>
                      {r.passed ? 'OK' : 'KO'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Compliance Results */}
      {tab === 'validazione' && doc.complianceResults?.length > 0 && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)', marginTop: 'var(--space-lg)' }}>
          <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <ShieldCheck size={20} style={{ color: 'var(--accent-cyan)' }} /> Controlli Compliance
            {(() => {
              const failed = doc.complianceResults.filter(r => !r.passed).length;
              return failed > 0
                ? <span className="badge badge-red" style={{ marginLeft: 'auto', fontSize: '0.75rem' }}>{failed} KO</span>
                : <span className="badge badge-green" style={{ marginLeft: 'auto', fontSize: '0.75rem' }}>Tutti OK</span>;
            })()}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
            {doc.complianceResults.map(r => (
              <div key={r.id} style={{
                display: 'flex', alignItems: 'flex-start', gap: 'var(--space-sm)',
                padding: 'var(--space-sm) var(--space-md)',
                background: r.passed ? 'rgba(0,128,85,0.06)' : 'rgba(196,49,75,0.08)',
                border: `1px solid ${r.passed ? 'rgba(0,128,85,0.2)' : 'rgba(196,49,75,0.25)'}`,
                borderRadius: 'var(--radius-sm)',
              }}>
                {r.passed
                  ? <ShieldCheck size={14} style={{ color: 'var(--accent-green)', flexShrink: 0, marginTop: 2 }} />
                  : <ShieldAlert size={14} style={{ color: 'var(--accent-red)', flexShrink: 0, marginTop: 2 }} />}
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: r.passed ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                    {r.control.name}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: 1 }}>
                    {r.control.fieldPath} · {r.control.operator}
                    {r.actualValue != null && <> · valore: <code style={{ fontSize: '0.75rem' }}>{r.actualValue}</code></>}
                  </div>
                  {r.message && (
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', marginTop: 2 }}>{r.message}</div>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
                  <span className={`badge ${r.passed ? 'badge-green' : 'badge-red'}`} style={{ fontSize: '0.72rem' }}>
                    {r.passed ? 'OK' : 'KO'}
                  </span>
                  <span className={`badge ${r.control.severity === 'error' ? 'badge-red' : r.control.severity === 'anomaly' ? 'badge-yellow' : 'badge-blue'}`} style={{ fontSize: '0.72rem' }}>
                    {r.control.severity}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Processing Logs (collapsible) */}
      {tab === 'pipeline' && doc.processingLogs?.length > 0 && (
        <details className="glass-card" style={{ padding: 'var(--space-lg)', marginTop: 'var(--space-lg)' }}>
          <summary style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', fontWeight: 600 }}>
            <ChevronDown size={16} /> Log Dettagliato ({doc.processingLogs.length} voci)
          </summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)', marginTop: 'var(--space-md)' }}>
            {doc.processingLogs.map((log) => (
              <div key={log.id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', padding: 'var(--space-sm) var(--space-md)', background: 'var(--bg-glass)', borderRadius: 'var(--radius-sm)' }}>
                <span className={`badge ${log.status === 'completed' ? 'badge-green' : log.status === 'failed' ? 'badge-red' : 'badge-yellow'}`}>
                  {log.status}
                </span>
                <span style={{ fontWeight: 500, fontSize: 'var(--font-size-sm)' }}>{log.step}</span>
                {log.duration && <span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)', marginLeft: 'auto' }}>{log.duration}ms</span>}
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Create Template Dialog */}
      {showCreateTemplate && (
        <CreateTemplateDialog
          doc={doc}
          newTemplate={newTemplate}
          setNewTemplate={setNewTemplate}
          newTemplateFields={newTemplateFields}
          setNewTemplateFields={setNewTemplateFields}
          createTemplateMutation={createTemplateMutation}
          onClose={() => setShowCreateTemplate(false)}
        />
      )}
    </div>
  );
}
