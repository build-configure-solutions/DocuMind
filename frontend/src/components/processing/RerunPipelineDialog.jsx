import { memo, useEffect } from 'react';
import { RotateCcw, Tag, Cpu, Sparkles } from 'lucide-react';
import { PIPELINE_STEPS } from '../PipelineStepper.jsx';
import { api } from '../../api/client.js';

/**
 * Dialog to re-run the document processing pipeline starting from a given step.
 * Optionally lets the user change the extraction template before re-running.
 */
// Sentinel value usato nel dropdown per richiedere "rigenera template da zero (forzato)"
// → propaga forceTemplateRegenerate=true al backend, bypassa il selettore intelligente.
const FORCE_NEW_TEMPLATE = '__FORCE_NEW__';
// Steps at which OCR engine selection is relevant (index <= 1 means text_extraction is in scope)
const OCR_RELEVANT_STEPS = new Set(['quality_analysis', 'text_extraction']);
// Steps che innescano il ricalcolo automatico del template lato backend (smart selector LLM)
const TEMPLATE_RECALC_STEPS = new Set(['quality_analysis', 'text_extraction', 'classification', 'template']);

function RerunPipelineDialog({
  doc,
  templates,
  rerunFromStep,
  setRerunFromStep,
  rerunTemplateId,
  setRerunTemplateId,
  selectedProvider,
  setSelectedProvider,
  selectedEngine,
  setSelectedEngine,
  extractionStrategy,
  setExtractionStrategy,
  rerunMutation,
  onClose,
  showToast,
}) {
  const showOcrSelector = OCR_RELEVANT_STEPS.has(rerunFromStep);
  const willRecalculateTemplate = TEMPLATE_RECALC_STEPS.has(rerunFromStep);
  // "Rigenera da zero" è proponibile per QUALSIASI step che ricalcoli il template
  // (quality_analysis, text_extraction, classification, template). Negli step più
  // tardivi (embedding, extraction, validation) il template è già fissato → la forzatura non ha senso.
  const canForceRegenerate    = willRecalculateTemplate;
  const isForceNewSelected    = canForceRegenerate && rerunTemplateId === FORCE_NEW_TEMPLATE;

  // Reset del valore "FORCE_NEW" se l'utente cambia step a uno che non lo supporta
  useEffect(() => {
    if (!canForceRegenerate && rerunTemplateId === FORCE_NEW_TEMPLATE) {
      setRerunTemplateId('');
    }
  }, [canForceRegenerate, rerunTemplateId, setRerunTemplateId]);

  const handleConfirm = async () => {
    // Caso "Rigenera da zero": NON assegnamo alcun template, lasciamo che il backend ne crei uno nuovo.
    if (isForceNewSelected) {
      rerunMutation.mutate({
        fromStep: rerunFromStep,
        provider: selectedProvider,
        engine: showOcrSelector ? selectedEngine : undefined,
        extractionStrategy,
        forceTemplateRegenerate: true,
      });
      return;
    }

    if (rerunTemplateId) {
      try {
        await api.assignDocumentTemplate(doc.id, rerunTemplateId);
      } catch (e) {
        showToast('Errore assegnazione template: ' + e.message, 'error');
        return;
      }
    }
    rerunMutation.mutate({
      fromStep: rerunFromStep,
      provider: selectedProvider,
      engine: showOcrSelector ? selectedEngine : undefined,
      extractionStrategy,
    });
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div
        className="glass-card"
        style={{ padding: 'var(--space-xl)', maxWidth: 540, width: '94%', maxHeight: '88vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}
      >
        <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <RotateCcw size={20} style={{ color: 'var(--accent-purple)' }} /> Riesegui Pipeline
        </h3>

        {/* Step selector */}
        <div style={{ marginBottom: 'var(--space-lg)' }}>
          <label style={{ display: 'block', marginBottom: 'var(--space-xs)', fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>
            Riesegui da:
          </label>
          <select className="form-select" value={rerunFromStep} onChange={e => setRerunFromStep(e.target.value)}>
            {PIPELINE_STEPS.map(s => (
              <option key={s.key} value={s.key}>{s.icon} {s.label}</option>
            ))}
          </select>
        </div>

        {/* Template override */}
        <div style={{ marginBottom: 'var(--space-lg)', padding: '12px 14px', background: 'rgba(0,102,204,0.06)', border: '1px solid rgba(0,102,204,0.2)', borderRadius: 4 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, fontWeight: 600, fontSize: 'var(--font-size-sm)', color: 'var(--accent-cyan)' }}>
            <Tag size={14} /> Template di Estrazione
          </label>
          {doc.template && !willRecalculateTemplate && (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 8 }}>
              Attuale: <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{doc.template.name}</span>
              <span className="badge badge-purple" style={{ fontSize: '9px', marginLeft: 6 }}>{doc.template.category}</span>
            </div>
          )}
          {doc.template && willRecalculateTemplate && (
            <div style={{ fontSize: '0.82rem', color: 'var(--accent-yellow)', marginBottom: 8 }}>
              Attenzione: L'assegnazione automatica potrebbe sovrascrivere il template attuale ({doc.template.name})
            </div>
          )}
          <select className="form-select" value={rerunTemplateId} onChange={e => setRerunTemplateId(e.target.value)}>
            <option value="">
              {willRecalculateTemplate ? "— Ricalcola automaticamente con l'IA (selettore intelligente) —" : "— Mantieni template attuale —"}
            </option>
            {canForceRegenerate && (
              <option value={FORCE_NEW_TEMPLATE}>
                🆕  Genera NUOVO template da zero (forzato — ignora gli esistenti)
              </option>
            )}
            {templates.map(t => (
              <option key={t.id} value={t.id}>
                {t.name} [{t.category}] — {t.extractionSchema?.fields?.length || 0} campi
              </option>
            ))}
          </select>
          {isForceNewSelected && (
            <div style={{ fontSize: '0.78rem', color: 'var(--accent-purple)', marginTop: 8, padding: '8px 10px', background: 'rgba(167,139,250,0.08)', border: '1px solid rgba(167,139,250,0.3)', borderRadius: 4, display: 'flex', alignItems: 'flex-start', gap: 6 }}>
              <Sparkles size={13} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Verrà generato un <strong>nuovo template</strong> dall'AI accanto a quelli esistenti.
                Usare quando nessuno dei template per la categoria è davvero adatto al documento
                (es. accordo di concessione classificato come <code>contratto</code> ma erroneamente
                associato a una polizza fideiussoria).
              </span>
            </div>
          )}
          {rerunTemplateId && !isForceNewSelected && (
            <div style={{ fontSize: '0.78rem', color: 'var(--accent-yellow)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
              Il nuovo template verrà assegnato prima di rieseguire
            </div>
          )}
        </div>

        {/* OCR Engine selector — visible only when re-running from text extraction or earlier */}
        {showOcrSelector ? (
          <div style={{ marginBottom: 'var(--space-lg)', padding: '12px 14px', background: 'rgba(0,128,85,0.06)', border: '1px solid rgba(0,128,85,0.2)', borderRadius: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, fontWeight: 600, fontSize: 'var(--font-size-sm)', color: 'var(--accent-green)' }}>
              <Cpu size={14} /> Engine OCR
            </label>
            <select className="form-select" value={selectedEngine} onChange={e => setSelectedEngine(e.target.value)}>
              <option value="">Automatico (usa raccomandazione)</option>
              <option value="tesseract">Tesseract (Locale / Gratis)</option>
              <option value="azure_di">Azure Document Intelligence (Cloud)</option>
            </select>
          </div>
        ) : doc?.ocrEngine && (
          <div style={{ marginBottom: 'var(--space-lg)', fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
            OCR usato: <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{doc.ocrEngine}</span>
          </div>
        )}

        <div style={{ marginBottom: 'var(--space-lg)' }}>
          <label style={{ display: 'block', marginBottom: 'var(--space-xs)', fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>
            Provider LLM:
          </label>
          <select className="form-select" value={selectedProvider} onChange={e => setSelectedProvider(e.target.value)}>
            <option value="ollama">Ollama (Locale / Gratis)</option>
            <option value="claude">Claude (Azure AI Foundry)</option>
            <option value="openai">OpenAI (Azure OpenAI)</option>
          </select>
        </div>

        {/* Extraction Strategy */}
        <div style={{ marginBottom: 'var(--space-lg)' }}>
          <label style={{ display: 'block', marginBottom: 'var(--space-xs)', fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>
            Strategia Estrazione Estesa (&gt;25k char):
          </label>
          <select className="form-select" value={extractionStrategy} onChange={e => setExtractionStrategy(e.target.value)}>
            <option value="AUTO">Automatica (Raccomandata)</option>
            <option value="RAG">Ottimizzata / RAG (Veloce, minor costo LLM)</option>
            <option value="MAP_REDUCE">Integrale / Map-Reduce (Precisa per tabelle lunghe)</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button className="btn btn-primary" disabled={rerunMutation.isPending} onClick={handleConfirm}>
            {rerunMutation.isPending
              ? <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
              : isForceNewSelected
                ? <><Sparkles size={14} /> Rigenera Template da Zero e Riesegui</>
                : rerunTemplateId
                  ? <><RotateCcw size={14} /> Assegna Template e Riesegui</>
                  : <><RotateCcw size={14} /> Riesegui</>}
          </button>
        </div>
      </div>
    </div>
  );
}

export default memo(RerunPipelineDialog);
