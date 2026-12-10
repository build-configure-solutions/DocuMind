import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useUIStore } from '../stores/uiStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { Trash2, RotateCcw } from 'lucide-react';

/**
 * CestinoPage — Cestino documenti (redesign 4.0, Fase 5).
 * Soft-delete: USER vede/ripristina i propri; ADMIN ripristina o elimina DEFINITIVAMENTE (hard).
 * Enforcement è server-side; qui l'UI è solo cosmetica.
 */
export default function CestinoPage() {
  const showToast = useUIStore(s => s.showToast);
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({ queryKey: ['trash'], queryFn: () => api.getTrash() });
  const docs = data?.documents || [];

  const invalidate = () => {
    // #5: aggiorna subito tutti i contatori (banco, cestino, albero catalogo, code)
    ['trash', 'documents', 'catalog-tree', 'queue-counts', 'dashboard'].forEach(k =>
      queryClient.invalidateQueries({ queryKey: [k] }));
  };

  const restoreMut = useMutation({
    mutationFn: (id) => api.restoreDocument(id),
    onSuccess: () => { invalidate(); showToast('Documento ripristinato', 'success'); },
    onError: () => showToast('Errore nel ripristino', 'error'),
  });
  const purgeMut = useMutation({
    mutationFn: (id) => api.purgeDocument(id),
    onSuccess: () => { invalidate(); showToast('Eliminato definitivamente', 'success'); },
    onError: () => showToast('Errore nell\'eliminazione', 'error'),
  });
  const emptyMut = useMutation({
    mutationFn: () => api.emptyTrash(),
    onSuccess: (r) => { invalidate(); showToast(`Cestino svuotato (${r?.count ?? 0})`, 'success'); },
    onError: () => showToast('Errore nello svuotamento', 'error'),
  });

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-md)', flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Trash2 size={26} style={{ color: 'var(--accent-red)' }} /> Cestino
            </h1>
            <p>{isAdmin
              ? 'Documenti eliminati (soft-delete). Puoi ripristinarli o eliminarli definitivamente.'
              : 'I tuoi documenti eliminati. Puoi ripristinarli finché restano nel cestino.'}</p>
          </div>
          {isAdmin && docs.length > 0 && (
            <button className="btn btn-secondary" style={{ color: 'var(--accent-red)', display: 'flex', alignItems: 'center', gap: 6 }}
              onClick={() => { if (window.confirm('Svuotare il cestino? Tutti i documenti verranno eliminati DEFINITIVAMENTE. L\'azione è irreversibile.')) emptyMut.mutate(); }}
              disabled={emptyMut.isPending}>
              <Trash2 size={14} /> Svuota cestino
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div style={{ textAlign: 'center', padding: 'var(--space-3xl)' }}><div className="spinner lg" /></div>
      ) : docs.length === 0 ? (
        <div className="empty-state" style={{ padding: 'var(--space-3xl)', textAlign: 'center' }}>
          <div className="empty-icon"><Trash2 size={36} strokeWidth={1.5} /></div>
          <h3>Il cestino è vuoto</h3>
          <p>I documenti eliminati compaiono qui e restano ripristinabili.</p>
        </div>
      ) : (
        <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="data-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Tipologia</th>
                <th>Stato</th>
                <th>Eliminato il</th>
                <th style={{ textAlign: 'right' }}>Azioni</th>
              </tr>
            </thead>
            <tbody>
              {docs.map(d => (
                <tr key={d.id}>
                  <td style={{ maxWidth: 340, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.originalName}</td>
                  <td>{d.finalCategory ? <span className="badge badge-purple">{d.finalCategory}</span> : '—'}</td>
                  <td style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>{d.status}</td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>{d.deletedAt ? new Date(d.deletedAt).toLocaleString() : '—'}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-sm btn-secondary" onClick={() => restoreMut.mutate(d.id)} disabled={restoreMut.isPending}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <RotateCcw size={13} /> Ripristina
                    </button>
                    {isAdmin && (
                      <button className="btn btn-sm btn-secondary" style={{ marginLeft: 6, color: 'var(--accent-red)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        onClick={() => { if (window.confirm('Eliminare DEFINITIVAMENTE questo documento? L\'azione è irreversibile.')) purgeMut.mutate(d.id); }}
                        disabled={purgeMut.isPending}>
                        <Trash2 size={13} /> Elimina definitivo
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
