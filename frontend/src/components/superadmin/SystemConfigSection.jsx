import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client.js';
import { useUIStore } from '../../stores/uiStore.js';
import { ChevronDown, ChevronRight, SlidersHorizontal, Sparkles, FileText, Server, Loader2, CheckCircle2, XCircle, Tags, Plus, Trash2 } from 'lucide-react';

/**
 * BL-001 — Configurazione runtime dei provider LLM / OCR / Blob dal pannello SuperAdmin.
 * I valori vengono salvati in SystemSettings e idratati in process.env lato backend
 * (nessun riavvio container). I secret sono mascronati in lettura (••••XXXX): lasciarli
 * invariati mantiene il valore esistente; digitarne uno nuovo lo sostituisce.
 */
const DOMAINS = [
  {
    domain: 'llm',
    title: 'Provider LLM',
    description: 'Claude / OpenAI / Azure',
    icon: Sparkles,
    fields: [
      { key: 'provider', label: 'Provider di default', type: 'select', options: ['claude', 'openai', 'ollama'] },
      { key: 'defaultModel', label: 'Modello di default', type: 'text', placeholder: 'es. claude-sonnet-4 / gpt-4o' },
      { key: 'promptCaching', label: 'Prompt caching Claude (cost-opt)', type: 'select', options: ['false', 'true'] },
      { key: 'anthropicKey', label: 'Anthropic API Key', type: 'secret' },
      { key: 'openaiKey', label: 'OpenAI API Key', type: 'secret' },
      { key: 'azureFoundryEndpoint', label: 'Azure AI Foundry — Endpoint', type: 'text' },
      { key: 'azureFoundryKey', label: 'Azure AI Foundry — Key', type: 'secret' },
      { key: 'azureOpenAIEndpoint', label: 'Azure OpenAI — Endpoint', type: 'text' },
      { key: 'azureOpenAIKey', label: 'Azure OpenAI — Key', type: 'secret' },
    ],
  },
  {
    domain: 'ocr',
    title: 'OCR — Azure Document Intelligence',
    description: 'Estrazione testo da documenti scansionati',
    icon: FileText,
    fields: [
      { key: 'azureDIEndpoint', label: 'Endpoint', type: 'text' },
      { key: 'azureDIKey', label: 'Key', type: 'secret' },
      { key: 'azureDIModel', label: 'Modello', type: 'text', placeholder: 'es. prebuilt-layout' },
    ],
  },
  {
    domain: 'blob',
    title: 'Azure Blob Storage',
    description: 'Storage documenti (opzionale)',
    icon: Server,
    fields: [
      { key: 'connectionString', label: 'Connection String', type: 'secret' },
      { key: 'containerName', label: 'Container', type: 'text', placeholder: 'documind-uploads' },
    ],
  },
];

