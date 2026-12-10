import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Pulsante con menu a tendina per la barra azioni del banco (raggruppa azioni affini:
 * esito, esportazioni, "altro"). Si chiude con click esterno, Esc o dopo la scelta.
 *
 * items: [{ key, label, icon: Component, color, onClick, disabled, title }]
 */
export default function BulkMenu({ label, icon: Icon, items, disabled = false, align = 'left', title, iconOnly = false }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const visible = items.filter(Boolean);
  if (visible.length === 0) return null;

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" className="btn btn-sm btn-secondary" disabled={disabled} title={title || label}
        aria-haspopup="menu" aria-expanded={open} aria-label={iconOnly ? (title || label) : undefined}
        onClick={() => setOpen(o => !o)}
        style={{ display: 'flex', alignItems: 'center', gap: 4, ...(iconOnly ? { padding: '4px 8px' } : {}) }}>
        {Icon && <Icon size={13} />}
        {!iconOnly && label}
        {!iconOnly && <ChevronDown size={12} style={{ opacity: 0.7 }} />}
      </button>
      {open && (
        <div role="menu" style={{
          position: 'absolute', top: 'calc(100% + 4px)', [align === 'right' ? 'right' : 'left']: 0, zIndex: 60,
          minWidth: 190, padding: 4, background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)',
        }}>
          {visible.map(it => {
            const ItIcon = it.icon;
            return (
              <button key={it.key} type="button" role="menuitem" disabled={it.disabled} title={it.title}
                onClick={() => { setOpen(false); it.onClick(); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '7px 10px', border: 'none',
                  background: 'transparent', borderRadius: 4, cursor: it.disabled ? 'not-allowed' : 'pointer',
                  color: 'var(--text-primary)', fontSize: 'var(--font-size-sm)', textAlign: 'left', opacity: it.disabled ? 0.5 : 1,
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-glass-hover)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                {ItIcon && <ItIcon size={14} style={{ color: it.color || 'var(--text-secondary)', flexShrink: 0 }} />}
                {it.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
