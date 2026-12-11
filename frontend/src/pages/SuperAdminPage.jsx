import { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { PlusCircle, Server, Activity, Users, Trash2, Power, PowerOff, ChevronDown, ChevronRight, Shield, Eye, User, KeyRound, Edit3, Save, X, Archive, RotateCcw, AlertTriangle, Loader2, Copy, FileText, Search, DollarSign, TrendingUp, BarChart3, ClipboardList, Library, Sparkles } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';
import { useUIStore } from '../stores/uiStore.js';
import { useAuthStore } from '../stores/authStore.js';
import BrandingSection from '../components/superadmin/BrandingSection.jsx';
import SystemConfigSection from '../components/superadmin/SystemConfigSection.jsx';
import CurrencySection from '../components/superadmin/CurrencySection.jsx';
import CostSimulation from '../components/costs/CostSimulation.jsx';
import { useSearchParams } from 'react-router-dom';

const ROLE_CONFIG = {
  ADMIN:    { label: 'Admin',    icon: Shield,        color: '#0066cc', bg: 'rgba(0,102,204,0.15)' },
  AUDITOR:  { label: 'Auditor', icon: ClipboardList,  color: '#a66300', bg: 'rgba(166,99,0,0.15)' },
  REVIEWER: { label: 'Reviewer', icon: Eye,           color: '#0066cc', bg: 'rgba(0,102,204,0.15)' },
  USER:     { label: 'User',     icon: User,          color: '#008055', bg: 'rgba(0,128,85,0.15)' },
};

/** Modal to edit an existing tenant user */
function EditUserModal({ user, tenant, onClose, onSaved }) {
  const [form, setForm] = useState({
    role: user.role,
    displayName: user.displayName,
    email: user.email || '',
    canViewAllDocuments: user.canViewAllDocuments || false,
    dipartimentoId: user.dipartimentoId || '',
    progettoId: user.progettoId || '',
  });

  const { data: dipartimenti = [] } = useQuery({
    queryKey: ['superadmin', 'dipartimenti', tenant.slug],
    queryFn: async () => {
      // Fetch dipartimenti for this tenant via the tenant's API
      // We use api._request with a special header override by making a direct fetch
      const token = localStorage.getItem('documind_token');
      const res = await fetch('/api/catalog/dipartimenti', {
        headers: { Authorization: `Bearer ${token}`, 'x-tenant-slug': tenant.slug }
      });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!tenant.slug,
  });

  const { data: progetti = [] } = useQuery({
    queryKey: ['superadmin', 'progetti', tenant.slug, form.dipartimentoId],
    queryFn: async () => {
      const token = localStorage.getItem('documind_token');
      const res = await fetch(`/api/catalog/dipartimenti/${form.dipartimentoId}/progetti`, {
        headers: { Authorization: `Bearer ${token}`, 'x-tenant-slug': tenant.slug }
      });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!form.dipartimentoId,
  });

  const showToast = useUIStore(s => s.showToast);
  const saveMutation = useMutation({
    mutationFn: () => api.updateTenantUser(tenant.slug, user.id, {
      role: form.role,
      displayName: form.displayName,
      email: form.email || null,
      canViewAllDocuments: form.canViewAllDocuments,
      dipartimentoId: form.dipartimentoId || null,
      progettoId: form.progettoId || null,
    }),
    onSuccess: () => { 
      showToast('Utente aggiornato con successo', 'success');
      onSaved(); 
      onClose(); 
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const needsDept = ['USER', 'REVIEWER'].includes(form.role);

  const modalContent = (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, backdropFilter: 'blur(4px)' }}
      onClick={onClose}>
      <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 480, width: '90%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)' }}>
          <h3 style={{ margin: 0 }}>Modifica Utente: {user.username}</h3>
          <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }} onClick={onClose}><X size={18} /></button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>Nome Completo</label>
            <input className="form-input" value={form.displayName} onChange={e => setForm({ ...form, displayName: e.target.value })} />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>Email</label>
            <input className="form-input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>Ruolo</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {Object.entries(ROLE_CONFIG).map(([key, cfg]) => {
                const RIcon = cfg.icon;
                const isSelected = form.role === key;
                return (
                  <button key={key} type="button" onClick={() => setForm({ ...form, role: key, dipartimentoId: ['ADMIN', 'AUDITOR'].includes(key) ? '' : form.dipartimentoId })}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600, border: '1.5px solid', borderColor: isSelected ? cfg.color : 'var(--border-primary)', background: isSelected ? cfg.bg : 'transparent', color: isSelected ? cfg.color : 'var(--text-tertiary)', transition: 'all 150ms ease' }}>
                    <RIcon size={14} /> {cfg.label}
                  </button>
                );
              })}
            </div>
          </div>

          {needsDept && (
            <>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>
                  Dipartimento {needsDept ? '*' : ''}
                </label>
                <select className="form-select" value={form.dipartimentoId} onChange={e => setForm({ ...form, dipartimentoId: e.target.value, progettoId: '' })}>
                  <option value="">— Seleziona Dipartimento —</option>
                  {dipartimenti.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
                </select>
              </div>
              {form.dipartimentoId && (
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>Progetto (opzionale)</label>
                  <select className="form-select" value={form.progettoId} onChange={e => setForm({ ...form, progettoId: e.target.value })}>
                    <option value="">— Nessun Progetto —</option>
                    {progetti.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                  </select>
                </div>
              )}
            </>
          )}

          {form.role === 'USER' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input type="checkbox" id="edit-canView" checked={form.canViewAllDocuments} onChange={e => setForm({ ...form, canViewAllDocuments: e.target.checked })} style={{ cursor: 'pointer', width: '16px', height: '16px' }} />
              <label htmlFor="edit-canView" style={{ fontSize: 'var(--font-size-sm)', cursor: 'pointer', margin: 0, color: 'var(--text-secondary)' }}>
                Visibilità globale documenti
              </label>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'var(--space-lg)', justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button className="btn btn-primary"
            disabled={saveMutation.isPending || (needsDept && (!form.dipartimentoId || (progetti.length > 0 && !form.progettoId)))}
            onClick={() => saveMutation.mutate()}>
            {saveMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <><Save size={14} /> Salva</>}
          </button>
        </div>
      </div>
    </div>
  );

  // createPortal monta la modale su document.body, bypassando qualsiasi
  // stacking context (transform/filter/will-change) dei componenti padre
  return createPortal(modalContent, document.body);
}

function TenantUserSection({ tenant, isSuperAdmin }) {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState({ username: '', password: '', displayName: '', email: '', role: 'USER', dipartimentoId: '', progettoId: '' });

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['superadmin', 'users', tenant.slug],
    queryFn: () => api.getTenantUsers(tenant.slug),
    enabled: tenant.isActive,
  });

  const { data: dipartimenti = [] } = useQuery({
    queryKey: ['superadmin', 'dipartimenti', tenant.slug],
    queryFn: async () => {
      const token = localStorage.getItem('documind_token');
      const res = await fetch('/api/catalog/dipartimenti', {
        headers: { Authorization: `Bearer ${token}`, 'x-tenant-slug': tenant.slug }
      });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: tenant.isActive && showForm,
  });

  const { data: progetti = [] } = useQuery({
    queryKey: ['superadmin', 'progetti', tenant.slug, form.dipartimentoId],
    queryFn: async () => {
      const token = localStorage.getItem('documind_token');
      const res = await fetch(`/api/catalog/dipartimenti/${form.dipartimentoId}/progetti`, {
        headers: { Authorization: `Bearer ${token}`, 'x-tenant-slug': tenant.slug }
      });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!form.dipartimentoId && showForm,
  });

  const showToast = useUIStore(s => s.showToast);
  const createUser = useMutation({
    mutationFn: (data) => api.createTenantUser(tenant.slug, data),
    onSuccess: () => {
      showToast('Utente creato con successo', 'success');
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'users', tenant.slug] });
      setForm({ username: '', password: '', displayName: '', email: '', role: 'USER', dipartimentoId: '', progettoId: '' });
      setShowForm(false);
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const deleteUser = useMutation({
    mutationFn: (userId) => api.deleteTenantUser(tenant.slug, userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['superadmin', 'users', tenant.slug] }),
    onError: (err) => alert(err.message),
  });

  const resetPassword = useMutation({
    mutationFn: ({ userId, password }) => api.resetTenantUserPassword(tenant.slug, userId, password),
    onSuccess: () => alert('Password aggiornata con successo!'),
    onError: (err) => alert(err.message),
  });

  const handleResetPassword = (user) => {
    const newPwd = prompt(`Nuova password per "${user.username}":`);
    if (newPwd && newPwd.length >= 4) {
      resetPassword.mutate({ userId: user.id, password: newPwd });
    } else if (newPwd !== null) {
      alert('La password deve essere di almeno 4 caratteri.');
    }
  };

  const needsDept = ['USER', 'REVIEWER'].includes(form.role);

  if (!tenant.isActive) {
    return <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', fontStyle: 'italic' }}>Tenant disattivato — attivalo per gestire gli utenti.</p>;
  }

  return (
    <div style={{ marginTop: '1rem' }}>
      {/* User list */}
      {isLoading ? (
        <div className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />
      ) : users.length === 0 ? (
        <p style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>Nessun utente creato.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
          {users.map((u) => {
            const rc = ROLE_CONFIG[u.role] || ROLE_CONFIG.USER;
            const RoleIcon = rc.icon;
            return (
              <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.6rem 0.8rem', borderRadius: '8px', background: 'var(--bg-glass)', border: '1px solid var(--border-secondary)' }}>
                <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--gradient-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 700, color: '#fff', flexShrink: 0 }}>
                  {u.displayName?.charAt(0)?.toUpperCase() || '?'}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>{u.displayName}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                    @{u.username}{u.email ? ` · ${u.email}` : ''}{u.dipartimento ? ` · ${u.dipartimento.nome}` : ''}
                  </div>
                </div>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 10px', borderRadius: 4, fontSize: '0.78rem', fontWeight: 600, background: rc.bg, color: rc.color }}>
                  <RoleIcon size={12} /> {rc.label}
                </span>
                {isSuperAdmin && (
                  <>
                    <button style={{ width: 28, height: 28, background: 'rgba(0,102,204,0.1)', border: '1px solid rgba(0,102,204,0.2)', color: 'var(--accent-purple)', cursor: 'pointer', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      title="Modifica utente" onClick={() => setEditingUser(u)}>
                      <Edit3 size={14} />
                    </button>
                    <button style={{ width: 28, height: 28, background: 'rgba(166,99,0,0.1)', border: '1px solid rgba(166,99,0,0.2)', color: 'var(--accent-yellow)', cursor: 'pointer', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      title="Reimposta password" onClick={() => handleResetPassword(u)}>
                      <KeyRound size={14} />
                    </button>
                    <button style={{ width: 28, height: 28, background: 'rgba(196,49,75,0.1)', border: '1px solid rgba(196,49,75,0.2)', color: 'var(--accent-red)', cursor: 'pointer', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      title="Elimina utente" onClick={() => { if (confirm(`Eliminare l'utente "${u.username}"?`)) deleteUser.mutate(u.id); }}>
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add user toggle */}
      {isSuperAdmin && !showForm ? (
        <button className="btn btn-secondary" style={{ fontSize: '0.8rem', padding: '6px 14px' }} onClick={() => setShowForm(true)}>
          <PlusCircle size={14} /> Aggiungi Utente
        </button>
      ) : showForm ? (
        <div style={{ padding: '1rem', borderRadius: '10px', background: 'var(--bg-glass)', border: '1px solid var(--border-primary)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>Username *</label>
              <input className="form-input" type="text" placeholder="es. mario.rossi" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>Password *</label>
              <input className="form-input" type="password" placeholder="min 6 caratteri" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>Nome Completo *</label>
              <input className="form-input" type="text" placeholder="es. Mario Rossi" value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>Email</label>
              <input className="form-input" type="email" placeholder="mario@comune.it" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
          </div>

          <div style={{ marginTop: '0.75rem' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>Ruolo</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {Object.entries(ROLE_CONFIG).map(([key, cfg]) => {
                const RIcon = cfg.icon;
                const isSelected = form.role === key;
                return (
                  <button key={key} type="button" onClick={() => setForm({ ...form, role: key, dipartimentoId: ['ADMIN', 'AUDITOR'].includes(key) ? '' : form.dipartimentoId })}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600, border: '1.5px solid', borderColor: isSelected ? cfg.color : 'var(--border-primary)', background: isSelected ? cfg.bg : 'transparent', color: isSelected ? cfg.color : 'var(--text-tertiary)', transition: 'all 150ms ease' }}>
                    <RIcon size={14} /> {cfg.label}
                  </button>
                );
              })}
            </div>
          </div>

          {needsDept && (
            <div style={{ marginTop: '0.75rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent-yellow)', marginBottom: 4, display: 'block' }}>
                  Dipartimento * (obbligatorio)
                </label>
                <select className="form-select" value={form.dipartimentoId} onChange={e => setForm({ ...form, dipartimentoId: e.target.value, progettoId: '' })}>
                  <option value="">— Seleziona Dipartimento —</option>
                  {dipartimenti.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
                </select>
                {dipartimenti.length === 0 && <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Nessun dipartimento nel tenant</span>}
              </div>
              {form.dipartimentoId && (
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, display: 'block' }}>Progetto (opzionale)</label>
                  <select className="form-select" value={form.progettoId} onChange={e => setForm({ ...form, progettoId: e.target.value })}>
                    <option value="">— Nessun Progetto —</option>
                    {progetti.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                  </select>
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', justifyContent: 'flex-end' }}>
            <button className="btn btn-secondary" style={{ fontSize: '0.8rem', padding: '6px 14px' }}
              onClick={() => { setShowForm(false); setForm({ username: '', password: '', displayName: '', email: '', role: 'USER', dipartimentoId: '', progettoId: '' }); }}>
              Annulla
            </button>
            <button className="btn btn-primary" style={{ fontSize: '0.8rem', padding: '6px 14px' }}
              disabled={createUser.isPending || !form.username || !form.password || !form.displayName || (needsDept && (!form.dipartimentoId || (progetti.length > 0 && !form.progettoId)))}
              onClick={() => createUser.mutate({ ...form, dipartimentoId: form.dipartimentoId || null, progettoId: form.progettoId || null })}>
              {createUser.isPending ? <Loader2 size={14} className="animate-spin" /> : 'Crea Utente'}
            </button>
          </div>
        </div>
      ) : null}

      {editingUser && (
        <EditUserModal
          user={editingUser}
          tenant={tenant}
          onClose={() => setEditingUser(null)}
          onSaved={() => queryClient.invalidateQueries({ queryKey: ['superadmin', 'users', tenant.slug] })}
        />
      )}
    </div>
  );
}

function CopyModal({ template, tenants, onClose }) {
  const [selected, setSelected] = useState([]);
  const showToast = useUIStore(s => s.showToast);
  const queryClient = useQueryClient();

  const copy = useMutation({
    mutationFn: () => api.copyTemplateToTenants({
      sourceSlug: template.tenantSlug,
      templateId: template.id,
      targetSlugs: selected,
    }),
    onSuccess: (data) => {
      showToast(`Template copiato in ${data.copied} tenant`, 'success');
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'templates'] });
      onClose();
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const eligible = tenants.filter(t => t.isActive && t.slug !== template.tenantSlug);

  const toggle = (slug) => setSelected(s => s.includes(slug) ? s.filter(x => x !== slug) : [...s, slug]);

  const modalContent = (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, backdropFilter: 'blur(4px)' }}
      onClick={onClose}>
      <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 440, width: '90%' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Copia template</div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginTop: 2 }}>
              <strong style={{ color: 'var(--accent-cyan)' }}>{template.name}</strong> · {template.category}
            </div>
          </div>
          <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }} onClick={onClose}><X size={16} /></button>
        </div>

        <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginBottom: 8 }}>
          Seleziona tenant destinazione (sovrascrive se esiste già)
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflowY: 'auto', marginBottom: 'var(--space-lg)' }}>
          {eligible.length === 0 && <div style={{ color: 'var(--text-tertiary)', fontSize: '0.82rem', padding: 8 }}>Nessun altro tenant attivo.</div>}
          {eligible.map(t => (
            <label key={t.slug} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '6px 10px', borderRadius: 4, background: selected.includes(t.slug) ? 'rgba(0,102,204,0.08)' : 'transparent', border: `1px solid ${selected.includes(t.slug) ? 'rgba(0,102,204,0.3)' : 'transparent'}` }}>
              <input type="checkbox" checked={selected.includes(t.slug)} onChange={() => toggle(t.slug)} style={{ width: 14, height: 14 }} />
              <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{t.nome}</span>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginLeft: 'auto', fontFamily: 'monospace' }}>/{t.slug}/</span>
            </label>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button className="btn btn-primary" disabled={selected.length === 0 || copy.isPending} onClick={() => copy.mutate()}>
            {copy.isPending ? <Loader2 size={14} className="animate-spin" /> : <><Copy size={14} /> Copia in {selected.length} tenant</>}
          </button>
        </div>
      </div>
    </div>
  );
  return createPortal(modalContent, document.body);
}

// ─── Platform Cost Analytics ─────────────────────────────────────────────────

const TENANT_COLORS = ['#0066cc','#2a8a8a','#a66300','#7a5195','#5c6f82','#b04a5a','#3d7a3d','#8c6d1f','#2f5d8c','#9a7b4f'];
const PERIOD_LABELS = { '7d': '7 giorni', '30d': '30 giorni', '90d': '90 giorni', '365d': '365 giorni' };

function PlatformCostsSection({ defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [period, setPeriod] = useState('30d');

  const { data, isLoading } = useQuery({
    queryKey: ['superadmin', 'costs', period],
    queryFn: () => api.getSuperAdminCosts(period),
    enabled: open,
    staleTime: 60000,
  });

  const tenants = data?.tenants || [];
  // Top 10 per il grafico a barre
  const chartData = tenants.slice(0, 10).map((t, i) => ({
    name: t.nome.length > 18 ? t.nome.slice(0, 16) + '…' : t.nome,
    slug: t.slug,
    cost: t.totalCost,
    fill: TENANT_COLORS[i % TENANT_COLORS.length],
  }));

  return (
    <div className="glass-card" style={{ marginBottom: 'var(--space-xl)', overflow: 'hidden' }}>
      {/* Header collassabile */}
      <div
        style={{ padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
        onClick={() => setOpen(o => !o)}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 32, height: 32, borderRadius: 4, background: 'rgba(0,102,204,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <DollarSign size={16} style={{ color: '#0066cc' }} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Platform Cost Analytics</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
              Costi LLM/OCR aggregati per tutti i tenant
              {data && !isLoading && (
                <span style={{ marginLeft: 8, color: '#0066cc', fontWeight: 600 }}>
                  totale €{(data.platformTotal || 0).toFixed(4)} · {PERIOD_LABELS[period]}
                </span>
              )}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {open && (
            <select
              className="form-select"
              value={period}
              style={{ width: 'auto', fontSize: '0.8rem', padding: '4px 8px' }}
              onClick={e => e.stopPropagation()}
              onChange={e => setPeriod(e.target.value)}
            >
              {Object.entries(PERIOD_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          )}
          {open ? <ChevronDown size={18} style={{ color: 'var(--text-tertiary)' }} /> : <ChevronRight size={18} style={{ color: 'var(--text-tertiary)' }} />}
        </div>
      </div>

      {open && (
        <div style={{ borderTop: '1px solid var(--border-primary)', padding: '1.25rem 1.5rem' }}>
          {isLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
              <Loader2 size={24} className="animate-spin" style={{ color: 'var(--text-tertiary)' }} />
            </div>
          ) : (
            <>
              {/* KPI cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--space-md)', marginBottom: 'var(--space-xl)' }}>
                <div className="glass-card stat-card purple" style={{ padding: 'var(--space-md)' }}>
                  <div className="stat-icon"><DollarSign size={18} /></div>
                  <div className="stat-value" style={{ fontSize: '1.4rem' }}>€{(data?.platformTotal || 0).toFixed(4)}</div>
                  <div className="stat-label">Costo Totale Platform</div>
                </div>
                <div className="glass-card stat-card blue" style={{ padding: 'var(--space-md)' }}>
                  <div className="stat-icon"><BarChart3 size={18} /></div>
                  <div className="stat-value" style={{ fontSize: '1.4rem' }}>{(data?.platformTokens || 0).toLocaleString('it-IT')}</div>
                  <div className="stat-label">Token Totali</div>
                </div>
                <div className="glass-card stat-card green" style={{ padding: 'var(--space-md)' }}>
                  <div className="stat-icon"><TrendingUp size={18} /></div>
                  <div className="stat-value" style={{ fontSize: '1.4rem' }}>{data?.tenantCount || 0}</div>
                  <div className="stat-label">Tenant Monitorati</div>
                </div>
              </div>

              {/* Bar chart: costo per tenant */}
              {chartData.length > 0 && (
                <div style={{ marginBottom: 'var(--space-xl)' }}>
                  <h4 style={{ marginBottom: 'var(--space-md)', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                    Costo per Tenant {tenants.length > 10 ? `(top 10 di ${tenants.length})` : ''}
                  </h4>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={chartData} margin={{ bottom: 30 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-secondary)" />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: 'var(--text-tertiary)', fontSize: 12 }}
                        stroke="var(--border-primary)"
                        angle={-30}
                        textAnchor="end"
                        interval={0}
                      />
                      <YAxis
                        tick={{ fill: 'var(--text-tertiary)', fontSize: 12 }}
                        stroke="var(--border-primary)"
                        tickFormatter={v => `€${v.toFixed(3)}`}
                      />
                      <Tooltip
                        contentStyle={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)', borderRadius: 4, color: 'var(--text-primary)' }}
                        formatter={(v, _, props) => [`€${v.toFixed(4)}`, props.payload.slug]}
                        labelFormatter={() => ''}
                      />
                      <Bar dataKey="cost" radius={[4, 4, 0, 0]}>
                        {chartData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Tabella dettaglio */}
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Tenant</th>
                      <th>Stato</th>
                      <th style={{ textAlign: 'right' }}>Operazioni</th>
                      <th style={{ textAlign: 'right' }}>Token</th>
                      <th style={{ textAlign: 'right' }}>Costo Totale</th>
                      <th>Provider principali</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tenants.map((t, i) => {
                      const topProviders = Object.entries(t.byProvider || {})
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 2);
                      return (
                        <tr key={t.slug} style={{ opacity: t.error ? 0.5 : 1 }}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ width: 8, height: 8, borderRadius: '50%', background: TENANT_COLORS[i % TENANT_COLORS.length], flexShrink: 0 }} />
                              <div>
                                <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{t.nome}</div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>/{t.slug}/</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className={`badge ${t.isActive ? 'badge-green' : 'badge-red'}`} style={{ fontSize: '0.78rem' }}>
                              {t.isActive ? 'Attivo' : 'Inattivo'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>{t.operationCount.toLocaleString('it-IT')}</td>
                          <td style={{ textAlign: 'right', fontFamily: 'monospace', fontSize: '0.8rem' }}>{t.totalTokens.toLocaleString('it-IT')}</td>
                          <td style={{ textAlign: 'right' }}>
                            <span style={{ fontWeight: 700, fontFamily: 'monospace', color: t.totalCost > 0 ? 'var(--accent-purple)' : 'var(--text-tertiary)' }}>
                              €{t.totalCost.toFixed(4)}
                            </span>
                          </td>
                          <td>
                            {topProviders.length > 0 ? (
                              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                {topProviders.map(([prov, cost]) => (
                                  <span key={prov} style={{ fontSize: '0.78rem', padding: '2px 6px', borderRadius: 4, background: 'rgba(0,102,204,0.1)', color: '#0066cc', fontWeight: 600 }}>
                                    {prov} €{cost.toFixed(4)}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>—</span>
                            )}
                            {t.error && <span style={{ fontSize: '0.78rem', color: 'var(--accent-red)' }}>{t.error}</span>}
                          </td>
                        </tr>
                      );
                    })}
                    {tenants.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: 'var(--space-xl)' }}>
                          Nessun dato disponibile per il periodo selezionato
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Template Library ─────────────────────────────────────────────────────────

function TemplatLibrarySection({ tenants, isSuperAdmin, defaultOpen = false }) {
  const queryClient = useQueryClient();
  const showToast = useUIStore(s => s.showToast);
  const [open, setOpen] = useState(defaultOpen);
  const [search, setSearch] = useState('');
  const [copyTarget, setCopyTarget] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null); // { id, tenantSlug }

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['superadmin', 'templates'],
    queryFn: () => api.getAllTenantTemplates(),
    enabled: open,
    staleTime: 30000,
  });

  const deleteTemplate = useMutation({
    mutationFn: ({ tenantSlug, id }) => api.deleteSuperAdminTemplate(tenantSlug, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'templates'] });
      setDeleteConfirm(null);
      showToast('Template eliminato', 'info');
    },
    onError: (err) => { showToast(err.message, 'error'); setDeleteConfirm(null); },
  });

  const templates = data?.templates || [];

  const filtered = useMemo(() => {
    if (!search.trim()) return templates;
    const q = search.toLowerCase();
    return templates.filter(t =>
      t.name.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.tenantNome.toLowerCase().includes(q)
    );
  }, [templates, search]);

  return (
    <div style={{ marginTop: '2.5rem' }}>
      <div
        onClick={() => { setOpen(o => !o); }}
        style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', padding: '0.75rem 0', borderTop: '1px solid var(--border-primary)' }}>
        {open ? <ChevronDown size={18} style={{ color: 'var(--text-tertiary)' }} /> : <ChevronRight size={18} style={{ color: 'var(--text-tertiary)' }} />}
        <FileText size={18} style={{ color: 'var(--accent-cyan)' }} />
        <span style={{ fontWeight: 700, fontSize: '1rem' }}>Template Library</span>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginLeft: 4 }}>Gestione e copia template tra tenant</span>
        {data && <span style={{ marginLeft: 'auto', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>{data.total} template in {tenants.filter(t => t.isActive).length} tenant</span>}
      </div>

      {open && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)', marginTop: 'var(--space-sm)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', marginBottom: 'var(--space-md)' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)', pointerEvents: 'none' }} />
              <input className="form-input" placeholder="Cerca per nome, categoria, tenant…" value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 30, fontSize: '0.82rem' }} />
            </div>
            <button className="btn btn-secondary" style={{ fontSize: '0.82rem', padding: '6px 12px', flexShrink: 0 }} onClick={() => refetch()}>
              Aggiorna
            </button>
          </div>

          {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}><div className="spinner" /></div>}

          {!isLoading && filtered.length === 0 && (
            <div style={{ textAlign: 'center', padding: 32, color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
              {templates.length === 0 ? 'Nessun template trovato nei tenant attivi.' : 'Nessun template corrisponde alla ricerca.'}
            </div>
          )}

          {!isLoading && filtered.length > 0 && (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-primary)' }}>
                  {['Nome', 'Categoria', 'Tenant', 'Strategia', ''].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '6px 10px', color: 'var(--text-tertiary)', fontWeight: 600, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(t => (
                  <tr key={`${t.tenantSlug}-${t.id}`} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '8px 10px', fontWeight: 600, color: 'var(--text-primary)' }}>{t.name}</td>
                    <td style={{ padding: '8px 10px' }}>
                      <span style={{ background: 'rgba(0,102,204,0.12)', color: 'var(--accent-blue)', border: '1px solid rgba(0,102,204,0.25)', borderRadius: 4, padding: '1px 7px', fontSize: '0.78rem' }}>{t.category}</span>
                    </td>
                    <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>{t.tenantNome}</td>
                    <td style={{ padding: '8px 10px', color: 'var(--text-tertiary)', fontFamily: 'monospace', fontSize: '0.78rem' }}>{t.extractionStrategy || 'AUTO'}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                      {isSuperAdmin && (
                        deleteConfirm?.id === t.id && deleteConfirm?.tenantSlug === t.tenantSlug ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: '0.78rem', color: 'var(--accent-red)' }}>Eliminare?</span>
                            <button
                              className="btn btn-danger"
                              style={{ fontSize: '0.78rem', padding: '3px 10px' }}
                              disabled={deleteTemplate.isPending}
                              onClick={() => deleteTemplate.mutate({ tenantSlug: t.tenantSlug, id: t.id })}>
                              Sì
                            </button>
                            <button
                              className="btn btn-secondary"
                              style={{ fontSize: '0.78rem', padding: '3px 10px' }}
                              onClick={() => setDeleteConfirm(null)}>
                              No
                            </button>
                          </span>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <button
                              className="btn btn-secondary"
                              style={{ fontSize: '0.78rem', padding: '3px 10px', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                              onClick={() => setCopyTarget(t)}>
                              <Copy size={11} /> Copia in →
                            </button>
                            <button
                              className="btn btn-secondary"
                              style={{ fontSize: '0.78rem', padding: '3px 8px', display: 'inline-flex', alignItems: 'center', color: 'var(--accent-red)' }}
                              onClick={() => setDeleteConfirm({ id: t.id, tenantSlug: t.tenantSlug })}>
                              <Trash2 size={11} />
                            </button>
                          </span>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {copyTarget && (
        <CopyModal template={copyTarget} tenants={tenants} onClose={() => setCopyTarget(null)} />
      )}
    </div>
  );
}

// ─── Audit Log Section ────────────────────────────────────────────────────────
function AuditLogSection({ defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ['superadmin', 'audit', page],
    queryFn: () => api.getSuperAdminAudit({ page, limit: 50 }),
    keepPreviousData: true,
    enabled: open,
  });

  return (
    <div style={{ marginTop: '2.5rem' }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', padding: '0.75rem 0', borderTop: '1px solid var(--border-primary)' }}>
        {open ? <ChevronDown size={18} style={{ color: 'var(--text-tertiary)' }} /> : <ChevronRight size={18} style={{ color: 'var(--text-tertiary)' }} />}
        <Shield size={18} style={{ color: 'var(--accent-purple)' }} />
        <span style={{ fontWeight: 700, fontSize: '1rem' }}>Audit Trail (Cross-Tenant)</span>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginLeft: 4 }}>Log eventi di sistema su tutti i tenant</span>
        {data && <span style={{ marginLeft: 'auto', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>{data.pagination?.totalCount ?? 0} eventi</span>}
      </div>

      {open && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)', marginTop: 'var(--space-sm)' }}>
          {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}><div className="spinner" /></div>}
          {!isLoading && (
            <>
              <div style={{ maxHeight: '420px', overflowY: 'auto', overflowX: 'auto' }}>
                <table className="data-table" style={{ minWidth: '700px' }}>
                  <thead>
                    <tr>
                      <th>Data/Ora</th>
                      <th>Tenant</th>
                      <th>Azione</th>
                      <th>Risorsa</th>
                      <th>ID Risorsa</th>
                      <th>Attore</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.data?.map((log) => (
                      <tr key={log.id}>
                        <td style={{ whiteSpace: 'nowrap' }}>{new Date(log.timestamp).toLocaleString('it-IT')}</td>
                        <td>
                          {log._tenant ? (
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <span style={{ fontWeight: 600 }}>{log._tenant.nome}</span>
                              <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>/{log._tenant.slug}/</span>
                            </div>
                          ) : 'Sistema'}
                        </td>
                        <td><span className="badge" style={{ background: 'var(--bg-secondary)' }}>{log.action}</span></td>
                        <td>{log.resourceType}</td>
                        <td style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{log.resourceId}</td>
                        <td>{log.actorId} <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>({log.actorRole || 'N/A'})</span></td>
                      </tr>
                    ))}
                    {data?.data?.length === 0 && (
                      <tr><td colSpan={6} style={{ textAlign: 'center', padding: '2rem' }}>Nessun evento registrato</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {data?.pagination?.totalPages > 1 && (
                <div style={{ padding: '1rem 0 0', display: 'flex', justifyContent: 'center', gap: '1rem' }}>
                  <button className="btn btn-secondary" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Precedente</button>
                  <span style={{ display: 'flex', alignItems: 'center', fontSize: '0.9rem' }}>Pagina {page} di {data.pagination.totalPages}</span>
                  <button className="btn btn-secondary" disabled={page >= data.pagination.totalPages} onClick={() => setPage(p => p + 1)}>Successiva</button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── License Management Section ────────────────────────────────────────────────
function LicenseSection({ defaultOpen = false }) {
  const showToast = useUIStore(s => s.showToast);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(defaultOpen);
  const [licenseKey, setLicenseKey] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['superadmin', 'license'],
    queryFn: () => api.getLicense(),
    enabled: open,
  });

  const updateLicense = useMutation({
    mutationFn: (key) => api.updateLicense(key),
    onSuccess: (res) => {
      showToast('Licenza aggiornata con successo!', 'success');
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'license'] });
      setLicenseKey('');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  return (
    <div className="glass-card" style={{ marginBottom: 'var(--space-xl)', overflow: 'hidden' }}>
      <div
        style={{ padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
        onClick={() => setOpen(o => !o)}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 32, height: 32, borderRadius: 4, background: 'rgba(0,128,85,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <KeyRound size={16} style={{ color: '#008055' }} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>License Management</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
              Stato della licenza On-Premise
            </div>
          </div>
        </div>
        <div>
          {open ? <ChevronDown size={18} style={{ color: 'var(--text-tertiary)' }} /> : <ChevronRight size={18} style={{ color: 'var(--text-tertiary)' }} />}
        </div>
      </div>

      {open && (
        <div style={{ borderTop: '1px solid var(--border-primary)', padding: '1.25rem 1.5rem' }}>
          {isLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
              <Loader2 size={24} className="animate-spin" style={{ color: 'var(--text-tertiary)' }} />
            </div>
          ) : data?.enforced === false ? (
            <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              Questa installazione non richiede una licenza: nessun limite sul numero di enti e di documenti.
              Il controllo di licenza è attivo solo nelle build commerciali on-prem (<code>LICENSE_ENFORCEMENT=true</code>).
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 300 }}>
                <h4 style={{ marginBottom: 12, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Stato Licenza</h4>
                {data?.valid ? (
                  <div style={{ padding: '1rem', background: 'rgba(0,128,85,0.1)', borderRadius: 4, border: '1px solid rgba(0,128,85,0.2)' }}>
                    <div style={{ color: '#008055', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                      <Shield size={18} /> Licenza Valida
                    </div>
                    {data.payload && (
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', display: 'grid', gap: 8 }}>
                        <div><span style={{ color: 'var(--text-tertiary)' }}>Cliente:</span> {data.payload.customer}</div>
                        <div><span style={{ color: 'var(--text-tertiary)' }}>Piano:</span> {data.payload.tier}</div>
                        <div><span style={{ color: 'var(--text-tertiary)' }}>Scadenza:</span> {new Date(data.payload.exp * 1000).toLocaleDateString()}</div>
                        <div><span style={{ color: 'var(--text-tertiary)' }}>Max Tenants:</span> {data.payload.maxTenants}</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ padding: '1rem', background: 'rgba(196,49,75,0.1)', borderRadius: 4, border: '1px solid rgba(196,49,75,0.2)' }}>
                    <div style={{ color: '#c4314b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <AlertTriangle size={18} /> Licenza Non Valida o Scaduta
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      {data?.error || 'Nessuna licenza presente.'}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ flex: 1, minWidth: 300 }}>
                <h4 style={{ marginBottom: 12, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Aggiorna Licenza</h4>
                <textarea
                  className="form-input"
                  rows={4}
                  placeholder="Incolla qui il codice JWT della nuova licenza..."
                  value={licenseKey}
                  onChange={(e) => setLicenseKey(e.target.value)}
                  style={{ fontFamily: 'monospace', fontSize: '0.8rem', resize: 'vertical' }}
                />
                <button
                  className="btn btn-primary"
                  style={{ marginTop: 12 }}
                  disabled={!licenseKey.trim() || updateLicense.isPending}
                  onClick={() => updateLicense.mutate(licenseKey.trim())}
                >
                  {updateLicense.isPending ? <Loader2 size={16} className="animate-spin" /> : 'Installa Licenza'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const SA_TABS = [
  { key: 'enti', label: 'Enti' },
  { key: 'costi', label: 'Costi piattaforma' },
  { key: 'preventivi', label: 'Simulazione preventivi' },
  { key: 'template', label: 'Template library' },
  { key: 'audit', label: 'Audit log' },
  { key: 'configurazione', label: 'Configurazione' },
  { key: 'branding', label: 'Branding' },
  { key: 'licenza', label: 'Licenza' },
];

export default function SuperAdminPage() {
  const queryClient = useQueryClient();
  const token = localStorage.getItem('documind_token');
  let isSuperAdmin = false;
  if (token) {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      isSuperAdmin = payload.role === 'SUPER_ADMIN';
    } catch {}
  }

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [expandedTenant, setExpandedTenant] = useState(null);
  const [editingTenant, setEditingTenant] = useState(null); // { id, nome }
  const [formData, setFormData] = useState({
    nome: '', slug: '', tipo: 'Azienda Privata', codiceFiscale: '', dbSchema: '',
    // null = non toccata dall'utente: vale il default di starterInfo (ON solo con documenti in italiano)
    includeStarterTemplates: null,
  });
  // Dialog "Applica template starter al tenant X" (Fase C)
  const [applyLibraryDialog, setApplyLibraryDialog] = useState(null); // { tenant: {...}, mode: 'skip' }
  // v1.6.1: pop-up "limite licenza maxTenants raggiunto" — { current, limit, message } | null
  const [licenseLimitInfo, setLicenseLimitInfo] = useState(null);

  // Schede della console (la scheda attiva resta nell'URL: ?tab=…)
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = SA_TABS.some((t) => t.key === searchParams.get('tab')) ? searchParams.get('tab') : 'enti';
  const setTab = (key) => setSearchParams((sp) => { const n = new URLSearchParams(sp); n.set('tab', key); return n; }, { replace: true });

  const { data: tenants, isLoading, isError, error } = useQuery({
    queryKey: ['superadmin', 'tenants'],
    queryFn: () => api.getTenants(),
    retry: false
  });

  // Libreria di template starter: esiste il donor? I template sono per la PA italiana, quindi la
  // copia è proposta di default solo se i documenti sono in italiano (pack it-IT).
  const { data: starterInfo } = useQuery({
    queryKey: ['superadmin', 'starter-info'],
    queryFn: () => api.getStarterTemplatesInfo(),
    retry: false,
  });
  const starterAvailable = starterInfo ? !!starterInfo.donorAvailable : true;
  const starterDefault = !!(starterInfo?.recommended && starterInfo?.donorAvailable);
  const includeStarter = starterAvailable && (formData.includeStarterTemplates ?? starterDefault);

  const generateSchemaAndSlug = (name) => {
    const clean = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    setFormData((prev) => ({
      ...prev,
      nome: name,
      slug,
      dbSchema: `tenant_${clean}`
    }));
  };

  const showToast = useUIStore(s => s.showToast);
  const createTenant = useMutation({
    mutationFn: (data) => api.createTenant(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'tenants'] });
      setIsModalOpen(false);
      setFormData({ nome: '', slug: '', tipo: 'Azienda Privata', codiceFiscale: '', dbSchema: '', includeStarterTemplates: null });
      showToast('Tenant creato e DB allocato con successo', 'success');
    },
    onError: (err) => {
      // v1.6.1: limite licenza maxTenants → pop-up esplicativo invece di un toast generico
      if (err.code === 'LICENSE_LIMIT_REACHED') {
        setIsModalOpen(false);
        setLicenseLimitInfo({
          current: err.details?.current,
          limit: err.details?.limit,
          message: err.message,
        });
      } else {
        showToast(err.message, 'error');
      }
    },
  });

  const toggleTenant = useMutation({
    mutationFn: (id) => api.toggleTenant(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'tenants'] });
      showToast('Stato tenant aggiornato', 'info');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const archiveTenant = useMutation({
    mutationFn: (id) => api.archiveTenant(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'tenants'] });
      showToast('Tenant archiviato correttamente', 'warning');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const restoreTenant = useMutation({
    mutationFn: (id) => api.restoreTenant(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'tenants'] });
      showToast('Tenant ripristinato ed attivo', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const deleteTenant = useMutation({
    mutationFn: (id) => api.deleteTenant(id),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'tenants'] });
      showToast(data.message || 'Tenant eliminato definitivamente', 'info');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  // Applica i template starter dal donor "template_library" a un tenant target
  const applyLibrary = useMutation({
    mutationFn: ({ targetSlug, mode }) => api.applyTemplateLibrary({ targetSlugs: [targetSlug], mode }),
    onSuccess: (data) => {
      const r = data.results?.[0];
      if (r) {
        const msg = `Template starter applicati a "${r.tenantSlug}": ${r.created} creati, ${r.updated} aggiornati, ${r.skipped} saltati${r.errors ? `, ${r.errors} errori` : ''}`;
        showToast(msg, r.errors > 0 ? 'warning' : 'success');
      } else {
        showToast('Operazione completata', 'success');
      }
      setApplyLibraryDialog(null);
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const updateTenant = useMutation({
    mutationFn: ({ id, nome }) => api.updateTenant(id, { nome }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['superadmin', 'tenants'] });
      setEditingTenant(null);
      if (data.schemaRenamed) {
        showToast(`Nome aggiornato — schema rinominato in "${data.newSchema}"`, 'success');
      } else {
        showToast('Nome tenant aggiornato', 'success');
      }
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  return (
    <div className="page-container" style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <header className="page-header" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title">Super Admin Console</h1>
          <p className="page-description">Gestione centralizzata multi-tenant (Enti, Schema DB, Utenti)</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button className="btn btn-secondary" onClick={() => { localStorage.removeItem('documind_token'); window.location.href = '/superadmin/login'; }}>
            Logout
          </button>
          {isSuperAdmin && tab === 'enti' && (
            <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
              <PlusCircle size={18} /> Provision Nuovo Tenant
            </button>
          )}
        </div>
      </header>

      <div role="tablist" aria-label="Sezioni della console" className="tabs-underline" style={{ marginTop: '1.25rem', marginBottom: '1.25rem' }}>
        {SA_TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'enti' && (isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}><div className="spinner lg" /></div>
      ) : isError ? (
        <div style={{ padding: '2rem', background: 'rgba(255,0,0,0.1)', color: 'var(--accent-red)', borderRadius: 4, marginTop: '2rem', border: '1px solid rgba(196,49,75,0.2)' }}>
          <h3>Accesso Negato</h3>
          <p>{error?.message || 'Errore durante il recupero dei tenant. Assicurati di essere loggato come SUPER_ADMIN.'}</p>
          <p style={{ marginTop: '1rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Disconnettiti e rieffettua l'accesso alla console di sistema (<code>/superadmin/login</code>).</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '2rem' }}>
          {tenants?.map((tenant) => {
            const isExpanded = expandedTenant === tenant.id;
            return (
              <div key={tenant.id} className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                {/* Tenant Header */}
                <div style={{
                  padding: '1.25rem 1.5rem', display: 'flex', alignItems: 'center', gap: '1rem',
                  cursor: 'pointer', userSelect: 'none',
                  borderBottom: isExpanded ? '1px solid var(--border-primary)' : 'none',
                }}
                  onClick={() => setExpandedTenant(isExpanded ? null : tenant.id)}
                >
                  <span style={{ color: 'var(--text-tertiary)', flexShrink: 0 }}>
                    {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                  </span>

                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      {editingTenant?.id === tenant.id ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={e => e.stopPropagation()}>
                          <input
                            autoFocus
                            value={editingTenant.nome}
                            onChange={e => setEditingTenant(t => ({ ...t, nome: e.target.value }))}
                            onKeyDown={e => {
                              if (e.key === 'Enter') updateTenant.mutate({ id: tenant.id, nome: editingTenant.nome });
                              if (e.key === 'Escape') setEditingTenant(null);
                            }}
                            style={{ fontSize: '1.1rem', fontWeight: 700, background: 'rgba(255,255,255,0.08)', border: '1px solid var(--accent-cyan)', borderRadius: 4, padding: '2px 8px', color: 'var(--text-primary)', minWidth: 200 }}
                          />
                          <button onClick={() => updateTenant.mutate({ id: tenant.id, nome: editingTenant.nome })} disabled={updateTenant.isPending}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-green)', padding: 2 }}>
                            {updateTenant.isPending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                          </button>
                          <button onClick={() => setEditingTenant(null)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', padding: 2 }}>
                            <X size={15} />
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{tenant.nome}</h3>
                          {isSuperAdmin && (
                            <button
                              onClick={e => { e.stopPropagation(); setEditingTenant({ id: tenant.id, nome: tenant.nome }); }}
                              title="Modifica nome"
                              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', padding: 2, opacity: 0.6, display: 'flex', alignItems: 'center' }}>
                              <Edit3 size={13} />
                            </button>
                          )}
                        </div>
                      )}
                      {tenant.metadata?.archivedAt ? (
                        <span style={{ padding: '2px 10px', borderRadius: 4, fontSize: '0.78rem', fontWeight: 700, background: 'rgba(166,99,0,0.15)', color: 'var(--accent-yellow)' }}>
                          ARCHIVIATO
                        </span>
                      ) : (
                        <span style={{
                          padding: '2px 10px', borderRadius: 4,
                          fontSize: '0.78rem', fontWeight: 700,
                          background: tenant.isActive ? 'rgba(0,128,85,0.15)' : 'rgba(196,49,75,0.15)',
                          color: tenant.isActive ? 'var(--accent-green)' : 'var(--accent-red)',
                        }}>
                          {tenant.isActive ? 'ATTIVO' : 'DISATTIVO'}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '1.5rem', marginTop: '0.3rem', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Server size={12} /> {tenant.dbSchema}</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Activity size={12} /> {tenant.tipo || '—'}</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>/{tenant.slug}/</span>
                    </div>
                  </div>

                  {/* Toggle + Archive/Restore + Delete + Access buttons */}
                  <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                    {/* Toggle active/inactive */}
                    {isSuperAdmin && !tenant.metadata?.archivedAt && (
                      <button
                        className="btn btn-secondary"
                        style={{
                          fontSize: '0.8rem', padding: '5px 12px',
                          color: tenant.isActive ? 'var(--accent-red)' : 'var(--accent-green)',
                          borderColor: tenant.isActive ? 'rgba(196,49,75,0.3)' : 'rgba(0,128,85,0.3)',
                        }}
                        title={tenant.isActive ? 'Disattiva tenant' : 'Attiva tenant'}
                        disabled={toggleTenant.isPending}
                        onClick={() => {
                          const action = tenant.isActive ? 'disattivare' : 'attivare';
                          if (confirm(`Vuoi ${action} il tenant "${tenant.nome}"?`)) {
                            toggleTenant.mutate(tenant.id);
                          }
                        }}
                      >
                        {tenant.isActive ? <PowerOff size={14} /> : <Power size={14} />}
                        {tenant.isActive ? 'Disattiva' : 'Attiva'}
                      </button>
                    )}

                    {/* Archive */}
                    {isSuperAdmin && !tenant.metadata?.archivedAt && (
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: '0.8rem', padding: '5px 12px', color: 'var(--accent-yellow)', borderColor: 'rgba(166,99,0,0.3)' }}
                        title="Archivia tenant (disattiva senza eliminare)"
                        disabled={archiveTenant.isPending}
                        onClick={() => {
                          if (confirm(`Archiviare il tenant "${tenant.nome}"? Verrà disattivato e contrassegnato come archiviato.`)) {
                            archiveTenant.mutate(tenant.id);
                          }
                        }}
                      >
                        <Archive size={14} /> Archivia
                      </button>
                    )}

                    {/* Restore archived */}
                    {isSuperAdmin && tenant.metadata?.archivedAt && (
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: '0.8rem', padding: '5px 12px', color: 'var(--accent-green)', borderColor: 'rgba(0,128,85,0.3)' }}
                        title="Ripristina tenant archiviato"
                        disabled={restoreTenant.isPending}
                        onClick={() => {
                          if (confirm(`Ripristinare il tenant "${tenant.nome}"? Tornerà attivo.`)) {
                            restoreTenant.mutate(tenant.id);
                          }
                        }}
                      >
                        <RotateCcw size={14} /> Ripristina
                      </button>
                    )}

                    {/* Hard delete */}
                    {isSuperAdmin && (
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: '0.8rem', padding: '5px 12px', color: 'var(--accent-red)', borderColor: 'rgba(196,49,75,0.3)' }}
                        title="Elimina definitivamente (drop schema DB)"
                        disabled={deleteTenant.isPending}
                        onClick={() => {
                          if (confirm(`ATTENZIONE: Eliminare DEFINITIVAMENTE il tenant "${tenant.nome}"?\n\nQuesta operazione è IRREVERSIBILE e cancellerà tutti i dati e lo schema DB.\n\nDigita il nome del tenant per confermare.`) &&
                            prompt(`Conferma: digita il nome esatto "${tenant.nome}"`) === tenant.nome) {
                            deleteTenant.mutate(tenant.id);
                          }
                        }}
                      >
                        <Trash2 size={14} /> Elimina
                      </button>
                    )}

                    {/* Applica template starter library (Fase C) */}
                    {isSuperAdmin && tenant.isActive && !tenant.metadata?.archivedAt && (
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: '0.8rem', padding: '5px 12px', color: '#67e8f9', borderColor: 'rgba(0,102,204,0.35)' }}
                        title="Copia i template predefiniti dal donor (template_library) a questo tenant"
                        onClick={() => setApplyLibraryDialog({ tenant, mode: 'skip' })}
                      >
                        <Library size={13} /> Template starter
                      </button>
                    )}

                    {/* Access link */}
                    {tenant.isActive && !tenant.metadata?.archivedAt && (
                      <a href={`/${tenant.slug}/login`} target="_blank" rel="noreferrer"
                        className="btn btn-secondary" style={{ fontSize: '0.8rem', padding: '5px 12px', textDecoration: 'none' }}>
                        Accedi →
                      </a>
                    )}
                  </div>
                </div>

                {/* Expanded: User Management */}
                {isExpanded && (
                  <div style={{ padding: '1.25rem 1.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                      <Users size={16} style={{ color: 'var(--accent-purple)' }} />
                      <h4 style={{ margin: 0, fontSize: '0.95rem' }}>Gestione Utenti</h4>
                    </div>
                    <TenantUserSection tenant={tenant} isSuperAdmin={isSuperAdmin} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}

      {/* v1.6.1: pop-up "limite licenza maxTenants raggiunto" */}
      {licenseLimitInfo && createPortal(
        <div
          onClick={() => setLicenseLimitInfo(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}
        >
          <div className="glass-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460, width: '100%', padding: '1.75rem', textAlign: 'center' }}>
            <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(196,49,75,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
              <AlertTriangle size={28} style={{ color: '#c4314b' }} />
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: 8 }}>Limite licenza raggiunto</h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
              Hai raggiunto il numero massimo di tenant operativi consentiti dalla licenza
              {typeof licenseLimitInfo.limit === 'number' && (
                <> (<strong style={{ color: 'var(--text-primary)' }}>{licenseLimitInfo.current}/{licenseLimitInfo.limit}</strong>)</>
              )}.
            </p>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', marginBottom: 20, lineHeight: 1.5 }}>
              Per crearne uno nuovo puoi <strong>archiviare un tenant esistente</strong> (libera uno slot),
              oppure <strong>contattare il fornitore</strong> per aggiornare la licenza.
            </p>
            <button className="btn btn-primary" style={{ minWidth: 120 }} onClick={() => setLicenseLimitInfo(null)}>
              Ho capito
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Licenza */}
      {tab === 'licenza' && <LicenseSection defaultOpen />}

      {/* Configurazione: provider di sistema (BL-001) + valuta dei costi */}
      {tab === 'configurazione' && (<>
        <CurrencySection canEdit={isSuperAdmin} />
        <SystemConfigSection defaultOpen />
      </>)}

      {/* Branding (white-label) */}
      {tab === 'branding' && <BrandingSection defaultOpen />}

      {/* Costi della piattaforma */}
      {tab === 'costi' && <PlatformCostsSection defaultOpen />}

      {/* Simulazione costi per i preventivi (ente nuovo, senza storico) */}
      {tab === 'preventivi' && <CostSimulation superadmin />}

      {/* Audit Log (Cross-Tenant) */}
      {tab === 'audit' && <AuditLogSection defaultOpen />}

      {/* Template Library cross-tenant */}
      {tab === 'template' && <TemplatLibrarySection tenants={tenants || []} isSuperAdmin={isSuperAdmin} defaultOpen />}

      {/* Modal Creazione Tenant */}
      {/* Dialog: Applica template starter library al tenant (Fase C) */}
      {applyLibraryDialog && createPortal(
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999,
          backdropFilter: 'blur(4px)',
        }} onClick={() => !applyLibrary.isPending && setApplyLibraryDialog(null)}>
          <div className="glass-card" style={{ maxWidth: 560, width: '92%', padding: 0 }}
            onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Library size={18} style={{ color: '#0066cc' }} />
                Applica Template Starter
              </h2>
              <button style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.5rem' }}
                onClick={() => !applyLibrary.isPending && setApplyLibraryDialog(null)}>×</button>
            </div>
            <div style={{ padding: '1.5rem' }}>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                Copia i template predefiniti dal donor di sistema (<code>template_library</code>)
                al tenant <strong style={{ color: 'var(--text-primary)' }}>{applyLibraryDialog.tenant.nome}</strong>.
              </p>

              <div style={{ marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                  Strategia per template già esistenti:
                </div>
                {[
                  { value: 'skip',        label: 'Salta esistenti (raccomandato)', desc: 'Non tocca i template già presenti nel tenant — anche se modificati.' },
                  { value: 'overwrite',   label: 'Sovrascrivi',                     desc: 'I template esistenti vengono aggiornati con la versione del library. ATTENZIONE: eventuali personalizzazioni del cliente vengono perse.' },
                  { value: 'add-suffix',  label: 'Aggiungi con suffisso "(v2)"',    desc: 'Mantiene entrambi: il template esistente resta + ne viene creato uno nuovo con suffisso incrementale.' },
                ].map(opt => (
                  <label key={opt.value} style={{
                    display: 'flex', alignItems: 'flex-start', gap: '0.6rem', padding: '0.5rem 0.75rem',
                    background: applyLibraryDialog.mode === opt.value ? 'rgba(0,102,204,0.10)' : 'transparent',
                    border: '1px solid', borderColor: applyLibraryDialog.mode === opt.value ? 'rgba(0,102,204,0.4)' : 'var(--border-secondary)',
                    borderRadius: 4, marginBottom: 6, cursor: 'pointer',
                  }}>
                    <input type="radio" name="apply-mode" value={opt.value}
                      checked={applyLibraryDialog.mode === opt.value}
                      onChange={() => setApplyLibraryDialog({ ...applyLibraryDialog, mode: opt.value })}
                      style={{ marginTop: 3, cursor: 'pointer' }} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{opt.label}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: 2 }}>{opt.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
            <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button className="btn btn-secondary" disabled={applyLibrary.isPending}
                onClick={() => setApplyLibraryDialog(null)}>Annulla</button>
              <button className="btn btn-primary" disabled={applyLibrary.isPending}
                onClick={() => applyLibrary.mutate({ targetSlug: applyLibraryDialog.tenant.slug, mode: applyLibraryDialog.mode })}>
                {applyLibrary.isPending
                  ? <><Loader2 size={14} className="spin" /> Applicazione...</>
                  : <><Sparkles size={14} /> Applica Template</>}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {isModalOpen && createPortal(
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999,
          backdropFilter: 'blur(4px)',
        }}
          onClick={() => setIsModalOpen(false)}
        >
          <div className="glass-card" style={{ maxWidth: '520px', width: '90%', padding: 0 }}
            onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Crea Nuovo Tenant</h2>
              <button style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.5rem' }}
                onClick={() => setIsModalOpen(false)}>×</button>
            </div>
            <div style={{ padding: '1.5rem' }}>
              <div className="form-group">
                <label className="form-label">Nome Ente / Azienda</label>
                <input className="form-input" type="text" value={formData.nome} onChange={(e) => generateSchemaAndSlug(e.target.value)} placeholder="Es. Comune di Milano" />
              </div>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label">URL Slug (Routing)</label>
                  <input className="form-input" type="text" value={formData.slug} disabled style={{ opacity: 0.6 }} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label">Database Schema</label>
                  <input className="form-input" type="text" value={formData.dbSchema} disabled style={{ opacity: 0.6 }} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Tipo Organizzazione</label>
                <select className="form-select" value={formData.tipo} onChange={(e) => setFormData({ ...formData, tipo: e.target.value })}>
                  <option>Pubblica Amministrazione</option>
                  <option>Azienda Privata</option>
                  <option>Associazione</option>
                </select>
              </div>

              {/* Opt-in: copia template starter dal donor "template_library" al nuovo tenant */}
              <div style={{
                marginTop: '0.5rem',
                padding: '0.75rem 1rem',
                background: 'rgba(0,102,204,0.08)',
                border: '1px solid rgba(0,102,204,0.25)',
                borderRadius: 4,
              }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', cursor: 'pointer', margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={includeStarter}
                    disabled={!starterAvailable}
                    onChange={(e) => setFormData({ ...formData, includeStarterTemplates: e.target.checked })}
                    style={{ marginTop: 3, cursor: starterAvailable ? 'pointer' : 'not-allowed', width: 16, height: 16 }}
                  />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                      Includi template starter dal library
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: 2 }}>
                      Copia automaticamente i template predefiniti (es. Fattura, Contratto, DURC, ecc.)
                      dalla libreria di sistema al nuovo tenant. Saltati quelli già esistenti.
                    </div>
                    {!starterAvailable && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--accent-orange)', marginTop: 4 }}>
                        Libreria non disponibile: esegui il seed dei template starter
                        (<code>npm run db:seed:starter</code>, incluso nell'<code>init</code>).
                      </div>
                    )}
                    {starterAvailable && starterInfo && !starterInfo.recommended && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--accent-orange)', marginTop: 4 }}>
                        I template starter sono scritti per la PA italiana: con i documenti in{' '}
                        <code>{starterInfo.locale}</code> la copia non è proposta di default.
                      </div>
                    )}
                  </div>
                </label>
              </div>
            </div>
            <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>Annulla</button>
              <button className="btn btn-primary" onClick={() => createTenant.mutate({ ...formData, includeStarterTemplates: includeStarter })} disabled={createTenant.isPending || !formData.nome}>
                {createTenant.isPending ? 'Provisioning...' : 'Crea ed Alloca DB'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
