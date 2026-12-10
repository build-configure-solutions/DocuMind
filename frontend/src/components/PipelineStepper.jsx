import { CheckCircle, XCircle, Clock, Loader, RotateCcw } from 'lucide-react';

const PIPELINE_STEPS = [
  { key: 'quality_analysis', label: 'Analisi Qualit\u00e0', icon: '\uD83D\uDD0D' },
  { key: 'text_extraction', label: 'Estrazione Testo / OCR', icon: '\uD83D\uDCC4' },
  { key: 'classification', label: 'Classificazione', icon: '\uD83C\uDFF7\uFE0F' },
  { key: 'template', label: 'Generazione Template', icon: '\uD83D\uDCCB' },
  { key: 'embedding', label: 'Indicizzazione', icon: '\uD83D\uDCD0' },
  { key: 'extraction', label: 'Estrazione Campi', icon: '\uD83D\uDD0E' },
  { key: 'validation', label: 'Validazione', icon: '\u2705' },
];

function StepIcon({ status }) {
  switch (status) {
    case 'completed': return <CheckCircle size={20} style={{ color: 'var(--accent-green)' }} />;
    case 'running': return <Loader size={20} className="spin-animation" style={{ color: 'var(--accent-purple)' }} />;
    case 'failed': return <XCircle size={20} style={{ color: 'var(--accent-red)' }} />;
    case 'skipped': return <Clock size={20} style={{ color: 'var(--text-tertiary)' }} />;
    default: return <Clock size={20} style={{ color: 'var(--text-tertiary)', opacity: 0.4 }} />;
  }
}

function formatDuration(ms) {
  if (!ms) return '';
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}min`;
}

export default function PipelineStepper({ stepStatuses, onRerunStep, compact = false }) {
  const steps = PIPELINE_STEPS.map((def) => {
    const st = stepStatuses?.find((s) => s.key === def.key || s.step === def.key);
    return {
      ...def,
      status: st?.status || 'pending',
      duration: st?.duration,
      error: st?.error,
      progress: st?.progress,
    };
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        const lineColor = step.status === 'completed' ? 'var(--accent-green)' :
                          step.status === 'failed' ? 'var(--accent-red)' : 'var(--border-secondary)';

        return (
          <div key={step.key} style={{ display: 'flex', gap: 'var(--space-md)' }}>
            {/* Left: icon + connector line */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 24 }}>
              <StepIcon status={step.status} />
              {!isLast && (
                <div style={{
                  width: 2,
                  flex: 1,
                  minHeight: compact ? 16 : 24,
                  background: lineColor,
                  transition: 'background 0.3s ease',
                }} />
              )}
            </div>

            {/* Right: label + details */}
            <div style={{
              flex: 1,
              paddingBottom: isLast ? 0 : (compact ? 'var(--space-xs)' : 'var(--space-sm)'),
            }}>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 'var(--space-sm)',
                marginTop: -2,
              }}>
                <span style={{ fontSize: compact ? 'var(--font-size-xs)' : 'var(--font-size-sm)' }}>{step.icon}</span>
                <span style={{
                  fontWeight: step.status === 'running' ? 700 : 500,
                  fontSize: compact ? 'var(--font-size-xs)' : 'var(--font-size-sm)',
                  color: step.status === 'pending' ? 'var(--text-tertiary)' :
                         step.status === 'running' ? 'var(--accent-purple)' :
                         step.status === 'failed' ? 'var(--accent-red)' : 'var(--text-primary)',
                }}>
                  {step.label}
                </span>

                {step.duration && (
                  <span style={{
                    fontSize: '0.75rem',
                    color: 'var(--text-tertiary)',
                    marginLeft: 'auto',
                    fontFamily: 'monospace',
                  }}>
                    {formatDuration(step.duration)}
                  </span>
                )}

                {step.status === 'failed' && onRerunStep && (
                  <button
                    className="btn btn-sm"
                    onClick={() => onRerunStep(step.key)}
                    style={{
                      marginLeft: step.duration ? 'var(--space-sm)' : 'auto',
                      padding: '2px 8px',
                      fontSize: '0.75rem',
                      color: 'var(--accent-purple)',
                      border: '1px solid var(--accent-purple)',
                      background: 'transparent',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 4,
                    }}
                    title="Riesegui da questo step"
                  >
                    <RotateCcw size={10} /> Riprova
                  </button>
                )}
              </div>

              {step.status === 'failed' && step.error && (
                <div style={{
                  fontSize: '0.78rem',
                  color: 'var(--accent-red)',
                  marginTop: 2,
                  padding: '4px 8px',
                  background: 'rgba(196,49,75, 0.08)',
                  borderRadius: 'var(--radius-sm)',
                }}>
                  {step.error}
                </div>
              )}

              {step.status === 'running' && (
                <div style={{
                  marginTop: 4,
                  height: 3,
                  background: 'var(--border-secondary)',
                  borderRadius: 'var(--radius-full)',
                  overflow: 'hidden',
                }}>
                  <div style={{
                    height: '100%',
                    width: '60%',
                    background: 'var(--accent-purple)',
                    borderRadius: 'var(--radius-full)',
                    animation: 'shimmer 1.5s infinite ease-in-out',
                  }} />
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export { PIPELINE_STEPS };
