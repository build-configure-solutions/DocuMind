import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';

/**
 * Pagina di cambio password obbligatorio per systemadmin al primo accesso.
 * Raggiungibile solo dopo il login (token già in localStorage).
 * Chiama POST /api/superadmin/change-password, poi redirige al dashboard.
 */
export default function SuperAdminChangePasswordPage() {
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Protezione: se non c'è token, rimanda al login
  const token = localStorage.getItem('documind_token');
  if (!token) {
    navigate('/superadmin/login');
    return null;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError('Le due password non coincidono.');
      return;
    }
    if (newPassword.length < 12) {
      setError('La nuova password deve essere di almeno 12 caratteri.');
      return;
    }
    if (currentPassword === newPassword) {
      setError('La nuova password non può essere uguale a quella attuale.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/superadmin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Errore durante il cambio password.');
        return;
      }

      // Successo: redirige al dashboard
      navigate('/superadmin/dashboard');
    } catch (err) {
      setError('Errore di rete. Riprovare.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card glass-card" style={{ maxWidth: '420px' }}>
        <div className="logo-container">
          <div className="logo-icon-lg" style={{ background: 'var(--warning-500, #a66300)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', width: '56px', height: '56px', margin: '0 auto' }}>
            <ShieldCheck size={32} color="#fff" />
          </div>
          <h1 style={{ marginTop: '1rem' }}>Cambio Password Obbligatorio</h1>
          <p className="subtitle" style={{ color: 'var(--warning-500, #a66300)', fontWeight: 600 }}>
            È necessario impostare una nuova password prima di continuare.
          </p>
        </div>

        {error && <div className="login-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ marginTop: '1.5rem' }}>
          {/* Password attuale */}
          <div className="form-group">
            <label className="form-label" htmlFor="cp-current">Password attuale</label>
            <div style={{ position: 'relative' }}>
              <input
                id="cp-current"
                className="form-input"
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Password di default"
                required
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowCurrent(!showCurrent)}
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                {showCurrent ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {/* Nuova password */}
          <div className="form-group">
            <label className="form-label" htmlFor="cp-new">Nuova password</label>
            <div style={{ position: 'relative' }}>
              <input
                id="cp-new"
                className="form-input"
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimo 12 caratteri"
                required
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                {showNew ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {newPassword.length > 0 && newPassword.length < 12 && (
              <p style={{ fontSize: '0.8rem', color: 'var(--danger-400, #f87171)', marginTop: '4px' }}>
                {12 - newPassword.length} caratteri ancora necessari
              </p>
            )}
          </div>

          {/* Conferma */}
          <div className="form-group">
            <label className="form-label" htmlFor="cp-confirm">Conferma nuova password</label>
            <input
              id="cp-confirm"
              className="form-input"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ripeti la nuova password"
              required
            />
            {confirmPassword.length > 0 && newPassword !== confirmPassword && (
              <p style={{ fontSize: '0.8rem', color: 'var(--danger-400, #f87171)', marginTop: '4px' }}>
                Le password non coincidono
              </p>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={loading || newPassword.length < 12 || newPassword !== confirmPassword}
            style={{ width: '100%', marginTop: 'var(--space-md)' }}
          >
            {loading
              ? <div className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />
              : 'Imposta nuova password e accedi'}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: 'var(--space-lg)', color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>
          Questa operazione è richiesta una sola volta al primo accesso.
        </p>
      </div>
    </div>
  );
}
