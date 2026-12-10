import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Palette, Upload, Save, RotateCcw, Loader2, ChevronDown, ChevronRight, Sun, Moon } from 'lucide-react';
import { api } from '../../api/client.js';
import { useUIStore } from '../../stores/uiStore.js';
import { useAuthStore } from '../../stores/authStore.js';
import { applyBranding, useBrandingStore } from '../../stores/brandingStore.js';

// Variabili CSS brandizzabili esposte (devono stare nell'allowlist del backend).
const COLOR_FIELDS = [
  { var: '--gradient-primary', label: 'Gradiente primario (brand)', placeholder: '#0066cc' },
  { var: '--accent-purple', label: 'Accento principale', placeholder: '#0066cc' },
  { var: '--accent-blue', label: 'Accento secondario', placeholder: '#0059b3' },
];

const IMG_LIMITS_KB = { logo: 256, favicon: 64 };

function fileToDataUri(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

export default function BrandingSection({ defaultOpen = false }) {
  const showToast = useUIStore((s) => s.showToast);
  const isSuperAdmin = useAuthStore((s) => s.user?.role === 'SUPER_ADMIN');
  const setBranding = useBrandingStore((s) => s.setBranding);
  const qc = useQueryClient();
  const [open, setOpen] = useState(defaultOpen);

  const { data, isLoading } = useQuery({
    queryKey: ['superadmin', 'branding'],
    queryFn: () => api.getSuperAdminBranding(),
    enabled: open, // lazy: carica solo all'apertura della sezione
  });

  const [form, setForm] = useState(null);
  useEffect(() => {
    if (!data) return;
    setForm({
      appName: data.appName || '',
      tagline: data.tagline || '',
      logo: data.logo || null,
      favicon: data.favicon || null,
      theme: data.theme === 'dark' ? 'dark' : 'light',
      cssVars: data.cssVars || {},
      login: { claim: data.login?.claim || '', background: data.login?.background || null },
    });
  }, [data]);

  const save = useMutation({
    mutationFn: (payload) => api.updateBranding(payload),
    onSuccess: (saved) => {
      showToast('Branding salvato', 'success');
      applyBranding(saved);
      setBranding(saved);
      qc.invalidateQueries({ queryKey: ['superadmin', 'branding'] });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const reset = useMutation({
    mutationFn: () => api.resetBranding(),
    onSuccess: (def) => {
      showToast('Branding ripristinato ai default', 'success');
      applyBranding(def);
      setBranding(def);
      qc.invalidateQueries({ queryKey: ['superadmin', 'branding'] });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  async function onImage(field, file) {
    if (!file) return;
    const maxKB = IMG_LIMITS_KB[field];
    if (file.size > maxKB * 1024) {
      showToast(`Immagine troppo grande (max ${maxKB}KB)`, 'error');
      return;
    }
    const uri = await fileToDataUri(file);
    setForm((f) => ({ ...f, [field]: uri }));
  }

  const setCssVar = (name, value) => setForm((f) => ({ ...f, cssVars: { ...f.cssVars, [name]: value } }));

  const onSave = () => save.mutate({
    appName: form.appName,
    tagline: form.tagline,
    logo: form.logo,
    favicon: form.favicon,
    theme: form.theme,
    cssVars: form.cssVars,
    login: { claim: form.login.claim || null, background: form.login.background || null },
  });

  return (
    <div className="glass-card" style={{ marginBottom: 'var(--space-xl)', overflow: 'hidden' }}>
      <div
        style={{ padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
        onClick={() => setOpen((o) => !o)}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 32, height: 32, borderRadius: 4, background: 'rgba(0,102,204,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Palette size={16} style={{ color: 'var(--accent-purple)' }} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Branding (white-label)</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Nome, logo, colori e pagina di login dell'applicazione</div>
          </div>
        </div>
        <div>{open ? <ChevronDown size={18} style={{ color: 'var(--text-tertiary)' }} /> : <ChevronRight size={18} style={{ color: 'var(--text-tertiary)' }} />}</div>
      </div>

      {open && (
        <div style={{ borderTop: '1px solid var(--border-primary)', padding: '1.25rem 1.5rem' }}>
          {isLoading || !form ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
              <Loader2 size={24} className="animate-spin" style={{ color: 'var(--text-tertiary)' }} />
            </div>
          ) : (
            <>
              {/* Mini-guida */}
              <div style={{ background: 'rgba(0,102,204,0.08)', border: '1px solid rgba(0,102,204,0.22)', borderRadius: 4, padding: '0.85rem 1rem', marginBottom: '1.25rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-accent)' }}>Primo brand in 2 minuti</strong>
                <ol style={{ margin: '0.5rem 0 0', paddingLeft: '1.1rem', lineHeight: 1.6 }}>
                  <li>Scrivi il <strong>Nome applicazione</strong> e carica il <strong>Logo</strong> (PNG/SVG con sfondo trasparente).</li>
                  <li>Facoltativi: <strong>Favicon</strong>, <strong>claim</strong> della login e <strong>colori</strong> (vuoto = default DocuMind).</li>
                  <li>Premi <strong>Salva branding</strong>: viene applicato subito a tutta l'app.</li>
                  <li>Usa <strong>Ripristina default</strong> per tornare al brand DocuMind.</li>
                </ol>
              </div>

              {!isSuperAdmin && (
                <div style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', marginBottom: 12 }}>
                  Sola lettura: serve il ruolo SUPER_ADMIN per modificare il branding.
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">Nome applicazione</label>
                  <input className="form-input" value={form.appName} maxLength={80} disabled={!isSuperAdmin}
                    onChange={(e) => setForm((f) => ({ ...f, appName: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Tagline / sottotitolo</label>
                  <input className="form-input" value={form.tagline} maxLength={160} disabled={!isSuperAdmin}
                    onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))} />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="form-label">Claim pagina di login</label>
                  <input className="form-input" value={form.login.claim} maxLength={200} disabled={!isSuperAdmin}
                    onChange={(e) => setForm((f) => ({ ...f, login: { ...f.login, claim: e.target.value } }))} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap', marginTop: 8 }}>
                {[['logo', 'Logo'], ['favicon', 'Favicon']].map(([field, label]) => (
                  <div key={field}>
                    <div className="form-label">{label} (max {IMG_LIMITS_KB[field]}KB)</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ width: 48, height: 48, borderRadius: 4, background: 'var(--bg-input)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                        {form[field]
                          ? <img src={form[field]} alt={label} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                          : <span className="brand-mark-lg" style={{ width: 32, height: 32, fontSize: 12 }}>DM</span>}
                      </div>
                      {isSuperAdmin && (
                        <>
                          <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '0.8rem' }}>
                            <Upload size={14} /> Carica
                            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" style={{ display: 'none' }}
                              onChange={(e) => onImage(field, e.target.files?.[0])} />
                          </label>
                          {form[field] && (
                            <button className="btn btn-secondary" style={{ fontSize: '0.8rem' }}
                              onClick={() => setForm((f) => ({ ...f, [field]: null }))}>Rimuovi</button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 16 }}>
                <div className="form-label">Tema di default (per tutti i tenant — l'utente può sovrascriverlo dalle Impostazioni)</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {[{ val: 'light', label: 'Chiaro', icon: Sun }, { val: 'dark', label: 'Scuro', icon: Moon }].map(opt => {
                    const Icon = opt.icon;
                    const active = (form.theme || 'light') === opt.val;
                    return (
                      <button key={opt.val} type="button"
                        className={active ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                        disabled={!isSuperAdmin}
                        onClick={() => setForm((f) => ({ ...f, theme: opt.val }))}>
                        <Icon size={15} style={{ marginRight: 6 }} /> {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ marginTop: 16 }}>
                <div className="form-label">Colori / tema (lascia vuoto per usare il default)</div>
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                  {COLOR_FIELDS.map((c) => (
                    <div className="form-group" key={c.var} style={{ minWidth: 260, flex: 1 }}>
                      <label className="form-label" style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>{c.label}</label>
                      <input className="form-input" placeholder={c.placeholder} value={form.cssVars[c.var] || ''} disabled={!isSuperAdmin}
                        onChange={(e) => setCssVar(c.var, e.target.value)} />
                    </div>
                  ))}
                </div>
              </div>

              {isSuperAdmin && (
                <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
                  <button className="btn btn-primary" onClick={onSave} disabled={save.isPending}>
                    {save.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Salva branding
                  </button>
                  <button className="btn btn-secondary" disabled={reset.isPending}
                    onClick={() => { if (window.confirm('Ripristinare il brand di default (DocuMind)?')) reset.mutate(); }}>
                    <RotateCcw size={16} /> Ripristina default
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
