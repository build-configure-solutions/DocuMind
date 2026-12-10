/**
 * AuditPage.jsx — Sprint 2.2
 *
 * Visualizza il registro immutabile degli eventi di audit.
 * Accessibile a ADMIN e AUDITOR.
 */

import { ClipboardList } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';

// ── Costanti ──────────────────────────────────────────────────────────────────

const SECURITY_ACTIONS = new Set([
  'DELETE_USER', 'CHANGE_ROLE', 'FORCE_EXPIRE_PASSWORD', 'RESET_PASSWORD',
  'EXPORT_DATA', 'CHANGE_PERMISSION',
]);

const ACTION_LABELS = {
  CREATE_DOCUMENT:       'Crea Documento',
  DELETE_DOCUMENT:       'Elimina Documento',
  RESTORE_DOCUMENT:      'Ripristina',
  CREATE_USER:           'Crea Utente',
  DELETE_USER:           'Elimina Utente',
  CHANGE_ROLE:           'Cambio Ruolo',
  FORCE_EXPIRE_PASSWORD: 'Scad. Password',
  RESET_PASSWORD:        'Reset Password',
  CREATE_TEMPLATE:       'Crea Template',
  UPDATE_TEMPLATE:       'Modifica Template',
  DELETE_TEMPLATE:       'Elimina Template',
  UPDATE_SETTINGS:       'Modifica Settings',
  CHANGE_PERMISSION:     'Cambio Permesso',
  EXPORT_DATA:           'Export GDPR',
  VIEW_AUDIT_LOG:        'Visualizza Audit',
};

const RESOURCE_TYPES = ['Document', 'User', 'DocumentTemplate', 'BatchJob', 'AuditLog', 'Settings'];

// ── Helpers ───────────────────────────────────────────────────────────────────

function getSeverityClass(action) {
  if (['DELETE_USER', 'CHANGE_ROLE', 'CHANGE_PERMISSION'].includes(action)) return 'badge badge-error';
  if (['FORCE_EXPIRE_PASSWORD', 'RESET_PASSWORD', 'EXPORT_DATA'].includes(action)) return 'badge badge-warning';
  if (['DELETE_DOCUMENT', 'DELETE_TEMPLATE'].includes(action)) return 'badge badge-secondary';
  return 'badge badge-ghost';
}

function formatDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('it-IT', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

// ── Componente principale ─────────────────────────────────────────────────────

export default function AuditPage() {
  const [filters, setFilters] = useState({
    action: '',
    resourceType: '',
    actorId: '',
    dateFrom: '',
    dateTo: '',
  });
  const [page, setPage] = useState(1);
  const LIMIT = 30;

  const { data, isLoading, error } = useQuery({
    queryKey: ['audit-logs', filters, page],
    queryFn: () => api.getAuditLogs({
      page,
      limit: LIMIT,
      ...(filters.action       && { action: filters.action }),
      ...(filters.resourceType && { resourceType: filters.resourceType }),
      ...(filters.actorId      && { actorId: filters.actorId }),
      ...(filters.dateFrom     && { dateFrom: filters.dateFrom }),
      ...(filters.dateTo       && { dateTo: filters.dateTo }),
    }),
    staleTime: 30_000,
  });

  // Azioni disponibili per il filtro
  const { data: availableActions } = useQuery({
    queryKey: ['audit-actions'],
    queryFn: () => api.getAuditActions(),
    staleTime: Infinity,
  });

  function handleFilterChange(key, value) {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(1);
  }

  function handleReset() {
    setFilters({ action: '', resourceType: '', actorId: '', dateFrom: '', dateTo: '' });
    setPage(1);
  }

  function handleExportCSV() {
    const params = { export: 'csv' };
    if (filters.action)       params.action = filters.action;
    if (filters.resourceType) params.resourceType = filters.resourceType;
    if (filters.actorId)      params.actorId = filters.actorId;
    if (filters.dateFrom)     params.dateFrom = filters.dateFrom;
    if (filters.dateTo)       params.dateTo = filters.dateTo;

    // Download via fetch + blob (l'Authorization header non è supportato da un
    // anchor nativo); URL e header passano dal client API → stesso same-origin
    // del resto dell'app, funziona anche da client non-localhost (LAN/proxy)
    api.exportAuditCsv(params)
      .then(blob => {
        const href = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = href;
        a.download = `audit-log-${Date.now()}.csv`;
        a.click();
        URL.revokeObjectURL(href);
      })
      .catch(console.error);
  }

  const logs = data?.logs || [];
  const pagination = data?.pagination;
  const totalPages = pagination?.totalPages || 1;

  return (
    <div className="page-container" style={{ maxWidth: '1400px' }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 'var(--space-xl)' }}>
        <div>
          <h1 className="page-title">
            
            Audit Log
          </h1>
          <p className="page-subtitle">
            Registro immutabile di tutti gli eventi sensibili del sistema
          </p>
        </div>
        <button
          className="btn btn-secondary"
          onClick={handleExportCSV}
          id="audit-export-csv-btn"
          title="Esporta log visibili in formato CSV"
        >
          ⬇ Export CSV
        </button>
      </div>

      {/* Filtri */}
      <div className="card" style={{ marginBottom: 'var(--space-lg)', padding: 'var(--space-lg)' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: 'var(--space-md)',
          alignItems: 'end',
        }}>
          {/* Azione */}
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Azione</label>
            <select
              className="form-select"
              value={filters.action}
              onChange={e => handleFilterChange('action', e.target.value)}
              id="audit-filter-action"
            >
              <option value="">Tutte</option>
              {(availableActions || []).map(a => (
                <option key={a} value={a}>{ACTION_LABELS[a] || a}</option>
              ))}
            </select>
          </div>

          {/* Tipo risorsa */}
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Tipo risorsa</label>
            <select
              className="form-select"
              value={filters.resourceType}
              onChange={e => handleFilterChange('resourceType', e.target.value)}
              id="audit-filter-resource"
            >
              <option value="">Tutti</option>
              {RESOURCE_TYPES.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>

          {/* Data da */}
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Da</label>
            <input
              type="date"
              className="form-input"
              value={filters.dateFrom}
              onChange={e => handleFilterChange('dateFrom', e.target.value)}
              id="audit-filter-date-from"
            />
          </div>

          {/* Data a */}
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">A</label>
            <input
              type="date"
              className="form-input"
              value={filters.dateTo}
              onChange={e => handleFilterChange('dateTo', e.target.value)}
              id="audit-filter-date-to"
            />
          </div>

          {/* Pulsante reset */}
          <button
            className="btn btn-ghost"
            onClick={handleReset}
            id="audit-filter-reset-btn"
            style={{ alignSelf: 'end' }}
          >
            ✕ Reset
          </button>
        </div>
      </div>

      {/* Statistiche rapide */}
      {data && (
        <div style={{
          display: 'flex',
          gap: 'var(--space-md)',
          marginBottom: 'var(--space-lg)',
          flexWrap: 'wrap',
        }}>
          <div className="stat-card" style={{ flex: '1', minWidth: '140px' }}>
            <div className="stat-value">{pagination?.total?.toLocaleString('it-IT') || 0}</div>
            <div className="stat-label">Log totali</div>
          </div>
          <div className="stat-card" style={{ flex: '1', minWidth: '140px' }}>
            <div className="stat-value" style={{ color: 'var(--color-error)' }}>
              {logs.filter(l => SECURITY_ACTIONS.has(l.action)).length}
            </div>
            <div className="stat-label">Eventi sicurezza (pagina)</div>
          </div>
          <div className="stat-card" style={{ flex: '1', minWidth: '140px' }}>
            <div className="stat-value">{pagination?.totalPages || 1}</div>
            <div className="stat-label">Pagine</div>
          </div>
        </div>
      )}

      {/* Tabella */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {isLoading ? (
          <div style={{ padding: 'var(--space-3xl)', textAlign: 'center' }}>
            <div className="spinner lg" />
            <p style={{ marginTop: 'var(--space-md)', color: 'var(--text-muted)' }}>Caricamento log…</p>
          </div>
        ) : error ? (
          <div style={{ padding: 'var(--space-xl)', textAlign: 'center', color: 'var(--color-error)' }}>
            Errore nel caricamento: {error.message}
          </div>
        ) : logs.length === 0 ? (
          <div style={{ padding: 'var(--space-3xl)', textAlign: 'center', color: 'var(--text-muted)' }}>
            <div style={{ marginBottom: 'var(--space-md)', color: 'var(--text-tertiary)' }}><ClipboardList size={36} strokeWidth={1.5} /></div>
            <p>Nessun evento trovato con i filtri selezionati.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Attore</th>
                  <th>Ruolo</th>
                  <th>Azione</th>
                  <th>Risorsa</th>
                  <th>ID Risorsa</th>
                  <th>IP</th>
                  <th>Dettagli</th>
                </tr>
              </thead>
              <tbody>
                {logs.map(log => (
                  <tr key={log.id} style={{
                    background: SECURITY_ACTIONS.has(log.action)
                      ? 'rgba(var(--color-error-rgb, 239,68,68), 0.04)'
                      : undefined,
                  }}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {formatDate(log.timestamp)}
                    </td>
                    <td>
                      {log.actor
                        ? <span title={log.actor.displayName}>{log.actor.username}</span>
                        : <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>sistema</span>}
                    </td>
                    <td>
                      {log.actorRole
                        ? <span className="badge badge-ghost" style={{ fontSize: '0.78rem' }}>{log.actorRole}</span>
                        : '—'}
                    </td>
                    <td>
                      <span className={getSeverityClass(log.action)}>
                        {ACTION_LABELS[log.action] || log.action}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.85rem' }}>{log.resourceType}</td>
                    <td>
                      <code style={{
                        fontSize: '0.8rem',
                        color: 'var(--text-muted)',
                        background: 'var(--bg-tertiary)',
                        padding: '2px 5px',
                        borderRadius: '4px',
                      }}>
                        {log.resourceId?.slice(0, 8)}…
                      </code>
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {log.ipAddress || '—'}
                    </td>
                    <td>
                      {(log.oldValue || log.newValue) && (
                        <AuditDiff old={log.oldValue} next={log.newValue} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Paginazione */}
      {totalPages > 1 && (
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 'var(--space-md)',
          marginTop: 'var(--space-lg)',
        }}>
          <button
            className="btn btn-ghost"
            disabled={page <= 1}
            onClick={() => setPage(p => p - 1)}
            id="audit-prev-page-btn"
          >
            ← Precedente
          </button>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            Pagina <strong>{page}</strong> di <strong>{totalPages}</strong>
            {pagination?.total && ` · ${pagination.total.toLocaleString('it-IT')} eventi`}
          </span>
          <button
            className="btn btn-ghost"
            disabled={page >= totalPages}
            onClick={() => setPage(p => p + 1)}
            id="audit-next-page-btn"
          >
            Successiva →
          </button>
        </div>
      )}

      {/* Nota immutabilità */}
      <div style={{
        marginTop: 'var(--space-xl)',
        padding: 'var(--space-md) var(--space-lg)',
        background: 'rgba(var(--color-info-rgb, 59,130,246), 0.08)',
        border: '1px solid rgba(var(--color-info-rgb, 59,130,246), 0.2)',
        borderRadius: 'var(--radius-md)',
        fontSize: '0.85rem',
        color: 'var(--text-secondary)',
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-sm)',
      }}>
        <span>
          Questo registro è <strong>immutabile</strong>: nessun record può essere modificato o eliminato.
          L'integrità è garantita da un trigger PostgreSQL a livello database.
        </span>
      </div>
    </div>
  );
}

// ── Sub-componente: diff compatto old/new ────────────────────────────────────

function AuditDiff({ old: oldVal, next: newVal }) {
  const [open, setOpen] = useState(false);

  return (
    <div style={{ position: 'relative' }}>
      <button
        className="btn btn-ghost"
        style={{ padding: '2px 8px', fontSize: '0.8rem' }}
        onClick={() => setOpen(o => !o)}
        title="Visualizza snapshot prima/dopo"
      >
        {open ? '▲' : '▼'} diff
      </button>
      {open && (
        <div style={{
          position: 'absolute',
          right: 0,
          top: '100%',
          zIndex: 100,
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-md)',
          padding: 'var(--space-md)',
          minWidth: '280px',
          maxWidth: '400px',
          boxShadow: 'var(--shadow-lg)',
        }}>
          {oldVal && (
            <div style={{ marginBottom: 'var(--space-sm)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '4px' }}>PRIMA</div>
              <pre style={{
                margin: 0, fontSize: '0.8rem',
                color: 'var(--color-error)',
                background: 'rgba(196,49,75,0.08)',
                padding: 'var(--space-sm)',
                borderRadius: 'var(--radius-sm)',
                overflowX: 'auto',
                maxHeight: '120px',
              }}>
                {JSON.stringify(oldVal, null, 2)}
              </pre>
            </div>
          )}
          {newVal && (
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '4px' }}>DOPO</div>
              <pre style={{
                margin: 0, fontSize: '0.8rem',
                color: 'var(--color-success)',
                background: 'rgba(34,197,94,0.08)',
                padding: 'var(--space-sm)',
                borderRadius: 'var(--radius-sm)',
                overflowX: 'auto',
                maxHeight: '120px',
              }}>
                {JSON.stringify(newVal, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
