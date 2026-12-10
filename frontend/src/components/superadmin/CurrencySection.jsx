import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Euro, Save } from 'lucide-react';
import { api } from '../../api/client.js';
import { useUIStore } from '../../stores/uiStore.js';

/**
 * Cambio USD → EUR dei costi. I listini dei fornitori (e quindi i costi registrati) sono in
 * dollari: le pagine Costi, la Dashboard, i costi della piattaforma e le simulazioni mostrano
 * gli importi in euro a questo cambio. Cambiarlo non modifica i dati salvati.
 */
export default function CurrencySection({ canEdit = true }) {
  const qc = useQueryClient();
  const showToast = useUIStore((s) => s.showToast);
  const { data } = useQuery({ queryKey: ['superadmin', 'currency'], queryFn: () => api.getCurrencySettings() });
  const [value, setValue] = useState('');
  useEffect(() => { if (data?.usdEurRate) setValue(String(data.usdEurRate).replace('.', ',')); }, [data?.usdEurRate]);

  const save = useMutation({
    mutationFn: () => api.updateCurrencySettings(Number(value.replace(',', '.'))),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['superadmin'] });
      showToast('Cambio aggiornato: gli importi sono ricalcolati a questo cambio', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const parsed = Number(value.replace(',', '.'));
  const valid = Number.isFinite(parsed) && parsed > 0.01 && parsed < 100;

  return (
    <div className="glass-card" style={{ marginBottom: 'var(--space-xl)', padding: '1rem 1.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <div style={{ width: 32, height: 32, borderRadius: 4, background: 'rgba(0,102,204,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Euro size={16} style={{ color: '#0066cc' }} />
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Valuta dei costi</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
            I fornitori LLM e OCR hanno listini in dollari: i costi sono mostrati in euro a questo cambio.
            Cambiarlo non modifica i dati registrati.
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div>
          <label className="form-label" htmlFor="usd-eur-rate">1 USD = … EUR</label>
          <input id="usd-eur-rate" className="form-input" style={{ width: 140 }} inputMode="decimal" value={value}
            disabled={!canEdit} onChange={(e) => setValue(e.target.value)} />
        </div>
        {canEdit && (
          <button className="btn btn-primary" disabled={!valid || save.isPending} onClick={() => save.mutate()}>
            <Save size={15} /> Salva
          </button>
        )}
        <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', paddingBottom: 8 }}>
          {data?.source === 'settings' && data?.updatedAt
            ? `Aggiornato il ${new Date(data.updatedAt).toLocaleString('it-IT')}`
            : 'Valore predefinito (variabile USD_EUR_RATE o 0,86): aggiornalo al cambio corrente'}
        </div>
      </div>
    </div>
  );
}
