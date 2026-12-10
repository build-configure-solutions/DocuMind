import { useParams, useNavigate } from 'react-router-dom';
import { X, ExternalLink } from 'lucide-react';
import ProcessingPage from '../../pages/ProcessingPage.jsx';

/**
 * InspectorDrawer — pannello a comparsa che apre il dettaglio di un documento
 * SENZA lasciare il banco (mantieni filtro e posizione nella lista).
 *
 * Fase 2A (redesign 4.0): riusa integralmente ProcessingPage in modalità `embedded`
 * (parità piena di funzioni). La riorganizzazione nelle 5 schede è la Fase 2B.
 */
export default function InspectorDrawer({ docId, onClose }) {
  const { tenantSlug } = useParams();
  const navigate = useNavigate();

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1500, display: 'flex', justifyContent: 'flex-end' }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ width: 'min(980px, 94vw)', height: '100%', background: 'var(--bg-primary)', overflowY: 'auto', boxShadow: '-8px 0 24px rgba(0,0,0,0.4)' }}
      >
        <div style={{ position: 'sticky', top: 0, zIndex: 2, display: 'flex', alignItems: 'center', gap: 'var(--space-md)', padding: '12px 18px', borderBottom: '1px solid var(--border-primary)', background: 'var(--bg-secondary)' }}>
          <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>Inspector</span>
          <button
            onClick={() => navigate(`/${tenantSlug}/processing/${docId}`)}
            title="Apri in pagina intera"
            style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: '1px solid var(--border-secondary)', borderRadius: 4, padding: '5px 10px', fontSize: '0.82rem', color: 'var(--text-secondary)', cursor: 'pointer' }}
          >
            <ExternalLink size={14} /> Pagina intera
          </button>
          <button
            onClick={onClose}
            title="Chiudi"
            style={{ display: 'inline-flex', alignItems: 'center', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: 4 }}
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ padding: '0 18px 24px' }}>
          <ProcessingPage embedded docId={docId} onClose={onClose} />
        </div>
      </div>
    </div>
  );
}
