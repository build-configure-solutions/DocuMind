import { useQuery, useQueryClient, useIsFetching } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CostSimulation from '../components/costs/CostSimulation.jsx';
import { DollarSign, TrendingUp, BarChart3, Building2, FolderOpen, Filter, RefreshCw, FlaskConical, Tag } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell,
} from 'recharts';

const PROVIDER_COLORS = {
  claude: '#0066cc', openai: '#2a8a8a', ollama: '#a66300',
  tesseract: '#7a5195', azure_di: '#5c6f82',
};
const PALETTE = ['#0066cc', '#2a8a8a', '#a66300', '#7a5195', '#5c6f82', '#b04a5a', '#3d7a3d', '#8c6d1f'];

// Barra orizzontale riutilizzabile per breakdown per nome
function HorizontalBreakdown({ items, emptyMsg = 'Nessun dato' }) {
  if (!items || items.length === 0) {
    return <div className="empty-state"><p>{emptyMsg}</p></div>;
  }
  const max = items[0]?.cost || 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {items.map((item, i) => (
        <div key={item.id || i}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 3 }}>
            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{item.nome}</span>
            <span style={{ color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
              €{item.cost.toFixed(4)}
            </span>
          </div>
          <div style={{ height: 6, borderRadius: 4, background: 'var(--bg-tertiary)', overflow: 'hidden' }}>
            <div style={{
              height: '100%',
              width: `${(item.cost / max) * 100}%`,
              background: PALETTE[i % PALETTE.length],
              borderRadius: 4,
              transition: 'width 0.4s ease',
            }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// Card riutilizzabile "Costi per <ambito>" (barra + tabella + empty state). Usata per Area e Tipologia.
function CostBreakdownCard({ icon: Icon, iconColor, title, colHead, items, emptyMsg, emptyHint, totalCost, showCodice }) {
  return (
    <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-lg)' }}>
        <Icon size={18} style={{ color: iconColor }} />
        <h3 style={{ margin: 0 }}>{title}</h3>
      </div>
      {items.length > 0 ? (
        <>
          <HorizontalBreakdown items={items} />
          <div style={{ marginTop: 'var(--space-lg)', borderTop: '1px solid var(--border-primary)', paddingTop: 'var(--space-md)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ color: 'var(--text-tertiary)' }}>
                  <th style={{ textAlign: 'left', padding: '4px 0' }}>{colHead}</th>
                  <th style={{ textAlign: 'right', padding: '4px 0' }}>Costo</th>
                  <th style={{ textAlign: 'right', padding: '4px 0' }}>% sul totale</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id} style={{ borderTop: '1px solid var(--border-primary)' }}>
                    <td style={{ padding: '5px 0' }}>
                      <div style={{ fontWeight: 600 }}>{it.nome}</div>
                      {showCodice && it.codice && <div style={{ color: 'var(--text-tertiary)', fontFamily: 'monospace', fontSize: '0.78rem' }}>{it.codice}</div>}
                    </td>
                    <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>€{it.cost.toFixed(4)}</td>
                    <td style={{ textAlign: 'right', color: 'var(--text-tertiary)' }}>
                      {totalCost > 0 ? `${((it.cost / totalCost) * 100).toFixed(1)}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="empty-state">
          <Icon size={28} style={{ opacity: 0.3, marginBottom: 8 }} />
          <p>{emptyMsg}</p>
          {emptyHint && <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: 4 }}>{emptyHint}</p>}
        </div>
      )}
    </div>
  );
}

// Schede della pagina (la scheda attiva resta nell'URL: ?tab=…)
const TABS = [
  { key: 'panoramica', label: 'Panoramica' },
  { key: 'ambiti', label: 'Per ambito' },
  { key: 'storico', label: 'Storico operazioni' },
  { key: 'listino', label: 'Listino prezzi' },
  { key: 'simulazione', label: 'Simulazione costi OCR/LLM' },
];
const PERIOD_TABS = ['panoramica', 'ambiti'];

export default function CostsPage() {
  const [period, setPeriod] = useState('30d');
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === searchParams.get('tab')) ? searchParams.get('tab') : 'panoramica';
  const setTab = (key) => setSearchParams((sp) => { const n = new URLSearchParams(sp); n.set('tab', key); return n; }, { replace: true });
  const [historyFilters, setHistoryFilters] = useState({ date: '', operation: '', provider: '', model: '' });

  // 2.1: refresh manuale — invalida le query della pagina per forzare il refetch.
  const queryClient = useQueryClient();
  const isFetching = useIsFetching();
  const handleRefresh = () =>
    ['cost-summary', 'cost-analytics', 'cost-history', 'pricing', 'cost-sim-baseline']
      .forEach(k => queryClient.invalidateQueries({ queryKey: [k] }));

  const { data: summary } = useQuery({
    queryKey: ['cost-summary', period],
    queryFn: () => api.getCostSummary(period),
  });

  const { data: analytics } = useQuery({
    queryKey: ['cost-analytics', period],
    queryFn: () => api.getCostAnalytics(period),
  });

  const { data: historyData } = useQuery({
    queryKey: ['cost-history'],
    queryFn: () => api.getCostHistory(1),
  });

  const { data: pricing } = useQuery({
    queryKey: ['pricing'],
    queryFn: () => api.getPricing(),
  });

  const dailyCosts    = analytics?.dailyCosts || [];
  const byProvider    = Object.entries(analytics?.byProvider || {}).map(([name, cost]) => ({
    name, value: cost, fill: PROVIDER_COLORS[name] || '#64748b',
  }));
  const dipartimentiBreakdown = summary?.dipartimentiBreakdown || [];
  const progettiBreakdown     = summary?.progettiBreakdown     || [];
  const areeBreakdown         = summary?.areeBreakdown         || [];
  const tipologieBreakdown    = summary?.tipologieBreakdown    || [];

  const filteredHistory = (historyData?.records || []).filter(r => {
    if (historyFilters.date && !r.createdAt.startsWith(historyFilters.date)) return false;
    if (historyFilters.operation && !r.operation.toLowerCase().includes(historyFilters.operation.toLowerCase())) return false;
    if (historyFilters.provider && !r.provider.toLowerCase().includes(historyFilters.provider.toLowerCase())) return false;
    if (historyFilters.model && !r.model.toLowerCase().includes(historyFilters.model.toLowerCase())) return false;
    return true;
  });

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1>Analisi Costi</h1>
          <p>
            Monitora i costi di elaborazione per provider e per ambito (dipartimento, progetto, area, tipologia).
            {summary?.currency?.usdEurRate ? ` Importi in euro (cambio 1 USD = ${summary.currency.usdEurRate.toLocaleString('it-IT', { maximumFractionDigits: 4 })} EUR).` : ''}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={handleRefresh} disabled={isFetching > 0} title="Aggiorna i dati"
            style={{
              display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
              padding: '7px 12px', borderRadius: 4, cursor: isFetching > 0 ? 'default' : 'pointer',
              fontSize: '0.8rem', background: 'rgba(0,102,204,0.08)', border: '1px solid rgba(0,102,204,0.3)',
              color: 'var(--accent-purple)', opacity: isFetching > 0 ? 0.6 : 1,
            }}>
            <RefreshCw size={15} style={{ animation: isFetching > 0 ? 'spin 1s linear infinite' : 'none' }} /> Aggiorna
          </button>
          {PERIOD_TABS.includes(tab) && (
            <select className="form-select" value={period} onChange={(e) => setPeriod(e.target.value)}
              style={{ width: 'auto' }} id="period-select">
              <option value="7d">Ultimi 7 giorni</option>
              <option value="30d">Ultimi 30 giorni</option>
              <option value="90d">Ultimi 90 giorni</option>
            </select>
          )}
        </div>
      </div>

      <div role="tablist" aria-label="Sezioni dei costi" className="tabs-underline" style={{ marginBottom: 'var(--space-lg)' }}>
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'panoramica' && (<>

      {/* KPI */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div className="glass-card stat-card purple">
          <div className="stat-icon"><DollarSign size={22} /></div>
          <div className="stat-value">€{(summary?.totalCost || 0).toFixed(4)}</div>
          <div className="stat-label">Costo Totale</div>
        </div>
        <div className="glass-card stat-card blue">
          <div className="stat-icon"><BarChart3 size={22} /></div>
          <div className="stat-value">{(summary?.totalTokens || 0).toLocaleString()}</div>
          <div className="stat-label">Token Utilizzati</div>
        </div>
        <div className="glass-card stat-card green">
          <div className="stat-icon"><TrendingUp size={22} /></div>
          <div className="stat-value">{summary?.recordCount || 0}</div>
          <div className="stat-label">Operazioni</div>
        </div>
      </div>

      {/* Grafici provider + giornaliero */}
      <div className="content-grid two-cols" style={{ marginBottom: 'var(--space-xl)' }}>
        {/* Daily Cost Chart */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 style={{ marginBottom: 'var(--space-lg)' }}>Costi Giornalieri</h3>
          {dailyCosts.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={dailyCosts}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-secondary)" />
                <XAxis dataKey="date" tick={{ fill: 'var(--text-tertiary)', fontSize: 12 }}
                  tickFormatter={(v) => v.slice(5)} stroke="var(--border-primary)" />
                <YAxis tick={{ fill: 'var(--text-tertiary)', fontSize: 12 }} stroke="var(--border-primary)"
                  tickFormatter={(v) => `€${v.toFixed(3)}`} />
                <Tooltip
                  contentStyle={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', borderRadius: 4, color: 'var(--text-primary)' }}
                  formatter={(v) => [`€${v.toFixed(4)}`, 'Costo']} />
                <Bar dataKey="cost" fill="#0066cc" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty-state"><p>Nessun dato disponibile</p></div>
          )}
        </div>

        {/* By Provider */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 style={{ marginBottom: 'var(--space-lg)' }}>Costi per Provider</h3>
          {byProvider.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={byProvider} cx="50%" cy="50%" innerRadius={50} outerRadius={80}
                    dataKey="value" paddingAngle={3} stroke="none">
                    {byProvider.map((e, i) => <Cell key={i} fill={e.fill} />)}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', borderRadius: 4, color: 'var(--text-primary)' }}
                    formatter={(v) => `€${v.toFixed(4)}`} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 'var(--space-sm)' }}>
                {byProvider.map((p) => (
                  <div key={p.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--font-size-sm)' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: p.fill }} />
                      {p.name}
                    </span>
                    <span style={{ fontWeight: 600 }}>€{p.value.toFixed(4)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="empty-state"><p>Nessun dato disponibile</p></div>
          )}
        </div>
      </div>

      </>)}

      {tab === 'ambiti' && (<>
      {/* ── Sprint 1.2: Ripartizione per Dipartimento e Progetto ────────────── */}
      <div className="content-grid two-cols" style={{ marginBottom: 'var(--space-xl)' }}>

        {/* Per Dipartimento */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-lg)' }}>
            <Building2 size={18} style={{ color: 'var(--accent-cyan)' }} />
            <h3 style={{ margin: 0 }}>Costi per Dipartimento</h3>
          </div>
          {dipartimentiBreakdown.length > 0 ? (
            <>
              <HorizontalBreakdown items={dipartimentiBreakdown} emptyMsg="Nessun costo attribuito a dipartimenti" />
              <div style={{ marginTop: 'var(--space-lg)', borderTop: '1px solid var(--border-primary)', paddingTop: 'var(--space-md)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ color: 'var(--text-tertiary)' }}>
                      <th style={{ textAlign: 'left', padding: '4px 0' }}>Dipartimento</th>
                      <th style={{ textAlign: 'right', padding: '4px 0' }}>Costo</th>
                      <th style={{ textAlign: 'right', padding: '4px 0' }}>% sul totale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dipartimentiBreakdown.map((d) => (
                      <tr key={d.id} style={{ borderTop: '1px solid var(--border-primary)' }}>
                        <td style={{ padding: '5px 0' }}>
                          <div style={{ fontWeight: 600 }}>{d.nome}</div>
                          {d.codice && <div style={{ color: 'var(--text-tertiary)', fontFamily: 'monospace', fontSize: '0.78rem' }}>{d.codice}</div>}
                        </td>
                        <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>€{d.cost.toFixed(4)}</td>
                        <td style={{ textAlign: 'right', color: 'var(--text-tertiary)' }}>
                          {summary?.totalCost > 0 ? `${((d.cost / summary.totalCost) * 100).toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <Building2 size={28} style={{ opacity: 0.3, marginBottom: 8 }} />
              <p>Nessun costo attribuito a dipartimenti nel periodo selezionato</p>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: 4 }}>
                I costi vengono attribuiti al momento dell'elaborazione di un documento
              </p>
            </div>
          )}
        </div>

        {/* Per Progetto */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-lg)' }}>
            <FolderOpen size={18} style={{ color: 'var(--accent-purple)' }} />
            <h3 style={{ margin: 0 }}>Costi per Progetto</h3>
          </div>
          {progettiBreakdown.length > 0 ? (
            <>
              <HorizontalBreakdown items={progettiBreakdown} emptyMsg="Nessun costo attribuito a progetti" />
              <div style={{ marginTop: 'var(--space-lg)', borderTop: '1px solid var(--border-primary)', paddingTop: 'var(--space-md)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ color: 'var(--text-tertiary)' }}>
                      <th style={{ textAlign: 'left', padding: '4px 0' }}>Progetto</th>
                      <th style={{ textAlign: 'right', padding: '4px 0' }}>Costo</th>
                      <th style={{ textAlign: 'right', padding: '4px 0' }}>% sul totale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {progettiBreakdown.map((p) => (
                      <tr key={p.id} style={{ borderTop: '1px solid var(--border-primary)' }}>
                        <td style={{ padding: '5px 0' }}>
                          <div style={{ fontWeight: 600 }}>{p.nome}</div>
                          {p.codice && <div style={{ color: 'var(--text-tertiary)', fontFamily: 'monospace', fontSize: '0.78rem' }}>{p.codice}</div>}
                        </td>
                        <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>€{p.cost.toFixed(4)}</td>
                        <td style={{ textAlign: 'right', color: 'var(--text-tertiary)' }}>
                          {summary?.totalCost > 0 ? `${((p.cost / summary.totalCost) * 100).toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <FolderOpen size={28} style={{ opacity: 0.3, marginBottom: 8 }} />
              <p>Nessun costo attribuito a progetti nel periodo selezionato</p>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: 4 }}>
                Assegna un documento a un progetto durante l'elaborazione per tracciare i costi
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── Ripartizione per Area (Open Space) e Tipologia — aderenza ambiti workspace ─── */}
      <div className="content-grid two-cols" style={{ marginBottom: 'var(--space-xl)' }}>
        <CostBreakdownCard
          icon={FlaskConical} iconColor="var(--accent-purple)" title="Costi per Area" colHead="Area"
          items={areeBreakdown} totalCost={summary?.totalCost}
          emptyMsg="Nessun costo attribuito ad aree Open Space nel periodo selezionato"
          emptyHint="Elabora o assegna documenti dentro un'area per tracciarne i costi"
        />
        <CostBreakdownCard
          icon={Tag} iconColor="var(--accent-yellow)" title="Costi per Tipologia" colHead="Tipologia"
          items={tipologieBreakdown} totalCost={summary?.totalCost}
          emptyMsg="Nessun costo attribuito a tipologie nel periodo selezionato"
          emptyHint="I costi si attribuiscono alla tipologia (categoria) rilevata del documento"
        />
      </div>

      </>)}

      {/* Storico operazioni */}
      {tab === 'storico' && (
      <div className="glass-card" style={{ marginBottom: 'var(--space-xl)', overflow: 'hidden' }}>
        <div
          style={{ padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 4, background: 'rgba(0,102,204,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Filter size={16} style={{ color: '#0066cc' }} />
            </div>
            <div>
              <h3 style={{ margin: 0 }}>Storico Operazioni</h3>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Dettaglio delle singole transazioni e relativi costi</div>
            </div>
          </div>
        </div>

        {(
          <div style={{ borderTop: '1px solid var(--border-primary)', padding: '1.25rem 1.5rem' }}>
            {/* Filtri */}
            <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem' }}>
              <input type="date" className="form-input" style={{ width: '140px', fontSize: '0.8rem', flexShrink: 0 }}
                value={historyFilters.date} onChange={e => setHistoryFilters({...historyFilters, date: e.target.value})} title="Filtra per data" />
              <input type="text" className="form-input" placeholder="Operazione" style={{ flex: 1, fontSize: '0.8rem', minWidth: 0 }}
                value={historyFilters.operation} onChange={e => setHistoryFilters({...historyFilters, operation: e.target.value})} />
              <input type="text" className="form-input" placeholder="Provider" style={{ flex: 1, fontSize: '0.8rem', minWidth: 0 }}
                value={historyFilters.provider} onChange={e => setHistoryFilters({...historyFilters, provider: e.target.value})} />
              <input type="text" className="form-input" placeholder="Modello" style={{ flex: 1, fontSize: '0.8rem', minWidth: 0 }}
                value={historyFilters.model} onChange={e => setHistoryFilters({...historyFilters, model: e.target.value})} />
              <button className="btn btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', flexShrink: 0 }}
                onClick={() => setHistoryFilters({ date: '', operation: '', provider: '', model: '' })}>Reset</button>
            </div>

            <div className="table-container" style={{ maxHeight: '400px', overflowY: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Data</th><th>Operazione</th><th>Provider</th><th>Modello</th>
                <th>Token In</th><th>Token Out</th><th>Costo</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)' }}>
                    {new Date(r.createdAt).toLocaleString('it-IT')}
                  </td>
                  <td><span className="badge badge-blue">{r.operation}</span></td>
                  <td>{r.provider}</td>
                  <td style={{ fontSize: 'var(--font-size-sm)' }}>{r.model}</td>
                  <td>{r.inputTokens?.toLocaleString() || '—'}</td>
                  <td>{r.outputTokens?.toLocaleString() || '—'}</td>
                  <td style={{ fontWeight: 600 }}>€{r.totalCost.toFixed(4)}</td>
                </tr>
              ))}
              {filteredHistory.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: 'var(--space-xl)' }}>
                    Nessun record trovato
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        </div>
        )}
      </div>
      )}

      {/* Listino Prezzi */}
      {tab === 'listino' && (
      <div className="glass-card" style={{ marginBottom: 'var(--space-xl)', overflow: 'hidden' }}>
        <div
          style={{ padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 4, background: 'rgba(0,102,204,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <DollarSign size={16} style={{ color: '#0066cc' }} />
            </div>
            <div>
              <h3 style={{ margin: 0 }}>Listino Prezzi di Riferimento</h3>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                Tariffe applicate per l'utilizzo di modelli LLM e OCR. I fornitori le esprimono in USD: qui sono convertite in euro al cambio
                {' '}1 USD = {(pricing?.currency?.usdEurRate || 0).toLocaleString('it-IT', { maximumFractionDigits: 4 })} EUR, impostato dal SuperAdmin.
              </div>
            </div>
          </div>
        </div>

        {(
          <div style={{ borderTop: '1px solid var(--border-primary)', padding: '1.25rem 1.5rem' }}>
            <div className="content-grid two-cols">
          <div>
            <h4 style={{ marginBottom: 'var(--space-md)', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Modelli LLM (per 1M Token)</h4>
            <div className="table-container">
              <table className="data-table" style={{ fontSize: '0.82rem' }}>
                <thead>
                  <tr>
                    <th>Modello / Provider</th>
                    <th style={{ textAlign: 'right' }}>Input (1M)</th>
                    <th style={{ textAlign: 'right' }}>Output (1M)</th>
                  </tr>
                </thead>
                <tbody>
                  {pricing?.llm && Object.entries(pricing.llm).map(([model, p]) => (
                    <tr key={model}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{model}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{p.provider}</div>
                      </td>
                      <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>€{p.input.toFixed(4)}</td>
                      <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>€{p.output.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h4 style={{ marginBottom: 'var(--space-md)', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Motori OCR (per Pagina)</h4>
            <div className="table-container">
              <table className="data-table" style={{ fontSize: '0.82rem' }}>
                <thead>
                  <tr>
                    <th>Motore</th>
                    <th style={{ textAlign: 'right' }}>Costo Pagina</th>
                  </tr>
                </thead>
                <tbody>
                  {pricing?.ocr && Object.entries(pricing.ocr).map(([engine, p]) => (
                    <tr key={`ocr-${engine}`}>
                      <td>
                        <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{engine}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>OCR</div>
                      </td>
                      <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>€{(p.read ?? p.perPage ?? 0).toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        </div>
        )}
      </div>
      )}

      {tab === 'simulazione' && <CostSimulation pricing={pricing} />}
    </div>
  );
}
