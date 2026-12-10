import { HelpCircle } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../stores/authStore.js';
import { useBrandingStore } from '../../stores/brandingStore.js';
import { useUIStore } from '../../stores/uiStore.js';
import { api } from '../../api/client.js';

const ROLE_LABELS = { ADMIN: 'Amministratore', REVIEWER: 'Revisore', AUDITOR: 'Auditor', USER: 'Utente' };

/** Iniziali per il marchio di ripiego (nessun logo caricato): "DocuMind AI" → "DM". */
function brandInitials(name = '') {
  const caps = name.replace(/[^A-Za-zÀ-ÿ ]/g, '').match(/[A-Z]/g);
  if (caps && caps.length >= 2) return caps.slice(0, 2).join('');
  return (name.trim().slice(0, 2) || 'DM').toUpperCase();
}

/**
 * Barra superiore a tutta larghezza (design 4.3): marchio a sinistra, ente e utente a destra,
 * pulsante "Guida" che apre il pannello di aiuto (sostituisce il pulsante flottante).
 */
export default function Header() {
  const user = useAuthStore((s) => s.user);
  const branding = useBrandingStore((s) => s.branding);
  const toggleHelp = useUIStore((s) => s.toggleHelp);
  const { tenantSlug } = useParams();

  // Nome dell'ente dalla directory pubblica dei tenant (stessa fonte della pagina di scelta ente)
  const { data: directory } = useQuery({
    queryKey: ['tenant-directory'],
    queryFn: () => api.getTenantDirectory(),
    staleTime: 10 * 60 * 1000,
  });
  const tenants = Array.isArray(directory) ? directory : (directory?.tenants || []);
  const ente = tenants.find((t) => t.slug === tenantSlug)?.nome;

  const initials = user?.displayName
    ? user.displayName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : 'U';

  return (
    <header className="header">
      <div className="brand">
        {branding.logo
          ? <img src={branding.logo} alt={branding.appName} />
          : <span className="brand-mark" aria-hidden="true">{brandInitials(branding.appName)}</span>}
        <span className="brand-name">{branding.appName}</span>
      </div>
      {branding.tagline && <span className="brand-tagline">{branding.tagline}</span>}

      <span className="header-spacer" />

      {ente && <span className="header-ente" title={ente}>{ente}</span>}

      <button type="button" className="header-link" onClick={toggleHelp} title="Guida e assistente">
        <HelpCircle size={15} /> Guida
      </button>

      <div className="header-user" id="user-menu">
        <div className="user-avatar">{initials}</div>
        <div className="user-info" style={{ textAlign: 'left' }}>
          <div className="user-name">{user?.displayName || 'Utente'}</div>
          <div className="user-role">{ROLE_LABELS[user?.role] || user?.role || 'Utente'}</div>
        </div>
      </div>
    </header>
  );
}
