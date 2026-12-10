import { useQuery, useQueryClient, useIsFetching } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuthStore } from '../stores/authStore.js';
import { FileText, Clock, DollarSign, CheckCircle, AlertTriangle, Brain, Building2, Shield, Eye, User, Hourglass, XCircle, ShieldX, ShieldCheck, ThumbsUp, ThumbsDown, RefreshCw, Briefcase, Tag, FlaskConical } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

const CATEGORY_COLORS = {
  fattura: '#0066cc',
  contratto: '#2a8a8a',
  ricevuta: '#a66300',
  report: '#7a5195',
  documento_identita: '#5c6f82',
  certificato: '#b04a5a',
  corrispondenza: '#3d7a3d',
  modulo: '#8c6d1f',
  altro: '#2f5d8c',
};

const ROLE_META = {
  ADMIN:    { icon: Shield, label: 'Amministratore', color: '#0066cc', bg: 'rgba(0,102,204,0.12)', desc: 'Visibilità globale su tutti i documenti e le statistiche del tenant.' },
  REVIEWER: { icon: Eye,    label: 'Revisore',       color: '#0066cc', bg: 'rgba(0,102,204,0.12)',  desc: 'Statistiche limitate al tuo Dipartimento assegnato.' },
  USER:     { icon: User,   label: 'Utente',         color: '#008055', bg: 'rgba(0,128,85,0.12)', desc: 'Visualizzi i dati del tuo Dipartimento o i tuoi documenti personali.' },
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const { tenantSlug } = useParams();
  const authUser = useAuthStore(s => s.user);
  const userRole = authUser?.role || 'USER';
  const isAdmin = userRole === 'ADMIN';
  const roleMeta = ROLE_META[userRole] || ROLE_META.USER;
  const RoleIcon = roleMeta.icon;

  // 2.1: refresh manuale — invalida le query della dashboard per forzare il refetch.
  const queryClient = useQueryClient();
  const isFetching = useIsFetching();
  const handleRefresh = () =>
    ['dashboard-stats', 'classification-dist', 'cost-analytics', 'recent-docs', 'dashboard-by-ambito']
      .forEach(k => queryClient.invalidateQueries({ queryKey: [k] }));

  const { data: stats } = useQuery({ queryKey: ['dashboard-stats'], queryFn: () => api.getDashboardStats() });
  const { data: distribution } = useQuery({ queryKey: ['classification-dist'], queryFn: () => api.getClassificationDistribution() });
  const { data: costData } = useQuery({ queryKey: ['cost-analytics'], queryFn: () => api.getCostAnalytics('30d'), enabled: isAdmin });
  const { data: recentDocs } = useQuery({ queryKey: ['recent-docs'], queryFn: () => api.getRecentDocuments() });
  const { data: byAmbito } = useQuery({ queryKey: ['dashboard-by-ambito'], queryFn: () => api.getDashboardByAmbito() });

  const chartDistribution = (distribution || []).map((d) => ({
    name: d.category || 'Altro',
    value: d.count,
    fill: CATEGORY_COLORS[d.category] || '#64748b',
  }));

  const dailyCosts = costData?.dailyCosts || [];
  const scopedDept = stats?.scopedToDipartimento;
  const goDocs = (qs) => navigate(`/${tenantSlug}/documents?${qs}`);

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1>Dashboard</h1>
          <p>Panoramica del sistema di analisi documentale</p>
        </div>
        <button onClick={handleRefresh} disabled={isFetching > 0} title="Aggiorna i dati"
          style={{
            display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
            padding: '7px 12px', borderRadius: 4, cursor: isFetching > 0 ? 'default' : 'pointer',
            fontSize: '0.8rem', background: 'rgba(0,102,204,0.08)', border: '1px solid rgba(0,102,204,0.3)',
            color: 'var(--accent-purple)', opacity: isFetching > 0 ? 0.6 : 1,
          }}>
          <RefreshCw size={15} style={{ animation: isFetching > 0 ? 'spin 1s linear infinite' : 'none' }} /> Aggiorna
        </button>
      </div>

      {/* Role Scope Banner */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 'var(--space-md)',
        padding: 'var(--space-md) var(--space-lg)', marginBottom: 'var(--space-xl)',
        borderRadius: 'var(--radius-md)', background: roleMeta.bg,
        border: `1px solid ${roleMeta.color}33`,
      }}>
        <RoleIcon size={20} style={{ color: roleMeta.color, flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <span style={{ fontWeight: 700, color: roleMeta.color, fontSize: 'var(--font-size-sm)' }}>
            {roleMeta.label}
          </span>
          <span style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)', marginLeft: 8 }}>
            {roleMeta.desc}
          </span>
          {scopedDept && (
            <span style={{ marginLeft: 8, fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
              · Dipartimento ID: {scopedDept}
            </span>
          )}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="stats-grid">
        <div className="glass-card stat-card purple">
          <div className="stat-icon"><FileText size={22} /></div>
          <div className="stat-value">{stats?.totalDocuments || 0}</div>
          <div className="stat-label" style={{ color: 'var(--text-secondary)' }}>
            {isAdmin ? 'Documenti Totali' : 'I Tuoi Documenti'}
          </div>
        </div>
        <div className="glass-card stat-card orange">
          <div className="stat-icon"><Clock size={22} /></div>
          <div className="stat-value">{stats?.pendingReview || 0}</div>
          <div className="stat-label" style={{ color: 'var(--text-secondary)' }}>In Revisione</div>
        </div>
        <div className="glass-card stat-card green">
          <div className="stat-icon"><CheckCircle size={22} /></div>
          <div className="stat-value">{stats?.completed || 0}</div>
          <div className="stat-label" style={{ color: 'var(--text-secondary)' }}>Completati</div>
        </div>
        <div className="glass-card stat-card cyan">
          <div className="stat-icon"><Brain size={22} /></div>
          <div className="stat-value">{stats?.avgConfidence || 0}%</div>
          <div className="stat-label" style={{ color: 'var(--text-secondary)' }}>Confidenza Media</div>
        </div>
        {/* Cost card — ADMIN only */}
        {isAdmin && (
          <div className="glass-card stat-card blue">
            <div className="stat-icon"><DollarSign size={22} /></div>
            <div className="stat-value">€{(stats?.totalCost || 0).toFixed(2)}</div>
            <div className="stat-label" style={{ color: 'var(--text-secondary)' }}>Costi Totali</div>
          </div>
        )}
        <div className="glass-card stat-card red">
          <div className="stat-icon"><AlertTriangle size={22} /></div>
          <div className="stat-value">{stats?.failed || 0}</div>
          <div className="stat-label" style={{ color: 'var(--text-secondary)' }}>Errori</div>
        </div>
      </div>

      {/* Review Queue + Compliance Cards */}
      {(() => {
        const rq = stats?.reviewQueues || {};
        const cp = stats?.compliance || {};
        const goTo = (qs) => navigate(`/${tenantSlug}/documents?${qs}`);

        const reviewCards = [
          { label: 'In Valutazione', value: rq.underEvaluation ?? 0, icon: Hourglass, color: '#0066cc', bg: 'rgba(0,102,204,0.12)', qs: 'reviewStatus=UNDER_EVALUATION' },
          { label: 'In Revisione',   value: rq.underReview     ?? 0, icon: Eye,      color: '#a66300', bg: 'rgba(166,99,0,0.12)',  qs: 'reviewStatus=UNDER_REVIEW' },
          { label: 'Anomalia',       value: rq.batchAnomaly    ?? 0, icon: AlertTriangle, color: '#c4314b', bg: 'rgba(196,49,75,0.12)',   qs: 'reviewStatus=BATCH_ANOMALY' },
          { label: 'Approvati',      value: rq.approved        ?? 0, icon: ThumbsUp,  color: '#008055', bg: 'rgba(0,128,85,0.12)', qs: 'reviewStatus=APPROVED' },
          { label: 'Rifiutati',      value: rq.rejected        ?? 0, icon: ThumbsDown, color: '#64748b', bg: 'rgba(100,116,139,0.12)', qs: 'reviewStatus=REJECTED' },
          { label: 'Compliance KO',  value: cp.ko              ?? 0, icon: ShieldX,   color: '#a66300', bg: 'rgba(249,115,22,0.12)',  qs: 'tab=compliance_ko' },
          { label: 'Compliance OK',  value: cp.ok              ?? 0, icon: ShieldCheck, color: '#008055', bg: 'rgba(0,128,85,0.12)', qs: 'tab=compliance_ok' },
        ];

        return (
          <div style={{ marginBottom: 'var(--space-xl)' }}>
            <h3 style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 'var(--space-md)' }}>
              Code di Revisione &amp; Compliance
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 'var(--space-md)' }}>
              {reviewCards.map(({ label, value, icon: Icon, color, bg, qs }) => (
                <div
                  key={label}
                  onClick={() => goTo(qs)}
                  style={{
                    background: bg,
                    border: `1px solid ${color}33`,
                    borderRadius: 'var(--radius-md)',
                    padding: 'var(--space-md)',
                    display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8,
                    cursor: 'pointer',
                    transition: 'transform 120ms, box-shadow 120ms',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = `0 4px 16px ${color}33`; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}
                >
                  <Icon size={18} style={{ color }} />
                  <div style={{ fontSize: '1.6rem', fontWeight: 700, color, lineHeight: 1 }}>{value}</div>
                  <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)', lineHeight: 1.3 }}>{label}</div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Documenti per ambito */}
      {(() => {
        const groups = [
          { key: 'dipartimenti', title: 'Dipartimenti', icon: Building2, color: '#0066cc', param: 'dipartimentoId' },
          { key: 'progetti', title: 'Progetti', icon: Briefcase, color: '#008055', param: 'progettoId' },
          { key: 'aree', title: 'Aree (Open Space)', icon: FlaskConical, color: '#0066cc', param: 'areaId' },
          { key: 'tipologie', title: 'Tipologie', icon: Tag, color: '#a66300', param: 'category' },
        ];
        const hasAny = groups.some(g => (byAmbito?.[g.key] || []).length > 0);
        if (!hasAny) return null;
        return (
          <div style={{ marginBottom: 'var(--space-xl)' }}>
            <h3 style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 'var(--space-md)' }}>
              Documenti per ambito
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 'var(--space-md)' }}>
              {groups.map(g => {
                const items = byAmbito?.[g.key] || [];
                const Icon = g.icon;
                return (
                  <div key={g.key} className="glass-card" style={{ padding: 'var(--space-md)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 'var(--space-sm)' }}>
                      <Icon size={16} style={{ color: g.color }} />
                      <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>{g.title}</span>
                      <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{items.length}</span>
                    </div>
                    {items.length === 0 ? (
                      <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', margin: 0 }}>Nessuno</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {items.map(it => (
                          <div key={it.id} onClick={() => goDocs(`${g.param}=${encodeURIComponent(it.id)}`)}
                            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px', borderRadius: 4, cursor: 'pointer' }}
                            onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-glass)'}
                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' }} title={it.nome}>{it.nome}</span>
                            <span style={{ fontWeight: 700, color: g.color, fontSize: 'var(--font-size-xs)' }}>{it.count}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Charts Row */}
      <div className="content-grid two-cols" style={{ marginBottom: 'var(--space-xl)' }}>
        {/* Classification Distribution */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 style={{ marginBottom: 'var(--space-lg)', fontSize: 'var(--font-size-md)', fontWeight: 700 }}>
            Distribuzione Classificazioni
            {!isAdmin && <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontWeight: 400, marginLeft: 8 }}>· scopato al tuo dipartimento</span>}
          </h3>
          {chartDistribution.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={chartDistribution} cx="50%" cy="50%" innerRadius={60} outerRadius={100}
                  dataKey="value" paddingAngle={3} stroke="none">
                  {chartDistribution.map((entry, i) => (
                    <Cell key={i} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', borderRadius: 4, color: 'var(--text-primary)' }}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty-state" style={{ padding: 'var(--space-xl)' }}>
              <p>Nessun dato di classificazione disponibile</p>
            </div>
          )}
          {/* Legend */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px', justifyContent: 'center' }}>
            {chartDistribution.map((d) => (
              <span key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', color: 'var(--text-primary)' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: d.fill, display: 'inline-block', flexShrink: 0 }} />
                {d.name} ({d.value})
              </span>
            ))}
          </div>
        </div>

        {/* Cost Trend — ADMIN only | Role Summary for non-ADMIN */}
        {isAdmin ? (
          <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
            <h3 style={{ marginBottom: 'var(--space-lg)', fontSize: 'var(--font-size-md)', fontWeight: 700 }}>
              Andamento Costi (30gg)
            </h3>
            {dailyCosts.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={dailyCosts}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-secondary)" />
                  <XAxis dataKey="date" tick={{ fill: 'var(--text-tertiary)', fontSize: 12 }}
                    tickFormatter={(v) => v.slice(5)} stroke="var(--border-primary)" />
                  <YAxis tick={{ fill: 'var(--text-tertiary)', fontSize: 12 }} stroke="var(--border-primary)"
                    tickFormatter={(v) => `€${v.toFixed(2)}`} />
                  <Tooltip
                    contentStyle={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', borderRadius: 4, color: 'var(--text-primary)' }}
                    formatter={(v) => [`€${v.toFixed(4)}`, 'Costo']}
                  />
                  <Bar dataKey="cost" fill="url(#costGradient)" radius={[4, 4, 0, 0]} />
                  <defs>
                    <linearGradient id="costGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0066cc" />
                      <stop offset="100%" stopColor="#0066cc" />
                    </linearGradient>
                  </defs>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="empty-state" style={{ padding: 'var(--space-xl)' }}>
                <p>Nessun dato di costo disponibile</p>
              </div>
            )}
          </div>
        ) : (
          /* Non-admin: show role summary card instead of costs */
          <div className="glass-card" style={{ padding: 'var(--space-lg)', display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
            <h3 style={{ fontSize: 'var(--font-size-md)', fontWeight: 700, margin: 0 }}>Riepilogo Attività</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
              {[
                { label: 'Completati', value: stats?.completed || 0, color: 'var(--accent-green)' },
                { label: 'In Revisione', value: stats?.pendingReview || 0, color: 'var(--accent-yellow)' },
                { label: 'Errori', value: stats?.failed || 0, color: 'var(--accent-red)' },
                { label: 'Confidenza', value: `${stats?.avgConfidence || 0}%`, color: 'var(--accent-cyan)' },
              ].map(({ label, value, color }) => (
                <div key={label} style={{ padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', background: 'var(--bg-glass)', border: '1px solid var(--border-secondary)', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.8rem', fontWeight: 700, color }}>{value}</div>
                  <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 4 }}>{label}</div>
                </div>
              ))}
            </div>
            <div style={{ padding: 'var(--space-sm) var(--space-md)', borderRadius: 'var(--radius-sm)', background: 'rgba(0,102,204,0.06)', border: '1px solid rgba(0,102,204,0.15)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
              <Building2 size={12} style={{ display: 'inline', marginRight: 4, color: 'var(--accent-purple)', verticalAlign: 'middle' }} />
              I dati mostrati sono filtrati in base al tuo profilo e dipartimento assegnato.
            </div>
          </div>
        )}
      </div>

      {/* Recent Documents */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
        <h3 style={{ marginBottom: 'var(--space-lg)', fontSize: 'var(--font-size-md)', fontWeight: 700 }}>
          {isAdmin ? 'Documenti Recenti' : 'I Tuoi Documenti Recenti'}
        </h3>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Documento</th>
                <th>Categoria</th>
                <th>Stato</th>
                <th>Validazione</th>
                <th>Data</th>
              </tr>
            </thead>
            <tbody>
              {(recentDocs || []).map((doc) => (
                <tr key={doc.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                      <FileText size={16} style={{ color: 'var(--accent-purple)', flexShrink: 0 }} />
                      <span style={{ fontWeight: 500 }}>{doc.originalName}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`badge badge-${doc.finalCategory ? 'purple' : 'gray'}`}>
                      {doc.finalCategory || 'Non classificato'}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${doc.status === 'COMPLETED' ? 'badge-green' : doc.status === 'FAILED' ? 'badge-red' : 'badge-yellow'}`}>
                      {doc.status}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${doc.validationStatus === 'PASSED' ? 'badge-green' : doc.validationStatus === 'FAILED' ? 'badge-red' : 'badge-gray'}`}>
                      {doc.validationStatus}
                    </span>
                  </td>
                  <td style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-sm)' }}>
                    {new Date(doc.createdAt).toLocaleDateString('it-IT')}
                  </td>
                </tr>
              ))}
              {(!recentDocs || recentDocs.length === 0) && (
                <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: 'var(--space-xl)' }}>
                  Nessun documento caricato
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

