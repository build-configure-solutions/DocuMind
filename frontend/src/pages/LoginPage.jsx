import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore.js';
import { useBrandingStore } from '../stores/brandingStore.js';
import { Eye, EyeOff } from 'lucide-react';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { login, loading, error, errorStatus } = useAuthStore();
  const { tenantSlug } = useParams();
  const navigate = useNavigate();
  const branding = useBrandingStore((s) => s.branding);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      // trim: le tastiere mobili aggiungono spesso uno spazio finale col completamento
      const result = await login(username.trim(), password);
      // SuperAdmin: se il backend segnala cambio password obbligatorio, redirect dedicato
      if (window.location.pathname.startsWith('/superadmin')) {
        if (result?.mustChangePassword) {
          navigate('/superadmin/change-password');
        } else {
          navigate('/superadmin/dashboard');
        }
      } else if (tenantSlug && tenantSlug !== 'login') {
        navigate(`/${tenantSlug}/`);
      } else {
        navigate('/');
      }
    } catch (err) {
      // error is set in store
    }
  };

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

        {error && (
          <div className="login-error">
            {errorStatus === 404 && tenantSlug
              ? <>
                  Il tenant &laquo;{tenantSlug}&raquo; non esiste o non è attivo — controlla l'indirizzo.{' '}
                  <Link to="/" style={{ color: 'inherit', textDecoration: 'underline' }}>
                    Vedi i tenant disponibili
                  </Link>
                </>
              : error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="login-username">Nome utente</label>
            <input
              id="login-username"
              className="form-input"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Inserisci il tuo nome utente"
              required
              autoFocus
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="username"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-password">Password</label>
            <div style={{ position: 'relative' }}>
              <input
                id="login-password"
                className="form-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Inserisci la password"
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer'
                }}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={loading}
            style={{ width: '100%', marginTop: 'var(--space-md)' }}
            id="login-submit"
          >
            {loading ? <div className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} /> : 'Accedi'}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: 'var(--space-lg)', color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>
          Autenticazione tramite LDAP aziendale
        </p>
      </div>
    </div>
  );
}
