import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client.js';
import { useUIStore } from '../../stores/uiStore.js';
import { Download, RefreshCw, X } from 'lucide-react';

/**
 * OllamaModels — gestione modelli Ollama, resa DENTRO il provider card esistente (LLM Provider).
 * Avvio container GUIDATO (no Docker socket): se non raggiungibile mostra il comando; il download
 * dei modelli passa dalla HTTP API di Ollama (proxy backend) con progresso via polling.
 */
const SUGGESTED = ['llama3:8b', 'llama3.1:8b', 'qwen2.5:7b', 'mistral:7b', 'phi3:mini', 'nomic-embed-text'];
const fmtSize = (b) => !b ? '' : (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB');

export default function OllamaModels() {
  const showToast = useUIStore(s => s.showToast);
  const qc = useQueryClient();
  const [pullName, setPullName] = useState('llama3:8b');

  const { data: status, refetch: refetchStatus, isFetching } = useQuery({
    queryKey: ['ollama-status'], queryFn: () => api.getOllamaStatus(), staleTime: 8000,
  });
  const reachable = !!status?.reachable;
  const models = status?.models || [];

  const { data: pull } = useQuery({
    queryKey: ['ollama-pull-status'], queryFn: () => api.getOllamaPullStatus(),
    refetchInterval: (q) => (q?.state?.data?.active ? 1500 : false),
  });
  const pulling = !!pull?.active;

  const handled = useRef(false);
  useEffect(() => {
    if (pull?.active) { handled.current = false; return; }
    if (pull?.done && !handled.current) {
      handled.current = true;
      refetchStatus();
      showToast(pull.error ? `Download fallito: ${pull.error}` : `Modello ${pull.name} pronto`, pull.error ? 'error' : 'success');
    }
  }, [pull?.active, pull?.done]); // eslint-disable-line react-hooks/exhaustive-deps

  const pullMut = useMutation({
    mutationFn: (name) => api.pullOllamaModel(name),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ollama-pull-status'] }),
    onError: (e) => showToast(e.message || 'Errore avvio download', 'error'),
  });

  const delMut = useMutation({
    mutationFn: (name) => api.deleteOllamaModel(name),
    onSuccess: (_r, name) => { showToast(`Modello ${name} eliminato`, 'success'); refetchStatus(); },
    onError: (e) => showToast(e.message || 'Errore eliminazione', 'error'),
  });

  return (
    <div style={{ marginTop: 'var(--space-md)', paddingTop: 'var(--space-md)', borderTop: '1px solid var(--border-secondary)' }}>
      <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <span>Modelli Ollama</span>
        <button className="btn btn-secondary" style={{ padding: '3px 8px', minWidth: 'auto', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}
          onClick={() => refetchStatus()} disabled={isFetching}>
          <RefreshCw size={12} /> Ricontrolla
        </button>
      </div>

      {!reachable ? (
        <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
          Container non avviato: per scaricare/gestire i modelli avvialo una tantum (con il project name del tuo stack) —
          <code style={{ display: 'block', padding: '6px 8px', background: 'var(--bg-input)', borderRadius: 4, marginTop: 4, fontSize: '0.75rem', wordBreak: 'break-all' }}>
            docker compose -f docker-compose.2.0.yml -p &lt;progetto&gt; --env-file .env --profile local-llm up -d ollama
          </code>
        </div>
      ) : (
        <>
          {models.length === 0 ? (
            <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', margin: '0 0 6px' }}>Nessun modello installato.</p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
              {models.map(m => (
                <span key={m.name} className="badge badge-purple" style={{ fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  {m.name}{m.size ? ` · ${fmtSize(m.size)}` : ''}
                  <span title="Elimina modello (libera spazio)" style={{ cursor: delMut.isPending ? 'wait' : 'pointer', display: 'inline-flex', opacity: 0.7 }}
                    onClick={() => { if (!delMut.isPending && window.confirm(`Eliminare il modello "${m.name}"? Libera spazio; per riusarlo dovrai riscaricarlo.`)) delMut.mutate(m.name); }}>
                    <X size={11} />
                  </span>
                </span>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <input className="form-input" list="ollama-models" value={pullName} disabled={pulling}
              onChange={e => setPullName(e.target.value)} placeholder="es. llama3:8b"
              style={{ flex: 1, minWidth: 160, fontSize: 'var(--font-size-xs)', padding: '5px 8px' }} />
            <datalist id="ollama-models">{SUGGESTED.map(s => <option key={s} value={s} />)}</datalist>
            <button className="btn btn-primary" style={{ padding: '5px 10px', minWidth: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 'var(--font-size-xs)' }}
              disabled={pulling || !pullName.trim()} onClick={() => pullMut.mutate(pullName.trim())}>
              <Download size={13} /> {pulling ? 'Scarico…' : 'Scarica'}
            </button>
          </div>
          {pull && (pull.active || pull.done) && (
            <div style={{ marginTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '0.75rem', color: 'var(--text-tertiary)', marginBottom: 3 }}>
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {pull.name} — {pull.error ? 'errore' : pull.status}
                </span>
                <span style={{ flexShrink: 0 }}>{pull.percent || 0}%</span>
              </div>
              <div style={{ height: 6, background: 'var(--bg-input)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${pull.percent || 0}%`, background: pull.error ? 'var(--accent-red)' : 'var(--accent-green)', transition: 'width 0.3s' }} />
              </div>
              {pull.error && (
                <div title={pull.error} style={{ marginTop: 5, fontSize: '0.75rem', color: 'var(--accent-red)', overflowWrap: 'anywhere', wordBreak: 'break-word', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {String(pull.error)}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
