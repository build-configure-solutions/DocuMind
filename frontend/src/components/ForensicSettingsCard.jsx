import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { Fingerprint, Save } from 'lucide-react';
import { useState, useEffect } from 'react';

/**
 * Configurazione Analisi Forense (Fase 1) per il tenant. Opt-in.
 * Salva su tenant.metadata.forensic via PUT /api/forensic/config (ADMIN).
 */
export default function ForensicSettingsCard() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['forensic-config'], queryFn: () => api.getForensicConfig() });
  const { data: catData } = useQuery({ queryKey: ['compliance-categories'], queryFn: () => api.getComplianceCategories() });
  const availableCategories = catData?.categories || [];
  // Stato del certificato di firma PAdES (lato microservizio): spiega perché "Firma" è attiva o no.
  const { data: signCfg } = useQuery({ queryKey: ['signature-config'], queryFn: () => api.getSignatureConfig(), staleTime: 60000 });

  const [enabled, setEnabled] = useState(false);
  const [blockOnWarning, setBlockOnWarning] = useState(true);
  const [signatureCheck, setSignatureCheck] = useState(false);
  const [sigRequiredCats, setSigRequiredCats] = useState([]);
  const [imageForensics, setImageForensics] = useState(false);
  const [copyMove, setCopyMove] = useState(false);
  const [certified, setCertified] = useState('');

  useEffect(() => {
    if (data) {
      setEnabled(!!data.enabled);
      setBlockOnWarning(data.blockOnWarning !== false);
      setSignatureCheck(!!data.signatureCheck);
      setSigRequiredCats(data.signatureRequiredCategories || []);
      setImageForensics(!!data.imageForensics);
      setCopyMove(!!data.copyMove);
      setCertified((data.certifiedSources || []).join(', '));
    }
  }, [data]);

  const toggleCat = (cat) => setSigRequiredCats((prev) =>
    prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]);

  const save = useMutation({
    mutationFn: (payload) => api.updateForensicConfig(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['forensic-config'] }),
  });

  const onSave = () => {
    const certifiedSources = certified.split(',').map((s) => s.trim()).filter(Boolean);
    save.mutate({ enabled, blockOnWarning, signatureCheck, signatureRequiredCategories: sigRequiredCats, imageForensics, copyMove, certifiedSources });
  };

  return (
    <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
      <h3 style={{ marginBottom: 'var(--space-xs)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
        <Fingerprint size={20} style={{ color: 'var(--accent-purple)' }} /> Analisi Forense
      </h3>
      <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)', marginBottom: 'var(--space-md)' }}>
        Controllo forense (integrità e metadati) eseguito al caricamento. Se rileva anomalie, l'avvio
        dell'analisi viene bloccato finché un amministratore non lo sblocca.
      </p>

      <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)' }}>
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>Abilita analisi forense per questo tenant</span>
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)', opacity: enabled ? 1 : 0.5 }}>
        <input type="checkbox" checked={blockOnWarning} disabled={!enabled} onChange={(e) => setBlockOnWarning(e.target.checked)} />
        <span style={{ fontSize: 'var(--font-size-sm)' }}>Blocca anche in caso di anomalie minori (WARNING)</span>
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)', opacity: enabled ? 1 : 0.5 }}>
        <input type="checkbox" checked={signatureCheck} disabled={!enabled} onChange={(e) => setSignatureCheck(e.target.checked)} />
        <span style={{ fontSize: 'var(--font-size-sm)' }}>Verifica firma digitale (PAdES/CAdES) <span style={{ color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>— richiede il microservizio signature-verifier</span></span>
      </label>

      {/* Firma PAdES (pulsante "Firma"): dipende dal certificato montato nel microservizio, non da questa pagina */}
      <div style={{ marginBottom: 'var(--space-md)', fontSize: '0.8rem', padding: '8px 10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-secondary)', background: 'var(--bg-glass)' }}>
        <b>Firma PAdES dei documenti:</b>{' '}
        {signCfg?.configured
          ? <span style={{ color: 'var(--accent-green)' }}>certificato configurato{signCfg.tsa ? ' · marca temporale attiva' : ''}</span>
          : <span style={{ color: 'var(--accent-yellow)' }}>certificato non configurato — pulsante "Firma" disattivato</span>}
        {!signCfg?.configured && (
          <div style={{ color: 'var(--text-tertiary)', marginTop: 4 }}>
            Monta un certificato PKCS#12 (.p12) nel servizio <code>signature-verifier</code> e imposta nel <code>.env</code> le variabili
            {' '}<code>SIGNING_CERT_PATH</code> e <code>SIGNING_CERT_PASSWORD</code> (vedi la guida di avvio, sezione Firma digitale).
          </div>
        )}
      </div>

      <div style={{ marginBottom: 'var(--space-md)', opacity: (enabled && signatureCheck) ? 1 : 0.5 }}>
        <label className="form-label">Categorie a firma obbligatoria <span style={{ fontWeight: 400, color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>(seleziona; se non firmato → analisi bloccata)</span></label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: 8, border: '1px solid var(--border-primary)', borderRadius: 4, minHeight: 38, maxHeight: 110, overflowY: 'auto' }}>
          {availableCategories.length === 0 && (
            <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>Nessuna categoria disponibile</span>
          )}
          {availableCategories.map((cat) => {
            const sel = sigRequiredCats.includes(cat);
            return (
              <button type="button" key={cat} disabled={!enabled || !signatureCheck} onClick={() => toggleCat(cat)} title={sel ? 'Rimuovi' : 'Aggiungi'}
                style={{
                  padding: '3px 10px', borderRadius: 3, cursor: (enabled && signatureCheck) ? 'pointer' : 'default', fontSize: '0.78rem', whiteSpace: 'nowrap',
                  background: sel ? 'var(--accent-purple)' : 'rgba(0,102,204,0.08)',
                  border: `1px solid ${sel ? 'var(--accent-purple)' : 'rgba(0,102,204,0.25)'}`,
                  color: sel ? '#fff' : 'var(--accent-purple)',
                }}>
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)', opacity: enabled ? 1 : 0.5 }}>
        <input type="checkbox" checked={imageForensics} disabled={!enabled} onChange={(e) => setImageForensics(e.target.checked)} />
        <span style={{ fontSize: 'var(--font-size-sm)' }}>Forense immagine (EXIF + ELA) <span style={{ color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>— per scansioni/immagini; indizi euristici, non prove</span></span>
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)', marginLeft: 'var(--space-lg)', opacity: (enabled && imageForensics) ? 1 : 0.5 }}>
        <input type="checkbox" checked={copyMove} disabled={!enabled || !imageForensics} onChange={(e) => setCopyMove(e.target.checked)} />
        <span style={{ fontSize: 'var(--font-size-sm)' }}>Copy-move (regioni duplicate) <span style={{ color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>— più lento; possibili falsi positivi su tabelle/testo ripetuto</span></span>
      </label>

      <div style={{ marginBottom: 'var(--space-md)', opacity: enabled ? 1 : 0.5 }}>
        <label className="form-label">Sorgenti certificate <span style={{ fontWeight: 400, color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>(virgola; valori liberi — il forense viene saltato)</span></label>
        <input className="form-input" list="forensic-sources" disabled={!enabled} value={certified}
               onChange={(e) => setCertified(e.target.value)} placeholder="es. manual, pec, api:erp" />
        <datalist id="forensic-sources">
          <option value="manual" />
          <option value="folder-watcher" />
          <option value="pec" />
        </datalist>
      </div>

      <button className="btn btn-primary btn-sm" onClick={onSave} disabled={save.isPending}>
        <Save size={14} /> {save.isPending ? 'Salvataggio…' : 'Salva'}
      </button>
      {save.isSuccess && <span style={{ marginLeft: 'var(--space-sm)', fontSize: '0.8rem', color: 'var(--accent-green)' }}>Salvato ✓</span>}
    </div>
  );
}
