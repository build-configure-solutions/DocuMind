import { useState, useRef, useEffect, useCallback } from 'react';
import { useUIStore } from '../../stores/uiStore.js';
import { useLocation, useParams } from 'react-router-dom';
import { BookOpen, X, Send, ChevronDown, Loader2, HelpCircle, MessageSquare, RotateCcw } from 'lucide-react';
import { api } from '../../api/client.js';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PANEL_WIDTH = 380;

/** Map of route path fragments → quick-suggestion questions */
const ROUTE_SUGGESTIONS = {
  documents: [
    'Come carico un documento?',
    'Quali formati sono supportati?',
    'Come cerco un documento già caricato?',
  ],
  processing: [
    'Cosa significa lo stato "In elaborazione"?',
    'Come funziona la pipeline OCR?',
    'Posso rielaborare un documento?',
  ],
  review: [
    'Come approvo o rifiuto un documento?',
    'Cosa succede dopo l\'approvazione?',
    'Posso lasciare un commento in revisione?',
  ],
  batch: [
    'Come creo un batch job?',
    'Dove trovo i risultati del batch?',
    'Come funziona il batch con Azure Blob?',
  ],
  assistant: [
    'Come interrogo l\'AI Assistant?',
    'Posso fare domande su più documenti?',
    'Come esporto le risposte dell\'assistente?',
  ],
  settings: [
    'Come configuro Azure Blob Storage?',
    'Come gestisco gli utenti?',
    'Come cambio il provider AI?',
  ],
  catalog: [
    'Come creo un dipartimento?',
    'Come associo un documento a un progetto?',
    'A cosa serve il catalogo?',
  ],
  compliance: [
    'Come funziona la retention policy?',
    'Cosa sono i tag di compliance?',
    'Come esporto il report di compliance?',
  ],
  help: [
    'Come uso il copilot?',
    'Posso cercare nel manuale?',
    'Come navigo tra le sezioni della guida?',
  ],
};

const DEFAULT_SUGGESTIONS = [
  'Come carico un documento?',
  'Come funziona l\'AI Assistant?',
  'Come creo un batch job?',
];

function getSuggestions(pathname) {
  const segments = pathname.split('/').filter(Boolean);
  // segments[0] = tenantSlug, segments[1] = route
  const route = segments[1] || '';
  for (const key of Object.keys(ROUTE_SUGGESTIONS)) {
    if (route.startsWith(key)) return ROUTE_SUGGESTIONS[key];
  }
  return DEFAULT_SUGGESTIONS;
}

function getPageLabel(pathname) {
  const segments = pathname.split('/').filter(Boolean);
  const route = segments[1] || '';
  const labels = {
    documents: 'Documenti',
    processing: 'Elaborazione',
    review: 'Revisione',
    batch: 'Batch',
    assistant: 'AI Assistant',
    settings: 'Impostazioni',
    catalog: 'Catalogo',
    compliance: 'Compliance',
    audit: 'Audit Log',
    help: 'Guida',
    search: 'Ricerca',
    costs: 'Costi',
    templates: 'Templates',
  };
  return labels[route] || 'Dashboard';
}

// ---------------------------------------------------------------------------
// ChatMessage
// ---------------------------------------------------------------------------

