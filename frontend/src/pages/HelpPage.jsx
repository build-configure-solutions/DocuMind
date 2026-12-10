import { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '../api/client.js';
import {
  BookOpen, Search, MessageSquare, Send, ChevronRight,
  Loader2, Bot, User, X, RefreshCw, Sparkles,
} from 'lucide-react';

/* ─── Suggested questions per page ─────────────────────────── */
const PAGE_SUGGESTIONS = {
  BatchPage:      ['Come si crea un batch job?', 'Come configuro Azure Blob per il batch?', 'Dove trovo i file JSON di output?'],
  DocumentsPage:  ['Come carico un documento?', 'Cosa significa lo stato FAILED?', 'Come filtro per dipartimento?'],
  ProcessingPage: ['Come funziona la pipeline di elaborazione?', 'Posso correggere i campi estratti?', 'Quando approvare un documento?'],
  ReviewPage:     ['Come approvo un documento?', 'Come correggo la categoria?', 'Cosa sono le anomalie batch?'],
  AssistantPage:  ['Che domande posso fare all\'AI Assistant?', 'Come funziona la ricerca semantica?', 'Come interrogo l\'ultimo documento?'],
  SettingsPage:   ['Come configuro Azure Blob Storage?', 'Come aggiungo un nuovo utente?', 'Come genero un\'API Key?'],
  default:        ['Come carico documenti?', 'Come funziona l\'elaborazione batch?', 'Come uso l\'AI Assistant?'],
};

/* ─── Single chat message ───────────────────────────────────── */
function ChatMessage({ msg }) {
  const isUser = msg.role === 'user';
  return (
    <div style={{
      display: 'flex', gap: 10, alignItems: 'flex-start',
      flexDirection: isUser ? 'row-reverse' : 'row',
      marginBottom: 'var(--space-md)',
    }}>
      <div style={{
        width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
        background: isUser ? 'var(--accent-purple)' : 'rgba(0,102,204,0.2)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {isUser
          ? <User size={14} style={{ color: '#fff' }} />
          : <Bot size={14} style={{ color: 'var(--accent-cyan)' }} />}
      </div>
      <div style={{
        maxWidth: '80%',
        padding: '8px 12px',
        borderRadius: isUser ? '12px 12px 2px 12px' : '12px 12px 12px 2px',
        background: isUser ? 'rgba(0,102,204,0.15)' : 'rgba(255,255,255,0.05)',
        border: `1px solid ${isUser ? 'rgba(0,102,204,0.2)' : 'var(--border-secondary)'}`,
        fontSize: 'var(--font-size-sm)',
        lineHeight: 1.6,
      }}>
        {isUser ? (
          <span style={{ color: 'var(--text-primary)' }}>{msg.content}</span>
        ) : (
          <div className="markdown-help" style={{ color: 'var(--text-secondary)' }}>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
          </div>
        )}
        {msg.sections?.length > 0 && (
          <div style={{ marginTop: 8, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {msg.sections.map(s => (
              <span key={s.id} style={{
                fontSize: '0.75rem', padding: '2px 6px',
                borderRadius: 'var(--radius-full)',
                background: 'rgba(0,102,204,0.1)',
                color: 'var(--accent-cyan)', cursor: 'default',
              }}>{s.title}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Copilot panel ─────────────────────────────────────────── */
function CopilotPanel({ currentSection }) {
  const [messages, setMessages] = useState([
    { role: 'assistant', content: 'Ciao! Sono il Copilot di DocuMind AI Chiedimi come usare qualsiasi funzionalità.' }
  ]);
  const [input, setInput] = useState('');
  const bottomRef = useRef(null);

  const pageName = currentSection?.id
    ? currentSection.id.replace(/^\d+-/, '') + 'Page'
    : 'default';
  const suggestions = PAGE_SUGGESTIONS[pageName] || PAGE_SUGGESTIONS.default;

  const askMutation = useMutation({
    mutationFn: ({ question }) => api.askHelp(
      question,
      currentSection?.title || '',
      messages.filter(m => m.role !== 'system').slice(-8),
    ),
    onSuccess: (data, { question }) => {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: data.answer,
          sections: data.relevantSections || [],
        },
      ]);
    },
    onError: (err) => {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `Errore: ${err.message}`,
      }]);
    },
  });

  const send = (text) => {
    const q = (text || input).trim();
    if (!q || askMutation.isPending) return;
    setMessages(prev => [...prev, { role: 'user', content: q }]);
    setInput('');
    askMutation.mutate({ question: q });
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, askMutation.isPending]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <div style={{
        padding: '12px 16px',
        borderBottom: '1px solid var(--border-secondary)',
        display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <Sparkles size={16} style={{ color: 'var(--accent-cyan)' }} />
        <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>Copilot</span>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginLeft: 'auto' }}>
          Powered by DocuMind AI
        </span>
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px' }}>
        {messages.map((m, i) => <ChatMessage key={i} msg={m} />)}
        {askMutation.isPending && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>
            <Loader2 size={14} className="spin" />
            Il copilot sta elaborando...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Suggested questions */}
      {messages.length <= 1 && (
        <div style={{ padding: '0 16px 8px' }}>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginBottom: 6 }}>
            Domande suggerite:
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {suggestions.map((s, i) => (
              <button key={i}
                onClick={() => send(s)}
                style={{
                  background: 'rgba(0,102,204,0.05)',
                  border: '1px solid rgba(0,102,204,0.15)',
                  borderRadius: 'var(--radius-sm)', padding: '5px 10px',
                  fontSize: '0.78rem', color: 'var(--text-secondary)',
                  cursor: 'pointer', textAlign: 'left',
                  transition: 'background 150ms',
                }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(0,102,204,0.12)'}
                onMouseLeave={e => e.currentTarget.style.background = 'rgba(0,102,204,0.05)'}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border-secondary)' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="form-input"
            style={{ flex: 1, fontSize: 'var(--font-size-xs)', padding: '6px 10px' }}
            placeholder="Chiedi come usare DocuMind..."
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
            disabled={askMutation.isPending}
          />
          <button
            className="btn btn-primary"
            style={{ padding: '6px 10px', minWidth: 'auto' }}
            onClick={() => send()}
            disabled={!input.trim() || askMutation.isPending}
          >
            <Send size={14} />
          </button>
        </div>
        <button
          onClick={() => setMessages([{ role: 'assistant', content: 'Ciao! Sono il Copilot di DocuMind AI Chiedimi come usare qualsiasi funzionalità.' }])}
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: 4, padding: 0 }}
        >
          <RefreshCw size={10} style={{ marginRight: 4 }} />
          Nuova conversazione
        </button>
      </div>
    </div>
  );
}

/* ─── Main HelpPage ─────────────────────────────────────────── */
export default function HelpPage() {
  const [selectedId, setSelectedId] = useState('introduzione');
  const [search, setSearch] = useState('');
  const [copilotOpen, setCopilotOpen] = useState(true);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['help-sections'],
    queryFn: async () => {
      const result = await api.getHelpSections();
      console.log('[HelpPage] sections fetched:', result?.sections?.length, result?.sections?.[0]?.title);
      return result;
    },
    staleTime: 0,      // always fetch fresh — avoids stale-cache "0 sections" after backend changes
    gcTime: 0,         // don't keep empty results in memory across navigations
    retry: 1,
  });

  const sections = data?.sections || [];
  console.log('[HelpPage] render — sections:', sections.length, 'isLoading:', isLoading, 'isError:', isError, error?.message);

  // Group sections by category
  const grouped = sections.reduce((acc, s) => {
    if (!acc[s.section]) acc[s.section] = [];
    acc[s.section].push(s);
    return acc;
  }, {});

  // Filter by search
  const filtered = search.trim()
    ? sections.filter(s =>
        s.title.toLowerCase().includes(search.toLowerCase()) ||
        s.body.toLowerCase().includes(search.toLowerCase()) ||
        s.keywords.some(k => k.toLowerCase().includes(search.toLowerCase()))
      )
    : null;

  const currentSection = sections.find(s => s.id === selectedId);
  // When searching, auto-select first result
  const displaySection = filtered
    ? (filtered.find(s => s.id === selectedId) || filtered[0])
    : currentSection;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - var(--header-height, 60px) - 48px)' }}>
      {/* Page header */}
      <div className="page-header" style={{ marginBottom: 'var(--space-lg)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <BookOpen size={24} style={{ color: 'var(--accent-purple)' }} />
              Guida e Supporto
            </h1>
            <p>Manuale utente e Copilot AI integrato</p>
          </div>
          <button
            className={`btn ${copilotOpen ? 'btn-secondary' : 'btn-primary'}`}
            onClick={() => setCopilotOpen(o => !o)}
            style={{ display: 'flex', alignItems: 'center', gap: 8 }}
          >
            <Sparkles size={16} />
            {copilotOpen ? 'Nascondi Copilot' : 'Apri Copilot'}
          </button>
        </div>
      </div>

      {/* Body: TOC + Content + Copilot */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: copilotOpen ? '220px 1fr 360px' : '220px 1fr',
        gap: 'var(--space-lg)',
        flex: 1,
        minHeight: 0,
      }}>
        {/* ── TOC sidebar ── */}
        <div className="glass-card" style={{ padding: 'var(--space-md)', overflowY: 'auto' }}>
          {/* Search */}
          <div style={{ position: 'relative', marginBottom: 'var(--space-md)' }}>
            <Search size={13} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              className="form-input"
              style={{ paddingLeft: 28, fontSize: 'var(--font-size-xs)', padding: '6px 8px 6px 28px' }}
              placeholder="Cerca nel manuale..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          {/* TOC */}
          {isLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-lg)' }}>
              <Loader2 size={18} className="spin" style={{ color: 'var(--text-tertiary)' }} />
            </div>
          ) : isError ? (
            <div style={{ padding: 8, fontSize: '0.78rem', color: 'var(--accent-red)', background: 'rgba(248,113,113,0.1)', borderRadius: 4 }}>
              Errore caricamento manuale:<br />{error?.message || 'sconosciuto'}
            </div>
          ) : search.trim() ? (
            /* Search results */
            <div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginBottom: 8 }}>
                {filtered?.length || 0} risultati
              </p>
              {(filtered || []).map(s => (
                <button key={s.id}
                  onClick={() => { setSelectedId(s.id); setSearch(''); }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6, width: '100%',
                    padding: '6px 8px', borderRadius: 'var(--radius-sm)',
                    background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left',
                    color: 'var(--accent-purple)', fontSize: 'var(--font-size-xs)',
                  }}
                >
                  <ChevronRight size={11} /> {s.title}
                </button>
              ))}
            </div>
          ) : (
            /* Full TOC grouped by section */
            Object.entries(grouped).map(([groupName, items]) => (
              <div key={groupName} style={{ marginBottom: 'var(--space-md)' }}>
                <p style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4, padding: '0 8px' }}>
                  {groupName}
                </p>
                {items.map(s => (
                  <button key={s.id}
                    onClick={() => setSelectedId(s.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6, width: '100%',
                      padding: '6px 8px', borderRadius: 'var(--radius-sm)',
                      background: selectedId === s.id ? 'rgba(0,102,204,0.12)' : 'none',
                      border: 'none', cursor: 'pointer', textAlign: 'left',
                      color: selectedId === s.id ? 'var(--accent-purple)' : 'var(--text-secondary)',
                      fontSize: 'var(--font-size-xs)', fontWeight: selectedId === s.id ? 600 : 400,
                      transition: 'background 120ms',
                    }}
                  >
                    <ChevronRight size={11} style={{ opacity: selectedId === s.id ? 1 : 0.4 }} />
                    {s.title}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>

        {/* ── Content area ── */}
        <div className="glass-card" style={{ padding: 'var(--space-xl) calc(var(--space-xl) * 1.5)', overflowY: 'auto' }}>
          {isLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
              <Loader2 size={24} className="spin" style={{ color: 'var(--text-tertiary)' }} />
            </div>
          ) : displaySection ? (
            <div className="markdown-help help-content">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {displaySection.body}
              </ReactMarkdown>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-tertiary)' }}>
              <BookOpen size={48} style={{ opacity: 0.3, marginBottom: 'var(--space-md)' }} />
              <p>Seleziona una sezione dal menu a sinistra</p>
            </div>
          )}
        </div>

        {/* ── Copilot panel ── */}
        {copilotOpen && (
          <div className="glass-card" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <CopilotPanel currentSection={displaySection} />
          </div>
        )}
      </div>
    </div>
  );
}
