import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';

/**
 * Cascading catalog selector: Dipartimento -> Progetto -> Fascicolo
 * Extracted to its own file so it can be imported by lazy-loaded pages
 * without dragging DocumentsPage into their chunks.
 */
export default function CatalogSelector({ dipartimentoId, progettoId, fascicoloId, onChange, compact = false, showFascicolo = true }) {
  const { data: dipartimenti = [] } = useQuery({
    queryKey: ['dipartimenti'],
    queryFn: () => api.getDipartimenti(),
  });

  const { data: progetti = [] } = useQuery({
    queryKey: ['progetti', dipartimentoId],
    queryFn: () => api.getProgetti(dipartimentoId),
    enabled: !!dipartimentoId,
  });

  const { data: fascicoli = [] } = useQuery({
    queryKey: ['fascicoli', progettoId],
    queryFn: () => api.getFascicoli(progettoId),
    enabled: !!progettoId,
  });

  const style = compact
    ? { display: 'contents' }
    : { display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' };

  return (
    <div style={style}>
      <div style={{ flex: compact ? '1 1 160px' : undefined }}>
        {!compact && <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: 2 }}>Dipartimento</label>}
        <select className="form-select" value={dipartimentoId || ''} style={compact ? { minWidth: 150, width: 'auto' } : {}}
          onChange={e => onChange({ dipartimentoId: e.target.value || null, progettoId: null, fascicoloId: null })}>
          <option value="">{compact ? 'Dipartimento...' : 'Seleziona Dipartimento...'}</option>
          {dipartimenti.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
        </select>
      </div>
      <div style={{ flex: compact ? '1 1 160px' : undefined }}>
        {!compact && <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: 2 }}>Progetto</label>}
        <select className="form-select" value={progettoId || ''} disabled={!dipartimentoId} style={compact ? { minWidth: 150, width: 'auto' } : {}}
          onChange={e => onChange({ dipartimentoId, progettoId: e.target.value || null, fascicoloId: null })}>
          <option value="">{compact ? 'Progetto...' : 'Seleziona Progetto...'}</option>
          {progetti.map(p => <option key={p.id} value={p.id}>{p.nome}{p.cup ? ` (${p.cup})` : ''}</option>)}
        </select>
      </div>
      {showFascicolo && (
        <div style={{ flex: compact ? '1 1 160px' : undefined }}>
          {!compact && <label style={{ display: 'block', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: 2 }}>Fascicolo</label>}
          <select className="form-select" value={fascicoloId || ''} disabled={!progettoId} style={compact ? { minWidth: 150, width: 'auto' } : {}}
            onChange={e => onChange({ dipartimentoId, progettoId, fascicoloId: e.target.value || null })}>
            <option value="">{compact ? 'Fascicolo...' : 'Tutti i fascicoli...'}</option>
            {fascicoli.map(f => <option key={f.id} value={f.id}>{f.nome}{f.codice ? ` (${f.codice})` : ''}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}