function DomainCard({ spec, enabled }) {
  const showToast = useUIStore((s) => s.showToast);
  const queryClient = useQueryClient();
  const [form, setForm] = useState(null);
  const [testResult, setTestResult] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['superadmin', 'system-config', spec.domain],
    queryFn: () => api.getSystemConfig(spec.domain),
    enabled,
  });

  useEffect(() => {
    if (data?.config) setForm({ ...data.config });
  }, [data]);

  const save = useMutation({
    mutationFn: (payload) => api.updateSystemConfig(spec.domain, payload),
    onSuccess: (res) => {
      showToast(`Configurazione "${spec.title}" salvata.`, 'success');
      if (res?.config) setForm({ ...res.config });
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'system-config', spec.domain] });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const test = useMutation({
    mutationFn: () => api.testSystemConfig(spec.domain),
    onMutate: () => setTestResult(null),
    onSuccess: (res) => setTestResult(res),
    onError: (err) => setTestResult({ ok: false, message: err.message }),
  });

  const setField = (key, value) => setForm((f) => ({ ...(f || {}), [key]: value }));

  return (
    <div style={{ border: '1px solid var(--border-primary)', borderRadius: 4, padding: '1.1rem 1.25rem', marginBottom: '1rem', background: 'var(--bg-secondary)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <spec.icon size={16} style={{ color: 'var(--accent-purple)' }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{spec.title}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{spec.description}</div>
        </div>
      </div>

      {isLoading || !form ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '1rem' }}>
          <Loader2 size={18} className="animate-spin" style={{ color: 'var(--text-tertiary)' }} />
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.75rem' }}>
            {spec.fields.map((f) => (
              <div key={f.key}>
                <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 4 }}>{f.label}</label>
                {f.type === 'select' ? (
                  <select className="form-input" value={form[f.key] || ''} onChange={(e) => setField(f.key, e.target.value)} style={{ width: '100%', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
                    {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input
                    className="form-input"
                    type="text"
                    autoComplete="off"
                    placeholder={f.placeholder || (f.type === 'secret' ? '(non impostato)' : '')}
                    value={form[f.key] || ''}
                    onChange={(e) => setField(f.key, e.target.value)}
                    style={{ width: '100%', fontFamily: f.type === 'secret' ? 'monospace' : undefined, fontSize: '0.82rem' }}
                  />
                )}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" style={{ fontSize: '0.8rem', padding: '6px 14px' }}
              disabled={save.isPending} onClick={() => save.mutate(form)}>
              {save.isPending ? <Loader2 size={14} className="animate-spin" /> : 'Salva'}
            </button>
            <button className="btn btn-secondary" style={{ fontSize: '0.8rem', padding: '6px 14px' }}
              disabled={test.isPending} onClick={() => test.mutate()}>
              {test.isPending ? <Loader2 size={14} className="animate-spin" /> : 'Testa connessione'}
            </button>
            {testResult && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', color: testResult.ok ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                {testResult.ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                {testResult.message}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Catalogo Modelli LLM: lista curata (provider + modello/deployment + label + prezzo)
 * che i tenant ritrovano come opzioni nei "Modelli per fase" (model tiering).
 */
const CATALOG_PROVIDERS = [
  { key: 'claude', label: 'Anthropic Claude' },
  { key: 'openai', label: 'OpenAI' },
  { key: 'ollama', label: 'Ollama (locale)' },
];

function ModelCatalogCard({ enabled }) {
  const showToast = useUIStore((s) => s.showToast);
  const queryClient = useQueryClient();
  const [rows, setRows] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['superadmin', 'model-catalog'],
    queryFn: () => api.getModelCatalog(),
    enabled,
  });

  useEffect(() => {
    if (data?.models) setRows(data.models.map((m) => ({ ...m })));
  }, [data]);

  const save = useMutation({
    mutationFn: (models) => api.updateModelCatalog(models),
    onSuccess: (res) => {
      showToast('Catalogo modelli salvato.', 'success');
      if (res?.models) setRows(res.models.map((m) => ({ ...m })));
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'model-catalog'] });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const setRow = (i, patch) => setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));
  const addRow = () => setRows((r) => [...(r || []), { provider: 'claude', model: '', label: '', inputPer1M: 0, outputPer1M: 0, noTemperature: false }]);
  const removeRow = (i) => setRows((r) => r.filter((_, idx) => idx !== i));

  const cell = { padding: '4px 6px', fontSize: '0.8rem' };

  return (
    <div style={{ border: '1px solid var(--border-primary)', borderRadius: 4, padding: '1.1rem 1.25rem', marginBottom: '1rem', background: 'var(--bg-secondary)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <Tags size={16} style={{ color: 'var(--accent-purple)' }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Catalogo Modelli</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
            Modelli selezionabili dai tenant per fase (model tiering). La connessione è quella del provider configurato sopra.
          </div>
        </div>
      </div>
      <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', margin: '0 0 12px' }}>
        ℹ️ Su <strong>Azure AI Foundry</strong> il «Modello» è il <strong>nome del deployment</strong>. I prezzi ($/1M token) servono alla stima costi anche per i deployment fuori dal listino standard.
      </p>

      {isLoading || !rows ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '1rem' }}>
          <Loader2 size={18} className="animate-spin" style={{ color: 'var(--text-tertiary)' }} />
        </div>
      ) : (
        <>
          {rows.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', padding: '6px 0 12px' }}>
              Nessun modello a catalogo. Aggiungine uno per renderlo selezionabile sui tenant.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', textAlign: 'left' }}>
                    <th style={cell}>Provider</th>
                    <th style={cell}>Modello / deployment</th>
                    <th style={cell}>Etichetta</th>
                    <th style={cell}>$/1M input</th>
                    <th style={cell}>$/1M output</th>
                    <th style={cell} title="Il modello rifiuta il parametro temperature (es. Claude Opus 4.8)">No&nbsp;temp.</th>
                    <th style={cell}></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      <td style={cell}>
                        <select className="form-input" style={{ width: '100%', fontSize: '0.8rem', padding: '4px 6px', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                          value={row.provider || 'claude'} onChange={(e) => setRow(i, { provider: e.target.value })}>
                          {CATALOG_PROVIDERS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                        </select>
                      </td>
                      <td style={cell}>
                        <input className="form-input" style={{ width: '100%', fontSize: '0.8rem', padding: '4px 6px' }}
                          placeholder="es. claude-3-5-haiku-20241022" value={row.model || ''}
                          onChange={(e) => setRow(i, { model: e.target.value })} />
                      </td>
                      <td style={cell}>
                        <input className="form-input" style={{ width: '100%', fontSize: '0.8rem', padding: '4px 6px' }}
                          placeholder="es. Haiku (economico)" value={row.label || ''}
                          onChange={(e) => setRow(i, { label: e.target.value })} />
                      </td>
                      <td style={cell}>
                        <input className="form-input" type="number" min={0} step={0.01} style={{ width: 90, fontSize: '0.8rem', padding: '4px 6px' }}
                          value={row.inputPer1M ?? 0} onChange={(e) => setRow(i, { inputPer1M: e.target.value })} />
                      </td>
                      <td style={cell}>
                        <input className="form-input" type="number" min={0} step={0.01} style={{ width: 90, fontSize: '0.8rem', padding: '4px 6px' }}
                          value={row.outputPer1M ?? 0} onChange={(e) => setRow(i, { outputPer1M: e.target.value })} />
                      </td>
                      <td style={{ ...cell, textAlign: 'center' }}>
                        <input type="checkbox" title="Ometti il parametro temperature per questo modello"
                          checked={row.noTemperature === true} onChange={(e) => setRow(i, { noTemperature: e.target.checked })} />
                      </td>
                      <td style={cell}>
                        <button className="btn btn-ghost" title="Rimuovi" style={{ padding: '4px 6px' }} onClick={() => removeRow(i)}>
                          <Trash2 size={14} style={{ color: 'var(--accent-red)' }} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
            <button className="btn btn-secondary" style={{ fontSize: '0.8rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={addRow}>
              <Plus size={14} /> Aggiungi modello
            </button>
            <button className="btn btn-primary" style={{ fontSize: '0.8rem', padding: '6px 14px' }}
              disabled={save.isPending} onClick={() => save.mutate(rows)}>
              {save.isPending ? <Loader2 size={14} className="animate-spin" /> : 'Salva catalogo'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Default GLOBALI modello→fase (model tiering): il SuperAdmin assegna un modello del catalogo
 * a ciascuna fase della pipeline; vale per tutti i tenant (che possono comunque sovrascrivere).
 */
const TIER_STEPS = [
  { key: 'classification', label: 'Classificazione', hint: 'Sceglie la categoria → modello economico.' },
  { key: 'template', label: 'Generazione Template', hint: 'Definisce lo schema → modello economico.' },
  { key: 'extraction', label: 'Estrazione Campi', hint: 'Accuracy-critical → modello più capace.' },
  { key: 'validation', label: 'Validazione', hint: 'Controllo coerenza → modello economico.' },
];

function StepDefaultsCard({ enabled }) {
  const showToast = useUIStore((s) => s.showToast);
  const queryClient = useQueryClient();
  const [sel, setSel] = useState(null);

  const { data: catData } = useQuery({ queryKey: ['superadmin', 'model-catalog'], queryFn: () => api.getModelCatalog(), enabled });
  const { data, isLoading } = useQuery({ queryKey: ['superadmin', 'step-defaults'], queryFn: () => api.getStepDefaults(), enabled });

  useEffect(() => {
    if (data?.stepModels) {
      const sm = data.stepModels;
      setSel({
        classification: sm.classification?.model || '',
        template: sm.template?.model || '',
        extraction: sm.extraction?.model || '',
        validation: sm.validation?.model || '',
      });
    }
  }, [data]);

  const catalog = catData?.models || [];

  const save = useMutation({
    mutationFn: () => api.updateStepDefaults({
      classification: { model: sel.classification || '' },
      template: { model: sel.template || '' },
      extraction: { model: sel.extraction || '' },
      validation: { model: sel.validation || '' },
    }),
    onSuccess: () => {
      showToast('Default modelli per fase salvati.', 'success');
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'step-defaults'] });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  return (
    <div style={{ border: '1px solid var(--border-primary)', borderRadius: 4, padding: '1.1rem 1.25rem', marginBottom: '1rem', background: 'var(--bg-secondary)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <SlidersHorizontal size={16} style={{ color: 'var(--accent-purple)' }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Modelli per fase (default globale)</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
            Assegna un modello del catalogo a ciascuna fase. Vale per tutti i tenant; il singolo tenant può sovrascrivere. «Default» = «Modello di default» del provider.
          </div>
        </div>
      </div>

      {isLoading || !sel ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '1rem' }}>
          <Loader2 size={18} className="animate-spin" style={{ color: 'var(--text-tertiary)' }} />
        </div>
      ) : catalog.length === 0 ? (
        <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', padding: '6px 0' }}>
          Aggiungi prima dei modelli al <strong>Catalogo Modelli</strong> (sopra) per poterli assegnare alle fasi.
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
            {TIER_STEPS.map((s) => (
              <div key={s.key}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: 2 }}>{s.label}</label>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', margin: '0 0 4px' }}>{s.hint}</p>
                <select
                  className="form-input"
                  style={{ width: '100%', fontSize: '0.8rem', padding: '5px 8px', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                  value={sel[s.key] || ''}
                  onChange={(e) => setSel((p) => ({ ...p, [s.key]: e.target.value }))}
                >
                  <option value="">Default (modello del provider)</option>
                  {catalog.map((m) => (
                    <option key={m.model} value={m.model}>
                      {(m.label || m.model)} · {m.provider} · ${m.inputPer1M}/${m.outputPer1M} 1M
                    </option>
                  ))}
                  {sel[s.key] && !catalog.some((m) => m.model === sel[s.key]) && (
                    <option value={sel[s.key]}>{sel[s.key]} (non più a catalogo)</option>
                  )}
                </select>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
            <button className="btn btn-primary" style={{ fontSize: '0.8rem', padding: '6px 14px' }}
              disabled={save.isPending} onClick={() => save.mutate()}>
              {save.isPending ? <Loader2 size={14} className="animate-spin" /> : 'Salva default per fase'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function SystemConfigSection({ defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="glass-card" style={{ marginBottom: 'var(--space-xl)', overflow: 'hidden' }}>
      <div
        style={{ padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
        onClick={() => setOpen((o) => !o)}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 32, height: 32, borderRadius: 4, background: 'rgba(0,102,204,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <SlidersHorizontal size={16} style={{ color: 'var(--accent-purple)' }} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Configurazione Sistema</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
              Provider LLM / OCR / Blob — senza editare .env né riavviare
            </div>
          </div>
        </div>
        {open ? <ChevronDown size={18} style={{ color: 'var(--text-tertiary)' }} /> : <ChevronRight size={18} style={{ color: 'var(--text-tertiary)' }} />}
      </div>

      {open && (
        <div style={{ borderTop: '1px solid var(--border-primary)', padding: '1.25rem 1.5rem' }}>
          {DOMAINS.map((spec) => ([
            <DomainCard key={spec.domain} spec={spec} enabled={open} />,
            // Sotto "Provider LLM": prima il Catalogo (magazzino modelli), poi l'assegnazione
            // modello→fase di default (globale per tutti i tenant).
            spec.domain === 'llm' ? <ModelCatalogCard key="model-catalog" enabled={open} /> : null,
            spec.domain === 'llm' ? <StepDefaultsCard key="step-defaults" enabled={open} /> : null,
          ]))}
        </div>
      )}
    </div>
  );
}
