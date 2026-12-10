import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuthStore } from '../stores/authStore.js';
import { Fingerprint, RefreshCw, Unlock, FileText } from 'lucide-react';
import { useState } from 'react';
import ForensicPanel, { ForensicStatusBadge } from '../components/ForensicPanel.jsx';

export default function ForensicPage() {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'ADMIN';
  const [expanded, setExpanded] = useState(null);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['forensic-anomalies'],
    queryFn: () => api.getForensicAnomalies(),
  });

  const override = useMutation({
    mutationFn: ({ id, reason }) => api.overrideForensic(id, reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['forensic-anomalies'] }),
  });

  const onOverride = (id) => {
    const reason = window.prompt('Motivazione dello sblocco (registrata nell’audit):', '');
    if (reason === null) return; // annullato
    override.mutate({ id, reason: reason.trim() });
  };

  const anomalies = data?.anomalies || [];

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1><Fingerprint size={22} style={{ verticalAlign: '-4px', marginRight: 8 }} />Analisi Forense</h1>
          <p>Coda anomalie forensi — documenti il cui controllo blocca l'avvio dell'analisi.</p>
        </div>
        <button className="btn btn-secondary" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} /> Aggiorna
        </button>
      </div>

      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-xl)' }}><div className="spinner" /></div>
      ) : anomalies.length === 0 ? (
        <div className="empty-state" style={{ padding: 'var(--space-xl)' }}>
          <div className="empty-icon"><Fingerprint size={40} /></div>
          <h3>Nessuna anomalia forense</h3>
          <p>Tutti i documenti analizzati risultano integri o non presentano blocchi.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          {anomalies.map((doc) => (
            <div key={doc.id} className="glass-card" style={{ padding: 'var(--space-md)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', cursor: 'pointer' }}
                   onClick={() => setExpanded(expanded === doc.id ? null : doc.id)}>
                <FileText size={16} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                <span style={{ fontWeight: 600, fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {doc.originalName}
                </span>
                <ForensicStatusBadge status={doc.forensicStatus} />
                {doc.finalCategory && <span className="badge badge-purple" style={{ fontSize: '0.72rem' }}>{doc.finalCategory}</span>}
                <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                  {new Date(doc.createdAt).toLocaleDateString('it-IT')}
                </span>
              </div>

              {expanded === doc.id && (
                <div style={{ marginTop: 'var(--space-md)', borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-md)' }}>
                  <ForensicPanel forensicStatus={doc.forensicStatus} forensicReport={doc.forensicReport} source={doc.source} docId={doc.id} />
                  {isAdmin && doc.forensicStatus !== 'PENDING' && (
                    <div style={{ marginTop: 'var(--space-md)', display: 'flex', justifyContent: 'flex-end' }}>
                      <button className="btn btn-sm btn-secondary" onClick={() => onOverride(doc.id)} disabled={override.isPending}>
                        <Unlock size={13} /> Sblocca analisi (override)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
