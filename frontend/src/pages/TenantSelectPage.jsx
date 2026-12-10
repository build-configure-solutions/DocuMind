import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useBrandingStore } from '../stores/brandingStore.js';
import { Building2, ShieldCheck, ChevronRight } from 'lucide-react';

/**
 * Landing di selezione tenant — pagina pubblica servita sull'host "nudo" (/).
 *
 * Il routing dell'app è path-based (/<slug>/login): senza questa pagina un
 * operatore che apre solo l'indirizzo del server non ha modo di scoprire
 * l'URL corretto e ottiene errori poco comprensibili (404 "Tenant not found").
 * L'elenco arriva da /api/tenant-directory (solo tenant attivi, escluso il
 * donor); se l'endpoint è disabilitato resta il link al pannello SuperAdmin.
 */
export default function TenantSelectPage() {
  const branding = useBrandingStore((s) => s.branding);

  const { data, isLoading, error } = useQuery({
    queryKey: ['tenant-directory'],
    queryFn: () => api.getTenantDirectory(),
    staleTime: 30_000,
  });

  const tenants = data?.tenants || [];
  const directoryEnabled = data?.enabled !== false;

  return (
    <div
      className="login-page"
      style={branding.login?.background
        ? { backgroundImage: `url("${branding.login.background}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
        : undefined}
    >
      <div className="login-card glass-card">
        <div className="logo-container">
          {branding.logo
            ? <img src={branding.logo} alt={branding.appName} style={{ height: 64, maxWidth: 240, width: 'auto', objectFit: 'contain', marginBottom: 'var(--space-md)' }} />
            : <div className="logo-icon-lg brand-mark-lg">DM</div>}
          <h1>{branding.appName}</h1>
          <p className="subtitle">{branding.login?.claim || branding.tagline}</p>
        </div>

        <p style={{ textAlign: 'center', color: 'var(--text-secondary)', marginBottom: 'var(--space-md)' }}>
          Seleziona il tuo tenant per accedere
        </p>

        {isLoading && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-lg)' }}>
            <div className="spinner" style={{ width: 24, height: 24, borderWidth: 2 }} />
          </div>
        )}

        {error && (
          <div className="login-error">
            Impossibile caricare l'elenco dei tenant. Se conosci il tuo indirizzo,
            usa direttamente <code>/&lt;tenant&gt;/login</code>.
          </div>
        )}

        {!isLoading && !error && directoryEnabled && tenants.length === 0 && (
          <p style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 'var(--font-size-sm)' }}>
            Nessun tenant attivo. Accedi come SuperAdmin per crearne uno.
          </p>
        )}

        {!isLoading && !error && !directoryEnabled && (
          <p style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 'var(--font-size-sm)' }}>
            L'elenco dei tenant è disabilitato su questa installazione.
            Usa l'indirizzo fornito dal tuo amministratore (<code>/&lt;tenant&gt;/login</code>).
          </p>
        )}

        {tenants.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            {tenants.map((t) => (
              <Link
                key={t.slug}
                to={`/${t.slug}/login`}
                className="btn btn-secondary"
                id={`tenant-select-${t.slug}`}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  width: '100%', textDecoration: 'none',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
                  <Building2 size={18} />
                  {t.nome}
                </span>
                <ChevronRight size={16} />
              </Link>
            ))}
          </div>
        )}

        <p style={{ textAlign: 'center', marginTop: 'var(--space-lg)' }}>
          <Link
            to="/superadmin/login"
            id="tenant-select-superadmin"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)', textDecoration: 'none',
            }}
          >
            <ShieldCheck size={14} /> Accesso SuperAdmin
          </Link>
        </p>
      </div>
    </div>
  );
}
