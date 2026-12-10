import { useEffect, useMemo, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Calculator, RotateCcw, Info } from 'lucide-react';
import { api } from '../../api/client.js';

const eur = (v, d = 2) => `€${(v || 0).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
const int = (v) => Math.round(v || 0).toLocaleString('it-IT');

/** Valore numerico da un campo di input (vuoto → 0). */
const toNum = (v) => {
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

function Kpi({ label, value, hint }) {
  return (
    <div className="glass-card" style={{ padding: 'var(--space-md) var(--space-lg)' }}>
      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {hint && <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{hint}</div>}
    </div>
  );
}

const rateLabel = (r) => (r ? r.toLocaleString('it-IT', { maximumFractionDigits: 4 }) : '');

/**
 * Scheda "Simulazione costi OCR/LLM": numero di documenti da leggere con OCR e da analizzare
 * con LLM → stima dei costi con il listino in uso (USD dei fornitori convertiti in EUR).
 *
 * - Pagina Costi dell'ente: i consumi per documento partono dallo storico dell'ente (90 giorni).
 * - SuperAdmin (`superadmin`): preventivo per un ente nuovo, senza storico, a scelta con i
 *   valori tipici o con la media di tutti gli enti.
 * I consumi si possono sempre modificare.
 */
export default function CostSimulation({ pricing: pricingProp, superadmin = false }) {
  const [source, setSource] = useState('typical');
  const { data: baseline, isLoading, isFetching: baselineFetching } = useQuery({
    queryKey: superadmin ? ['superadmin', 'cost-sim-baseline', source] : ['cost-sim-baseline'],
    queryFn: () => (superadmin ? api.getSuperAdminCostSimBaseline(source, 90) : api.getCostSimulationBaseline(90)),
    staleTime: 5 * 60 * 1000,
  });
  const pricing = pricingProp || baseline?.pricing;

  const [ocrDocs, setOcrDocs] = useState('1000');
  const [pages, setPages] = useState('');
  const [engine, setEngine] = useState('');
  const [llmDocs, setLlmDocs] = useState('1000');
  const [model, setModel] = useState('');
  const [phases, setPhases] = useState(null);

  const models = useMemo(() => Object.keys(pricing?.llm || {}).sort(), [pricing]);

  // Valori iniziali dallo storico (una volta sola, poi li modifica l'utente)
  const resetFromBaseline = () => {
    if (!baseline) return;
    setPages(String(baseline.ocr?.pagesPerDocument ?? 3));
    setEngine(baseline.ocr?.engine || 'tesseract');
    setModel(baseline.suggestedModel || [...models].reverse().find((m) => m.includes('sonnet')) || models[0] || '');
    setPhases(baseline.phases.map((p) => ({
      operation: p.operation, label: p.label, source: p.source, documents: p.documents,
      enabled: p.share > 0, share: String(Math.round(p.share * 100)),
      inputTokens: String(p.inputTokens), outputTokens: String(p.outputTokens),
    })));
  };
  useEffect(() => { if (baseline && phases === null) resetFromBaseline(); }, [baseline, models]); // eslint-disable-line react-hooks/exhaustive-deps
  // Nel SuperAdmin, cambiando la base (tipici / media enti) si ricaricano i consumi
  useEffect(() => { if (superadmin && baseline) resetFromBaseline(); }, [superadmin, baseline?.source, baseline?.documents]); // eslint-disable-line react-hooks/exhaustive-deps

  const input = useMemo(() => ({
    ocr: { documents: Math.round(toNum(ocrDocs)), pagesPerDocument: toNum(pages || 3), engine: engine || 'tesseract' },
    llm: {
      documents: Math.round(toNum(llmDocs)),
      model: model || null,
      phases: (phases || []).map((p) => ({
        operation: p.operation, label: p.label,
        share: p.enabled ? toNum(p.share) / 100 : 0,
        inputTokens: toNum(p.inputTokens), outputTokens: toNum(p.outputTokens),
      })),
    },
  }), [ocrDocs, pages, engine, llmDocs, model, phases]);
  const debounced = useDebounced(input);

  const { data: result, error } = useQuery({
    queryKey: [superadmin ? 'superadmin-cost-simulate' : 'cost-simulate', debounced],
    queryFn: () => (superadmin ? api.superAdminSimulateCosts(debounced) : api.simulateCosts(debounced)),
    // solo a valori stabili (evita una richiesta con lo stato iniziale non ancora caricato)
    enabled: phases !== null && debounced === input,
    placeholderData: keepPreviousData,
    retry: false,
  });

  const setPhase = (i, patch) => setPhases((ps) => ps.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const engines = baseline?.ocrEngines || {};
  const phaseResult = Object.fromEntries((result?.llm?.phases || []).map((p) => [p.operation, p]));

  if (isLoading || phases === null || !pricing) {
    return <div className="empty-state"><p>Caricamento dei consumi medi…</p></div>;
  }
  const rate = baseline?.currency?.usdEurRate || pricing?.currency?.usdEurRate;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
      {superadmin && (
        <div className="glass-card" style={{ padding: 'var(--space-md) var(--space-lg)' }}>
          <div className="form-label" style={{ marginBottom: 8 }}>Consumi per documento da usare per il preventivo</div>
          <div style={{ display: 'flex', gap: 'var(--space-lg)', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
              <input type="radio" name="sim-source" checked={source === 'typical'} onChange={() => setSource('typical')} />
              Valori tipici della pipeline
            </label>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
              <input type="radio" name="sim-source" checked={source === 'platform'} onChange={() => setSource('platform')} />
              Media di tutti gli enti (ultimi 90 giorni)
            </label>
            {baselineFetching && <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>calcolo…</span>}
          </div>
          {source === 'platform' && baseline?.source === 'platform' && (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: 6 }}>
              {baseline.documents
                ? `${int(baseline.documents)} documenti di ${baseline.tenantsCounted} ${baseline.tenantsCounted === 1 ? 'ente' : 'enti'}`
                : 'Nessun ente ha ancora elaborato documenti: si usano i valori tipici'}
              {baseline.skipped?.length ? ` · non letti: ${baseline.skipped.join(', ')}` : ''}
            </div>
          )}
        </div>
      )}

      <div className="glass-card" style={{ padding: 'var(--space-md) var(--space-lg)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <Info size={18} style={{ color: 'var(--accent-blue)', flexShrink: 0, marginTop: 2 }} />
        <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
          {superadmin ? (
            <>Preventivo indicativo per un ente nuovo: {source === 'platform' ? 'i consumi per documento sono la media degli enti' : 'i consumi per documento sono valori tipici della pipeline'}; puoi modificarli.</>
          ) : (
            <>Stima indicativa con il listino in uso. I consumi per documento partono dai{' '}
              <b>documenti elaborati negli ultimi {baseline?.days || 90} giorni ({int(baseline?.documents)})</b>
              {baseline?.documents ? '' : ': non ce ne sono ancora, quindi si usano valori tipici'}; puoi modificarli.</>
          )}
          {' '}Importi in euro: prezzi dei fornitori in USD convertiti al cambio 1 USD = {rateLabel(rate)} EUR. Non sono inclusi gli embedding per la ricerca semantica.
        </div>
      </div>

      <div className="content-grid two-cols">
        {/* OCR */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 style={{ marginTop: 0 }}>OCR</h3>
          <div className="form-group">
            <label className="form-label" htmlFor="sim-ocr-docs">Documenti da leggere con OCR</label>
            <input id="sim-ocr-docs" className="form-input" type="number" min="0" value={ocrDocs} onChange={(e) => setOcrDocs(e.target.value)} />
            {baseline?.ocr?.share != null && (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: 4 }}>
                {superadmin ? 'Negli enti' : 'Nello storico'} l'OCR è servito al {Math.round(baseline.ocr.share * 100)}% dei documenti (gli altri erano digitali).
              </div>
            )}
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="sim-pages">Pagine medie per documento</label>
            <input id="sim-pages" className="form-input" type="number" min="0" step="0.1" value={pages} onChange={(e) => setPages(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="sim-engine">Motore OCR</label>
            <select id="sim-engine" className="form-select" value={engine} onChange={(e) => setEngine(e.target.value)}>
              {Object.entries(engines).map(([k, e]) => (
                <option key={k} value={k}>{e.label} — {e.perPage ? `${eur(e.perPage * 1000, 2)} / 1.000 pagine` : 'gratuito'}</option>
              ))}
            </select>
          </div>
        </div>

        {/* LLM */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 style={{ marginTop: 0 }}>LLM</h3>
          <div className="form-group">
            <label className="form-label" htmlFor="sim-llm-docs">Documenti da analizzare con LLM</label>
            <input id="sim-llm-docs" className="form-input" type="number" min="0" value={llmDocs} onChange={(e) => setLlmDocs(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="sim-model">Modello</label>
            <select id="sim-model" className="form-select" value={model} onChange={(e) => setModel(e.target.value)}>
              {models.map((m) => {
                const p = pricing.llm[m];
                return <option key={m} value={m}>{m} — in {eur(p.input)} / out {eur(p.output)} per 1M token</option>;
              })}
            </select>
            {baseline?.suggestedModel && (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: 4 }}>
                Modello più usato {superadmin ? 'dagli enti' : 'nello storico'}: {baseline.suggestedModel}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Risultato */}
      {error ? (
        <div className="glass-card" style={{ padding: 'var(--space-lg)', color: 'var(--accent-red)' }}>{error.message}</div>
      ) : result && (
        <>
          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            <Kpi label="Costo OCR" value={eur(result.ocr.cost)} hint={`${int(result.ocr.pages)} pagine`} />
            <Kpi label="Costo LLM" value={eur(result.llm.cost)} hint={`${int(result.llm.inputTokens + result.llm.outputTokens)} token`} />
            <Kpi label="Totale stimato" value={eur(result.total)} />
            <Kpi label="Costo medio per documento" value={eur(result.costPerDocument, 4)} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
            <Calculator size={14} /> Prezzi del listino di riferimento (modelli del Catalogo compresi), convertiti da USD al cambio 1 USD = {rateLabel(rate)} EUR.
          </div>
        </>
      )}

      {/* Fasi LLM */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
          <h3 style={{ margin: 0 }}>Consumi LLM per documento</h3>
          <button className="btn btn-secondary" onClick={resetFromBaseline} title="Ripristina i valori dallo storico">
            <RotateCcw size={14} /> {superadmin ? (source === 'typical' ? 'Valori tipici' : 'Medie degli enti') : 'Valori dallo storico'}
          </button>
        </div>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Fase</th>
                <th style={{ width: 120 }}>% documenti</th>
                <th style={{ width: 140 }}>Token input</th>
                <th style={{ width: 140 }}>Token output</th>
                <th>Fonte</th>
                <th style={{ textAlign: 'right' }}>Costo stimato</th>
              </tr>
            </thead>
            <tbody>
              {phases.map((p, i) => (
                <tr key={p.operation} style={{ opacity: p.enabled ? 1 : 0.55 }}>
                  <td>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
                      <input type="checkbox" checked={p.enabled} onChange={(e) => setPhase(i, { enabled: e.target.checked, share: e.target.checked && toNum(p.share) === 0 ? '100' : p.share })} />
                      {p.label}
                    </label>
                  </td>
                  <td><input className="form-input" type="number" min="0" max="1000" value={p.share} disabled={!p.enabled} onChange={(e) => setPhase(i, { share: e.target.value })} /></td>
                  <td><input className="form-input" type="number" min="0" value={p.inputTokens} disabled={!p.enabled} onChange={(e) => setPhase(i, { inputTokens: e.target.value })} /></td>
                  <td><input className="form-input" type="number" min="0" value={p.outputTokens} disabled={!p.enabled} onChange={(e) => setPhase(i, { outputTokens: e.target.value })} /></td>
                  <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    {p.source === 'history' ? `${superadmin ? 'media enti' : 'storico'} (${int(p.documents)} doc.)` : 'valore tipico'}
                  </td>
                  <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                    {p.enabled ? eur(phaseResult[p.operation]?.cost) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: 8 }}>
          "% documenti": quota dei documenti in cui la fase viene eseguita (es. la validazione AI in modalità "auto" gira solo per le tipologie con regole).
          I token sono per documento, ritentativi compresi.
        </div>
      </div>

    </div>
  );
}
