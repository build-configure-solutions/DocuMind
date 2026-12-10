import { memo } from 'react';
import { RotateCcw, Tag, Cpu, AlertTriangle } from 'lucide-react';
import { PIPELINE_STEPS } from '../PipelineStepper.jsx';

/**
 * Dialog to re-run the document processing pipeline on multiple documents.
 */
const OCR_RELEVANT_STEPS = new Set(['quality_analysis', 'text_extraction']);

function BulkRerunPipelineDialog({
  documentIds,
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
  bulkRerunMutation,
  onClose,
}) {
  const showOcrSelector = OCR_RELEVANT_STEPS.has(rerunFromStep);

  const handleConfirm = () => {
    bulkRerunMutation.mutate({
      documentIds,
      fromStep: rerunFromStep,
      provider: selectedProvider,
      engine: showOcrSelector ? selectedEngine : undefined,
      extractionStrategy,
      templateId: rerunTemplateId || undefined,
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
          <RotateCcw size={20} style={{ color: 'var(--accent-purple)' }} /> Riesegui Pipeline Massiva
        </h3>
        
        <div style={{ marginBottom: 'var(--space-lg)', padding: '12px 14px', background: 'rgba(166,99,0, 0.1)', border: '1px solid rgba(166,99,0, 0.2)', borderRadius: 4 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, fontWeight: 600, fontSize: 'var(--font-size-sm)', color: 'var(--accent-yellow)' }}>
            <AlertTriangle size={14} /> {documentIds.length} {documentIds.length === 1 ? 'Documento selezionato' : 'Documenti selezionati'}
          </label>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
            L'operazione verrà accodata in background per tutti i documenti scelti.
          </span>
        </div>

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
          <select className="form-select" value={rerunTemplateId} onChange={e => setRerunTemplateId(e.target.value)}>
            <option value="">— Mantieni i template attuali per ciascun documento —</option>
            {templates.map(t => (
              <option key={t.id} value={t.id}>
                {t.name} [{t.category}] — {t.extractionSchema?.fields?.length || 0} campi
              </option>
            ))}
          </select>
          {rerunTemplateId && (
            <div style={{ fontSize: '0.78rem', color: 'var(--accent-yellow)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
              Il nuovo template forzato verrà assegnato a TUTTI i documenti prima di rieseguire.
            </div>
          )}
        </div>

        {/* OCR Engine selector — visible only when re-running from text extraction or earlier */}
        {showOcrSelector && (
          <div style={{ marginBottom: 'var(--space-lg)', padding: '12px 14px', background: 'rgba(0,128,85,0.06)', border: '1px solid rgba(0,128,85,0.2)', borderRadius: 4 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, fontWeight: 600, fontSize: 'var(--font-size-sm)', color: 'var(--accent-green)' }}>
              <Cpu size={14} /> Engine OCR
            </label>
            <select className="form-select" value={selectedEngine} onChange={e => setSelectedEngine(e.target.value)}>
              <option value="">Automatico (usa raccomandazione singola o metodo originale)</option>
              <option value="tesseract">Tesseract (Locale / Gratis)</option>
              <option value="azure_di">Azure Document Intelligence (Cloud)</option>
            </select>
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
          <button className="btn btn-secondary" onClick={onClose} disabled={bulkRerunMutation.isPending}>Annulla</button>
          <button className="btn btn-primary" disabled={bulkRerunMutation.isPending} onClick={handleConfirm}>
            {bulkRerunMutation.isPending
              ? <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
              : <><RotateCcw size={14} /> {rerunTemplateId ? 'Forza Template e Riesegui' : 'Riesegui Tutti'}</>}
          </button>
        </div>
      </div>
    </div>
  );
}

export default memo(BulkRerunPipelineDialog);
