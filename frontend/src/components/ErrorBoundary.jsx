import { Component } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

/**
 * ErrorBoundary — catches runtime errors in the React tree and displays a fallback UI.
 * Prevents the entire app from unmounting when a single page crashes.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    // Log to console; in production this could be forwarded to a monitoring service
    console.error('[ErrorBoundary] Uncaught error:', error);
    console.error('[ErrorBoundary] Component stack:', errorInfo?.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  handleGoHome = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    window.location.href = '/';
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    const { error, errorInfo } = this.state;
    const isDev = import.meta.env.DEV;

    return (
      <div style={{
        minHeight: '60vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--space-2xl)',
      }}>
        <div className="glass-card" style={{
          padding: 'var(--space-2xl)',
          maxWidth: 640,
          width: '100%',
          textAlign: 'center',
        }}>
          <div style={{
            width: 72,
            height: 72,
            borderRadius: '50%',
            background: 'rgba(196,49,75, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto var(--space-lg)',
          }}>
            <AlertTriangle size={36} style={{ color: 'var(--accent-red)' }} />
          </div>

          <h2 style={{ marginBottom: 'var(--space-sm)' }}>Qualcosa è andato storto</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--space-lg)' }}>
            Si è verificato un errore inatteso. Puoi riprovare a caricare la pagina o tornare alla home.
          </p>

          {isDev && error && (
            <details style={{
              textAlign: 'left',
              background: 'var(--bg-glass)',
              padding: 'var(--space-md)',
              borderRadius: 'var(--radius-md)',
              marginBottom: 'var(--space-lg)',
              fontSize: 'var(--font-size-xs)',
              border: '1px solid var(--border-primary)',
            }}>
              <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--accent-red)' }}>
                Dettagli errore (solo sviluppo)
              </summary>
              <pre style={{
                marginTop: 'var(--space-sm)',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                color: 'var(--text-tertiary)',
                fontFamily: 'monospace',
              }}>
                {error.toString()}
                {errorInfo?.componentStack}
              </pre>
            </details>
          )}

          <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={this.handleReset}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
              <RotateCcw size={16} /> Riprova
            </button>
            <button className="btn btn-secondary" onClick={this.handleGoHome}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
              <Home size={16} /> Vai alla Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
