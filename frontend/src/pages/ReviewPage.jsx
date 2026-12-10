import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useUIStore } from '../stores/uiStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { useState } from 'react';
import {
  CheckCircle, FileText, AlertTriangle, Loader2, MessageSquare,
  Send, RefreshCw, Tag, User, Clock, CheckCircle2 } from 'lucide-react';
import { DOCUMENT_CATEGORIES } from '../utils/categories.js';

const FEEDBACK_TEMPLATES = [
  'Template modificato: aggiunti campi mancanti',
  'Nuovo template creato ad hoc per questa tipologia',
  'Campi rimossi dal template (non pertinenti)',
  'Prompt di estrazione migliorato',
  'Documento ri-elaborato con template corretto',
  'Classificazione corretta manualmente',
];

export default function ReviewPage() {
  const queryClient = useQueryClient();
  const showToast = useUIStore((s) => s.showToast);
  const user = useAuthStore((s) => s.user);
  const userRole = user?.role || 'USER';
  const isReviewer = userRole === 'REVIEWER' || userRole === 'ADMIN';

  const [selectedDoc, setSelectedDoc] = useState(null);
  const [overrideCategory, setOverrideCategory] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [pipelineRunning, setPipelineRunning] = useState(false);

  // Only REVIEWER/ADMIN can see the review queue
  const { data, isLoading } = useQuery({
    queryKey: ['pending-reviews'],
    queryFn: () => api.getPendingReviews(),
    enabled: isReviewer,
  });

  const { data: statsData } = useQuery({
    queryKey: ['classification-stats'],
    queryFn: () => api.getClassificationStats(),
    enabled: isReviewer,
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, category }) => api.reviewClassification(id, category),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['pending-reviews'] });
      queryClient.invalidateQueries({ queryKey: ['classification-stats'] });
      showToast('Classificazione approvata. Avvio elaborazione...', 'success');

      setPipelineRunning(true);
      api.continueAfterReview(variables.id)
        .then(() => {
          showToast('Elaborazione completata', 'success');
          queryClient.invalidateQueries({ queryKey: ['documents'] });
        })
        .catch((err) => showToast(`Errore: ${err.message}`, 'error'))
        .finally(() => {
          setPipelineRunning(false);
          setSelectedDoc(null);
          setOverrideCategory('');
        });
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: ({ id, feedback, action }) => api.sendReviewerFeedback(id, feedback, action),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pending-reviews'] });
      showToast('Feedback inviato all\'utente', 'success');
      setFeedbackText('');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const documents = data?.documents || [];
  const stats = statsData || {};

  // Non-reviewer sees a message
  if (!isReviewer) {
    return (
      <div>
        <div className="page-header">
          <h1>Revisione</h1>
          <p>Sezione riservata ai revisori</p>
        </div>
        <div className="glass-card" style={{ padding: 'var(--space-3xl)', textAlign: 'center' }}>
          <AlertTriangle size={48} style={{ color: 'var(--accent-yellow)', opacity: 0.5, marginBottom: 'var(--space-md)' }} />
          <h3>Accesso non autorizzato</h3>
          <p style={{ color: 'var(--text-tertiary)' }}>
            La sezione Revisione è riservata ai profili Revisore e Amministratore.<br />
            Per inviare un documento in revisione utilizza il pulsante "Invia a Revisione" nella pagina del documento.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1>Revisione Classificazioni</h1>
        <p>Revisiona e gestisci i documenti inviati dagli utenti</p>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 'var(--space-xl)' }}>
        <div className="glass-card stat-card purple">
          <div className="stat-value">{stats.total || 0}</div>
          <div className="stat-label">Classificati</div>
        </div>
        <div className="glass-card stat-card orange">
          <div className="stat-value">{stats.pending || 0}</div>
          <div className="stat-label">In Attesa</div>
        </div>
        <div className="glass-card stat-card green">
          <div className="stat-value">{stats.autoAccepted || 0}</div>
          <div className="stat-label">Auto-approvati</div>
        </div>
        <div className="glass-card stat-card blue">
          <div className="stat-value">{stats.manuallyReviewed || 0}</div>
          <div className="stat-label">Revisionati</div>
        </div>
      </div>

      <div className="content-grid sidebar-layout">
        {/* Documents List */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 style={{ marginBottom: 'var(--space-lg)' }}>
            <AlertTriangle size={18} style={{ color: 'var(--accent-yellow)', marginRight: 8 }} />
            Documenti in Attesa ({documents.length})
          </h3>
          {isLoading ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-xl)' }}><div className="spinner" /></div>
          ) : documents.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><CheckCircle2 size={36} strokeWidth={1.5} /></div>
              <h3>Nessun documento da revisionare</h3>
              <p>Tutti i documenti sono stati classificati con successo</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
              {documents.map((doc) => (
                <div key={doc.id}
                  className="glass-card"
                  onClick={() => { setSelectedDoc(doc); setOverrideCategory(doc.autoCategory || ''); setFeedbackText(''); }}
                  style={{
                    padding: 'var(--space-md)',
                    cursor: 'pointer',
                    border: selectedDoc?.id === doc.id ? '1px solid var(--accent-purple)' : undefined,
                  }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                    <FileText size={16} style={{ color: 'var(--accent-purple)' }} />
                    <span style={{ fontWeight: 500, flex: 1 }}>{doc.originalName}</span>
                    <span className="badge badge-yellow">
                      {((doc.autoConfidence || 0) * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div style={{ marginTop: 'var(--space-xs)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                    Categoria: <span style={{ color: 'var(--accent-purple)' }}>{doc.autoCategory || 'N/A'}</span>
                  </div>
                  {doc.uploadedBy && (
                    <div style={{ marginTop: 2, fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <User size={9} /> {doc.uploadedBy.displayName}
                    </div>
                  )}
                  {doc.feedbacks && doc.feedbacks.length > 0 && (
                    <div style={{ marginTop: 4, padding: '4px 8px', background: 'rgba(251, 191, 36, 0.08)', borderRadius: 4, fontSize: 'var(--font-size-xs)', color: 'var(--accent-yellow)', display: 'flex', alignItems: 'flex-start', gap: 4 }}>
                      <MessageSquare size={9} style={{ flexShrink: 0, marginTop: 2 }} />
                      <span style={{ fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {doc.feedbacks[0].message}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Review Panel */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          {selectedDoc ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)' }}>
                <h3>Revisione: {selectedDoc.originalName}</h3>
                {selectedDoc.isDigital && <span className="badge badge-blue">Digitale</span>}
              </div>

              {/* Chat history */}
              {selectedDoc.feedbacks && selectedDoc.feedbacks.length > 0 && (
                <div style={{ marginBottom: 'var(--space-md)' }}>
                  <h4 style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginBottom: 8 }}>Storico Revisioni ({selectedDoc.reviewCycles}/5)</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto', paddingRight: 4 }}>
                    {[...selectedDoc.feedbacks].reverse().map(fb => {
                      const isMe = (fb.author?.role === 'REVIEWER' || fb.author?.role === 'ADMIN');
                      return (
                        <div key={fb.id} style={{
                          padding: 8, borderRadius: 4,
                          background: isMe ? 'rgba(0,102,204, 0.08)' : 'rgba(251, 191, 36, 0.08)',
                          border: `1px solid ${isMe ? 'rgba(0,102,204, 0.2)' : 'rgba(251, 191, 36, 0.2)'}`,
                          marginLeft: isMe ? '15%' : 0, marginRight: isMe ? 0 : '15%'
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                            <span style={{ fontSize: '0.75rem', color: isMe ? 'var(--accent-cyan)' : 'var(--accent-yellow)', fontWeight: 600 }}>{fb.author?.displayName} {isMe && <span className="badge badge-cyan" style={{fontSize:'0.72rem', marginLeft:4}}>{fb.action}</span>}</span>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{new Date(fb.createdAt).toLocaleString('it-IT')}</span>
                          </div>
                          <p style={{ fontSize: '0.8rem', margin: 0, color: 'var(--text-secondary)' }}>{fb.message}</p>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Text preview */}
              <div style={{ marginBottom: 'var(--space-lg)' }}>
                <label className="form-label"><FileText size={14} /> Anteprima Testo</label>
                <div style={{
                  background: 'var(--bg-glass)', border: '1px solid var(--border-secondary)',
                  borderRadius: 'var(--radius-md)', padding: 'var(--space-md)',
                  maxHeight: '200px', overflowY: 'auto',
                  fontSize: 'var(--font-size-sm)', fontFamily: 'monospace',
                  whiteSpace: 'pre-wrap', color: 'var(--text-secondary)',
                }}>
                  {selectedDoc.rawText || selectedDoc.qualityDetails?.extractedText || 'Nessun testo disponibile.'}
                </div>
              </div>

              {/* Suggested classification */}
              <div className="form-group">
                <label className="form-label">Classificazione Suggerita</label>
                <div style={{ padding: 'var(--space-md)', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)' }}>
                  <span className="badge badge-purple" style={{ fontSize: 'var(--font-size-base)' }}>
                    {selectedDoc.autoCategory || 'Non classificato'}
                  </span>
                  <span style={{ marginLeft: 'var(--space-sm)', color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)' }}>
                    (confidenza: {((selectedDoc.autoConfidence || 0) * 100).toFixed(0)}%)
                  </span>
                </div>
              </div>

              {/* Override category */}
              <div className="form-group">
                <label className="form-label" htmlFor="override-category">Categoria Corretta</label>
                <select className="form-select" id="override-category"
                  value={overrideCategory} onChange={(e) => setOverrideCategory(e.target.value)}>
                  <option value="">— Mantieni suggerimento —</option>
                  {DOCUMENT_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.icon ? `${c.icon} ${c.label}` : c.label}</option>
                  ))}
                </select>
              </div>

              {/* Approve & Process */}
              <button className="btn btn-primary" style={{ width: '100%', marginBottom: 'var(--space-md)' }}
                onClick={() => reviewMutation.mutate({ id: selectedDoc.id, category: overrideCategory || selectedDoc.autoCategory })}
                disabled={reviewMutation.isPending || pipelineRunning}>
                {pipelineRunning ? (
                  <><Loader2 size={16} className="spin" /> Elaborazione in corso...</>
                ) : (
                  <><CheckCircle size={16} /> Approva e Processa</>
                )}
              </button>

              {/* Reviewer feedback section */}
              <div style={{ borderTop: '1px solid var(--border-secondary)', paddingTop: 'var(--space-md)' }}>
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Send size={13} style={{ color: 'var(--accent-cyan)' }} />
                  Invia feedback all'utente
                </label>
                <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)' }}>
                  Descrivi le azioni svolte (template modificato, nuovo template, campi corretti, ecc.)
                </p>

                {/* Quick feedback templates */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 'var(--space-sm)' }}>
                  {FEEDBACK_TEMPLATES.map((t, i) => (
                    <button key={i} type="button"
                      onClick={() => setFeedbackText(prev => prev ? `${prev}\n${t}` : t)}
                      style={{ fontSize: '0.75rem', padding: '2px 8px', background: 'rgba(0,102,204, 0.08)', border: '1px solid rgba(0,102,204, 0.2)', borderRadius: 4, cursor: 'pointer', color: 'var(--accent-cyan)' }}>
                      + {t}
                    </button>
                  ))}
                </div>

                <textarea
                  className="form-input"
                  rows={3}
                  value={feedbackText}
                  onChange={e => setFeedbackText(e.target.value)}
                  placeholder="es. Template modificato: aggiunto campo 'numero_protocollo', migliorato prompt per estrazione date..."
                  style={{ resize: 'vertical', fontFamily: 'inherit' }}
                />
                <div style={{ display: 'flex', gap: 'var(--space-sm)', marginTop: 'var(--space-sm)', flexWrap: 'wrap' }}>
                  <button className="btn btn-secondary" style={{ flex: '1 1 120px', padding: '6px' }}
                    onClick={() => feedbackMutation.mutate({ id: selectedDoc.id, feedback: feedbackText, action: 'REVIEWER_FEEDBACK' })}
                    disabled={!feedbackText.trim() || feedbackMutation.isPending}>
                    {feedbackMutation.isPending ? <Loader2 size={14} className="spin" /> : <><Send size={14} /> Chiedi all'utente</>}
                  </button>
                  <button className="btn btn-primary" style={{ flex: '1 1 120px', padding: '6px' }}
                    onClick={() => feedbackMutation.mutate({ id: selectedDoc.id, feedback: feedbackText || 'Approvato per il batch', action: 'APPROVE_FOR_BATCH' })}
                    disabled={feedbackMutation.isPending}>
                    <CheckCircle size={14} /> Approva per Batch
                  </button>
                  <button className="btn btn-secondary" style={{ flex: '1 1 120px', padding: '6px', color: 'var(--accent-red)', borderColor: 'rgba(196,49,75, 0.3)' }}
                    onClick={() => feedbackMutation.mutate({ id: selectedDoc.id, feedback: feedbackText || 'Richiesta escalation ad Admin', action: 'ESCALATION' })}
                    disabled={feedbackMutation.isPending}>
                    <AlertTriangle size={14} /> Escalation
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <p>Seleziona un documento dalla lista per iniziare la revisione</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