function ChatMessage({ msg }) {
  const isUser = msg.role === 'user';
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: isUser ? 'flex-end' : 'flex-start',
      marginBottom: 12,
    }}>
      <div style={{
        maxWidth: '88%',
        padding: '8px 12px',
        borderRadius: isUser ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
        background: isUser ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
        color: isUser ? '#fff' : 'var(--text-primary)',
        fontSize: '0.82rem',
        lineHeight: 1.55,
        wordBreak: 'break-word',
      }}>
        {isUser ? (
          msg.content
        ) : (
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              p: ({ children }) => <p style={{ margin: '0 0 6px 0' }}>{children}</p>,
              ul: ({ children }) => <ul style={{ margin: '4px 0', paddingLeft: 16 }}>{children}</ul>,
              ol: ({ children }) => <ol style={{ margin: '4px 0', paddingLeft: 16 }}>{children}</ol>,
              li: ({ children }) => <li style={{ marginBottom: 2 }}>{children}</li>,
              strong: ({ children }) => <strong style={{ color: 'var(--accent-primary)' }}>{children}</strong>,
              code: ({ children }) => <code style={{ background: 'var(--bg-primary)', padding: '1px 4px', borderRadius: 3, fontSize: '0.8em' }}>{children}</code>,
            }}
          >
            {msg.content}
          </ReactMarkdown>
        )}
      </div>
      {/* Relevant sections badges (assistant only) */}
      {!isUser && msg.relevantSections?.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4, maxWidth: '88%' }}>
          {msg.relevantSections.map(s => (
            <span key={s.id} style={{
              fontSize: '0.75rem',
              padding: '2px 6px',
              borderRadius: 4,
              background: 'var(--bg-secondary)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-primary)',
            }}>
              {s.title}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main widget
// ---------------------------------------------------------------------------

export default function HelpWidget() {
  // Stato condiviso: il pannello si apre dal pulsante "Guida" della barra superiore
  const open = useUIStore((st) => st.helpOpen);
  const setOpen = (v) => useUIStore.getState().setHelpOpen(typeof v === 'function' ? v(useUIStore.getState().helpOpen) : v);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const location = useLocation();

  const suggestions = getSuggestions(location.pathname);
  const pageLabel = getPageLabel(location.pathname);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  // Focus input when panel opens
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [open]);

  const sendMessage = useCallback(async (text) => {
    const question = (text || input).trim();
    if (!question || loading) return;

    setInput('');
    setError(null);

    const userMsg = { role: 'user', content: question };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const history = messages.slice(-10).map(m => ({ role: m.role, content: m.content }));
      const result = await api.askHelp(question, pageLabel, history);
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: result.answer,
        relevantSections: result.relevantSections || [],
      }]);
    } catch (err) {
      setError('Errore nella risposta. Riprova.');
    } finally {
      setLoading(false);
    }
  }, [input, loading, messages, pageLabel]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const clearChat = () => {
    setMessages([]);
    setError(null);
    setInput('');
  };

  // Don't render on login pages
  if (location.pathname.endsWith('/login') || location.pathname.startsWith('/superadmin')) {
    return null;
  }

  return (
    <>
      {/* ── Slide-in panel ── */}
      <div
        style={{
          position: 'fixed',
          bottom: 0,
          right: 0,
          width: PANEL_WIDTH,
          maxWidth: '100vw',
          height: open ? '520px' : 0,
          maxHeight: '80vh',
          background: 'var(--bg-secondary)',
          borderTop: '1px solid var(--border-primary)',
          borderLeft: '1px solid var(--border-primary)',
          borderTopLeftRadius: 4,
          boxShadow: open ? '0 -8px 32px rgba(0,0,0,0.25)' : 'none',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          transition: 'height 280ms cubic-bezier(0.4,0,0.2,1), box-shadow 280ms',
          zIndex: 1100,
        }}
        aria-hidden={!open}
      >
        {/* Panel header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          padding: '10px 14px',
          borderBottom: '1px solid var(--border-primary)',
          background: 'var(--bg-tertiary)',
          flexShrink: 0,
          gap: 8,
        }}>
          <MessageSquare size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
          <span style={{ fontWeight: 600, fontSize: '0.88rem', flex: 1, color: 'var(--text-primary)' }}>
            Copilot Guida
          </span>
          <span style={{
            fontSize: '0.75rem',
            padding: '2px 8px',
            background: 'var(--bg-primary)',
            color: 'var(--text-muted)',
            borderRadius: 4,
            border: '1px solid var(--border-primary)',
          }}>
            {pageLabel}
          </span>
          {messages.length > 0 && (
            <button
              onClick={clearChat}
              title="Nuova conversazione"
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', borderRadius: 4 }}
            >
              <RotateCcw size={14} />
            </button>
          )}
          <button
            onClick={() => setOpen(false)}
            title="Chiudi"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', borderRadius: 4 }}
          >
            <ChevronDown size={16} />
          </button>
        </div>

        {/* Messages area */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
        }}>
          {messages.length === 0 ? (
            /* Empty state: suggested questions */
            <div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 12, lineHeight: 1.5 }}>
                Ciao! Sono il tuo assistente per <strong style={{ color: 'var(--text-secondary)' }}>DocuMind AI</strong>.
                Fai una domanda oppure scegli un suggerimento:
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    onClick={() => sendMessage(s)}
                    style={{
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-primary)',
                      borderRadius: 4,
                      padding: '7px 12px',
                      textAlign: 'left',
                      fontSize: '0.82rem',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      transition: 'background 120ms, border-color 120ms',
                    }}
                    onMouseEnter={e => {
                      e.currentTarget.style.background = 'var(--bg-primary)';
                      e.currentTarget.style.borderColor = 'var(--accent-primary)';
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.background = 'var(--bg-tertiary)';
                      e.currentTarget.style.borderColor = 'var(--border-primary)';
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, i) => <ChatMessage key={i} msg={msg} />)
          )}

          {/* Typing indicator */}
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
              <div style={{
                padding: '8px 12px',
                borderRadius: '14px 14px 14px 4px',
                background: 'var(--bg-tertiary)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}>
                <Loader2 size={13} style={{ color: 'var(--accent-primary)', animation: 'spin 1s linear infinite' }} />
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Sto elaborando…</span>
              </div>
            </div>
          )}

          {error && (
            <div style={{
              padding: '6px 10px',
              background: 'rgba(196,49,75,0.1)',
              border: '1px solid rgba(196,49,75,0.3)',
              borderRadius: 4,
              fontSize: '0.82rem',
              color: 'var(--accent-red)',
              marginBottom: 8,
            }}>
              {error}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input area */}
        <div style={{
          padding: '10px 14px',
          borderTop: '1px solid var(--border-primary)',
          background: 'var(--bg-tertiary)',
          flexShrink: 0,
          display: 'flex',
          gap: 8,
          alignItems: 'flex-end',
        }}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Scrivi una domanda… (Invio per inviare)"
            disabled={loading}
            rows={1}
            style={{
              flex: 1,
              resize: 'none',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-primary)',
              borderRadius: 4,
              padding: '8px 10px',
              fontSize: '0.82rem',
              color: 'var(--text-primary)',
              outline: 'none',
              lineHeight: 1.5,
              maxHeight: 96,
              overflow: 'auto',
              fontFamily: 'inherit',
            }}
            onInput={e => {
              // Auto-grow
              e.target.style.height = 'auto';
              e.target.style.height = Math.min(e.target.scrollHeight, 96) + 'px';
            }}
          />
          <button
            onClick={() => sendMessage()}
            disabled={!input.trim() || loading}
            style={{
              background: input.trim() && !loading ? 'var(--accent-primary)' : 'var(--bg-primary)',
              border: '1px solid var(--border-primary)',
              borderRadius: 4,
              padding: '8px 10px',
              cursor: input.trim() && !loading ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 150ms',
              flexShrink: 0,
            }}
          >
            <Send size={15} style={{ color: input.trim() && !loading ? '#fff' : 'var(--text-muted)' }} />
          </button>
        </div>
      </div>


    </>
  );
}
