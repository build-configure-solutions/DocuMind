import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { Search, FileText, Calendar, Building2 } from 'lucide-react';

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const navigate = useNavigate();
  const { tenantSlug } = useParams();

  // Simple debounce
  const handleSearch = (e) => {
    setQuery(e.target.value);
    const val = e.target.value;
    setTimeout(() => {
      if (val === document.getElementById('search-input-page').value) {
        setDebouncedQuery(val);
      }
    }, 500);
  };

  const { data, isLoading } = useQuery({
    queryKey: ['documents', 1, { search: debouncedQuery }],
    queryFn: () => api.getDocuments({ page: 1, limit: 20, search: debouncedQuery }),
    enabled: debouncedQuery.length > 2,
  });

  const documents = data?.documents || [];

  return (
    <div>
      <div className="page-header">
        <h1>Ricerca Globale</h1>
        <p>Cerca all'interno dei testi e nei nomi dei documenti</p>
      </div>

      <div className="glass-card" style={{ padding: 'var(--space-xl)', marginBottom: 'var(--space-xl)', display: 'flex', alignItems: 'center' }}>
        <Search size={24} style={{ color: 'var(--accent-purple)', marginRight: 'var(--space-md)' }} />
        <input 
          id="search-input-page"
          className="form-input" 
          placeholder="Scrivi qui cosa vuoi cercare (minimo 3 caratteri)..." 
          value={query}
          onChange={handleSearch}
          style={{ fontSize: 'var(--font-size-lg)', padding: 'var(--space-md)', width: '100%', border: 'none', background: 'transparent' }} 
        />
      </div>

      {debouncedQuery.length > 2 && (
        <div className="content-grid two-cols">
          {isLoading ? (
            <div style={{ textAlign: 'center', width: '100%', gridColumn: '1 / -1' }}><div className="spinner lg" /></div>
          ) : documents.length > 0 ? (
            documents.map(doc => (
              <div 
                key={doc.id} 
                className="glass-card" 
                style={{ padding: 'var(--space-lg)', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}
                onClick={() => navigate(`/${tenantSlug}/processing/${doc.id}`)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                  <FileText size={18} style={{ color: 'var(--accent-cyan)' }} />
                  <span style={{ fontWeight: 600, fontSize: 'var(--font-size-md)' }}>{doc.originalName}</span>
                </div>
                {doc.finalCategory && <span className="badge badge-purple" style={{ alignSelf: 'flex-start' }}>{doc.finalCategory}</span>}
                <div style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)' }}>
                  {doc.rawText ? (doc.rawText.substring(0, 150) + '...') : 'Nessun testo estratto disponibile.'}
                </div>
                <div style={{ display: 'flex', gap: 'var(--space-md)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 'auto' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Calendar size={12}/> {new Date(doc.createdAt).toLocaleDateString()}</span>
                  {doc.ente && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Building2 size={12}/> {doc.ente.nome}</span>}
                </div>
              </div>
            ))
          ) : (
             <div className="empty-state" style={{ gridColumn: '1 / -1' }}>
              <h3>Nessun risultato</h3>
              <p>Non ho trovato documenti contenenti "{debouncedQuery}"</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
