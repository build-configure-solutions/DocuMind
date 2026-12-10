import { useState, useRef, useEffect } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuthStore } from '../stores/authStore.js';
import { Send, MessageSquare, Trash2, Plus, FileText, Copy, Check, Building2, Lock } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button 
      onClick={handleCopy} 
      title="Copia messaggio"
      style={{
        background: 'transparent', border: 'none', cursor: 'pointer', 
        color: copied ? 'var(--accent-green)' : 'currentColor',
        opacity: 0.6,
        padding: '4px', borderRadius: '4px',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 0.2s',
      }}
      onMouseEnter={(e) => e.currentTarget.style.opacity = '1'}
      onMouseLeave={(e) => e.currentTarget.style.opacity = '0.6'}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}


export default function AssistantPage() {
  const authUser = useAuthStore(s => s.user);
  const userRole = authUser?.role || 'USER';
  const isAdmin = userRole === 'ADMIN';
  const canFilterManually = userRole === 'ADMIN' || userRole === 'REVIEWER';
  const userDipartimentoId = authUser?.dipartimentoId;

  const [message, setMessage] = useState('');
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [dipartimentoId, setDipartimentoId] = useState('');
  const [progettoId, setProgettoId] = useState('');
  const messagesEndRef = useRef(null);

  const { data: dipartimenti = [] } = useQuery({
    queryKey: ['dipartimenti'],
    queryFn: () => api.getDipartimenti(),
    enabled: canFilterManually,
  });

  const { data: progetti = [] } = useQuery({
    queryKey: ['progetti', dipartimentoId],
    queryFn: () => api.getProgetti(dipartimentoId),
    enabled: !!dipartimentoId && canFilterManually,
  });

  const { data: sessions, refetch: refetchSessions } = useQuery({
    queryKey: ['chat-sessions'],
    queryFn: () => api.getSessions(),
  });

  const copyEntireChat = () => {
    if (messages.length === 0) return;
    const text = messages.map(m => `${m.role === 'user' ? 'Tu' : 'AI'}: ${m.content}`).join('\n\n');
    navigator.clipboard.writeText(text);
    alert('Intera chat copiata negli appunti!');
  };

  const sendMutation = useMutation({
    mutationFn: (data) => api.sendMessage(data),
    onSuccess: (result) => {
      setSessionId(result.sessionId);
      setMessages((prev) => [...prev, result.message]);
      refetchSessions();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (sid) => api.deleteSession(sid),
    onSuccess: (data, sid) => {
      if (sessionId === sid) {
        setSessionId(null);
        setMessages([]);
      }
      refetchSessions();
    }
  });

  const handleDeleteSession = (e, sid) => {
    e.stopPropagation();
    if (window.confirm("Sei sicuro di voler eliminare questa sessione?")) {
      deleteMutation.mutate(sid);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    if (!message.trim() || sendMutation.isPending) return;

    const userMsg = { id: Date.now(), role: 'user', content: message, createdAt: new Date() };
    setMessages((prev) => [...prev, userMsg]);
    sendMutation.mutate({ 
      message, 
      sessionId, 
      dipartimentoId: dipartimentoId || undefined, 
      progettoId: progettoId || undefined 
    });
    setMessage('');
  };

  const loadSession = async (sid) => {
    setSessionId(sid);
    try {
      const history = await api.getSessionHistory(sid);
      setMessages(history);
    } catch (e) {
      setMessages([]);
    }
  };

  const newSession = () => {
    setSessionId(null);
    setMessages([]);
  };

  const SUGGESTIONS = [
    'Quali documenti ho caricato di recente?',
    'Mostrami un riepilogo delle fatture elaborate',
    'Ci sono anomalie nei dati estratti?',
    'Confronta le fatture del mese corrente',
  ];

  return (
    <div>
      <div className="page-header">
        <h1>AI Assistant</h1>
        <p>Analizza i tuoi documenti con l'assistente intelligente (Tool Calling Abilitato)</p>
      </div>

      <div className="content-grid sidebar-layout" style={{ height: 'calc(100vh - 180px)' }}>
        {/* Chat Area */}
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* Messages */}
          <div className="chat-messages" style={{ flex: 1, overflow: 'auto', padding: 'var(--space-md)' }}>
            {messages.length === 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 'var(--space-lg)' }}>
                <div style={{ color: 'var(--text-tertiary)' }}><MessageSquare size={44} strokeWidth={1.5} /></div>
                <h3 style={{ color: 'var(--text-secondary)' }}>Come posso aiutarti?</h3>
                <p style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-sm)', textAlign: 'center', maxWidth: 400 }}>
                  Posso analizzare i tuoi documenti, trovare pattern, confrontare dati e rispondere a domande sul contenuto.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-sm)', justifyContent: 'center', maxWidth: 500 }}>
                  {SUGGESTIONS.map((s) => (
                    <button key={s} className="btn btn-sm btn-secondary"
                      onClick={() => { setMessage(s); }}
                      style={{ fontSize: 'var(--font-size-xs)' }}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div key={msg.id} className={`chat-message ${msg.role}`}>
                <div>
                  {msg.role === 'assistant' ? (
                    <div className="markdown-body" style={{ color: 'inherit' }}>
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {msg.content}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    msg.content
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start', marginTop: '6px' }}>
                  <CopyButton text={msg.content} />
                </div>
              </div>
            ))}

            {sendMutation.isPending && (
              <div className="chat-message assistant" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                <span style={{ color: 'var(--text-secondary)' }}>Ricezione risposta elaborata... (con o senza tool)</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="chat-input-area" style={{ padding: 'var(--space-md)', borderTop: '1px solid var(--border-color)' }}>
            <textarea
              style={{ width: '100%', boxSizing: 'border-box', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', resize: 'vertical', minHeight: '90px', fontFamily: 'inherit', display: 'block' }}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Chiedimi informazioni sui documenti (es. quali documenti sono in revisione?)"
              disabled={sendMutation.isPending}
              id="chat-input"
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-sm)' }}>
              <button className="btn btn-primary" onClick={handleSend}
                disabled={!message.trim() || sendMutation.isPending} id="chat-send"
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Send size={16} /> Invia
              </button>
            </div>
          </div>
        </div>

        {/* Sessions Sidebar */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)', overflow: 'auto' }}>
          
          <div style={{ marginBottom: 'var(--space-xl)' }}>
            <h3 style={{ marginBottom: 'var(--space-md)', fontSize: 'var(--font-size-md)' }}>Filtri Ricerca</h3>

            {canFilterManually ? (
              // ADMIN and REVIEWER see manual filter dropdowns
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
                <div>
                  <label className="form-label" style={{ fontSize: 'var(--font-size-xs)' }}>Dipartimento</label>
                  <select className="form-select" value={dipartimentoId} onChange={(e) => { setDipartimentoId(e.target.value); setProgettoId(''); }}>
                    <option value="">Tutti i dipartimenti</option>
                    {dipartimenti.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label" style={{ fontSize: 'var(--font-size-xs)' }}>Progetto</label>
                  <select className="form-select" value={progettoId} onChange={(e) => setProgettoId(e.target.value)} disabled={!dipartimentoId}>
                    <option value="">Tutti i progetti</option>
                    {progetti.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                  </select>
                </div>
                <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                  Restringe il contesto dell'AI in base ai documenti filtrati.
                </p>
              </div>
            ) : (
              // USER: scope is auto-applied by backend based on their department
              <div style={{ padding: 'var(--space-md)', borderRadius: 'var(--radius-sm)', background: 'rgba(0,128,85,0.06)', border: '1px solid rgba(0,128,85,0.2)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <Lock size={13} style={{ color: 'var(--accent-green)' }} />
                  <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--accent-green)' }}>Contesto automatico</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Building2 size={13} style={{ color: 'var(--text-tertiary)' }} />
                  <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
                    {userDipartimentoId ? 'Ricerca limitata al tuo Dipartimento assegnato.' : 'Ricerca limitata ai tuoi documenti personali.'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)' }}>
            <h3 style={{ fontSize: 'var(--font-size-md)' }}>Conversazioni</h3>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-sm" onClick={copyEntireChat} disabled={messages.length === 0} title="Copia chat corrente" style={{ padding: '0 8px', background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
                <Copy size={14} />
              </button>
              <button className="btn btn-sm btn-secondary" onClick={newSession} id="new-chat-btn">
                <Plus size={14} /> Nuova
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            {(sessions || []).map((s) => (
              <div key={s.sessionId}
                className="glass-card"
                onClick={() => loadSession(s.sessionId)}
                style={{
                  padding: 'var(--space-md)',
                  cursor: 'pointer',
                  border: sessionId === s.sessionId ? '1px solid var(--accent-purple)' : undefined,
                }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                      <MessageSquare size={14} style={{ color: 'var(--accent-purple)', flexShrink: 0 }} />
                      <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {s.firstMessage || 'Conversazione'}
                      </span>
                    </div>
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 2 }}>
                      {new Date(s.createdAt).toLocaleDateString('it-IT')}
                    </div>
                  </div>
                  <button 
                    className="btn btn-sm" 
                    style={{ padding: '4px', background: 'transparent', color: 'var(--text-tertiary)' }}
                    onClick={(e) => handleDeleteSession(e, s.sessionId)}
                    title="Elimina sessione">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
            {(!sessions || sessions.length === 0) && (
              <p style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-sm)', textAlign: 'center' }}>
                Nessuna conversazione
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
