import { ShieldCheck, ShieldAlert, ShieldX, Clock, FileWarning, Info, FileSignature, RefreshCw } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuthStore } from '../stores/authStore.js';
import { useUIStore } from '../stores/uiStore.js';

// Presentazione esito firma digitale (Fase 2).
const SIG_META = {
  VALID_SIGNATURE: { cls: 'badge-green', label: 'Valida' },
  INVALID_SIGNATURE: { cls: 'badge-red', label: 'Non valida' },
  UNSIGNED: { cls: 'badge-gray', label: 'Assente' },
  UNVERIFIED: { cls: 'badge-yellow', label: 'Non verificata' },
  ERROR: { cls: 'badge-yellow', label: 'Errore' },
};

// Mappa stato forense → presentazione (classe badge + etichetta IT).
export const FORENSIC_STATUS_META = {
  CLEAN:             { cls: 'badge-green',  label: 'Integro' },
  INHERITED:         { cls: 'badge-green',  label: 'Ereditato' },
  SKIPPED_CERTIFIED: { cls: 'badge-green',  label: 'Fonte certificata' },
  OVERRIDDEN:        { cls: 'badge-blue',   label: 'Sbloccato' },
  WARNING:           { cls: 'badge-yellow', label: 'Anomalie' },
  UNSIGNED:          { cls: 'badge-red',    label: 'Firma mancante' },
  TAMPERED:          { cls: 'badge-red',    label: 'Manomesso' },
  INVALID_SIGNATURE: { cls: 'badge-red',    label: 'Firma non valida' },
  UNVERIFIED:        { cls: 'badge-red',    label: 'Non verificato' },
  PENDING:           { cls: 'badge-gray',   label: 'In corso' },
};

const CLEARED = new Set(['CLEAN', 'INHERITED', 'SKIPPED_CERTIFIED', 'OVERRIDDEN']);

// Stati che bloccano l'avvio dell'analisi (mirror lato client del gate, regola di default).
export const FORENSIC_BLOCKING_STATES = ['PENDING', 'WARNING', 'TAMPERED', 'INVALID_SIGNATURE', 'UNVERIFIED', 'UNSIGNED'];
export function isForensicBlocked(status) { return FORENSIC_BLOCKING_STATES.includes(status); }

export function ForensicStatusBadge({ status, size = '0.65rem' }) {
  if (!status) return null;
  const m = FORENSIC_STATUS_META[status] || { cls: 'badge-gray', label: status };
  return <span className={`badge ${m.cls}`} style={{ fontSize: size }}>{m.label}</span>;
}

const SEV_COLOR = { error: 'var(--accent-red)', warning: 'var(--accent-yellow)', info: 'var(--text-tertiary)' };

function StatusIcon({ status }) {
  if (!status) return <Info size={18} />;
  if (CLEARED.has(status)) return <ShieldCheck size={18} style={{ color: 'var(--accent-green)' }} />;
  if (status === 'WARNING') return <ShieldAlert size={18} style={{ color: 'var(--accent-yellow)' }} />;
  if (status === 'PENDING') return <Clock size={18} style={{ color: 'var(--text-tertiary)' }} />;
  return <ShieldX size={18} style={{ color: 'var(--accent-red)' }} />;
}

const fmt = (d) => (d ? new Date(d).toLocaleString('it-IT') : '—');

/**
 * Pannello forense riusabile (dettaglio documento + coda anomalie).
 * Props: forensicStatus, forensicReport (Json), source.
 */
/**
 * Pulsante "Rianalizza" (solo ADMIN): ri-esegue l'analisi forense con le regole attuali,
 * senza eliminare e ricaricare il documento. Visibile solo se il pannello riceve `docId`.
 */
function ReanalyzeButton({ docId }) {
  const role = useAuthStore((st) => st.user?.role);
  const showToast = useUIStore((st) => st.showToast);
  const qc = useQueryClient();
  const mut = useMutation({
    mutationFn: () => api.reanalyzeForensic(docId),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['document', docId] });
      qc.invalidateQueries({ queryKey: ['forensic-anomalies'] });
      qc.invalidateQueries({ queryKey: ['documents'] });
      const label = FORENSIC_STATUS_META[res?.forensicStatus]?.label || res?.forensicStatus;
      const changed = res?.prevStatus && res.prevStatus !== res.forensicStatus;
      showToast(`Analisi forense ripetuta: ${label}${changed ? ` (prima: ${FORENSIC_STATUS_META[res.prevStatus]?.label || res.prevStatus})` : ''}${res?.resumed ? ' — pipeline ripresa' : ''}`, 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });
  if (!docId || role !== 'ADMIN') return null;
  return (
    <button type="button" className="btn btn-sm btn-secondary" disabled={mut.isPending}
      onClick={() => { if (window.confirm('Ripetere l\'analisi forense con le regole attuali? Il nuovo esito sostituirà quello attuale (anche un eventuale sblocco).')) mut.mutate(); }}
      title="Ripete l'analisi forense sul file con le regole e la configurazione attuali"
      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', padding: '3px 10px' }}>
      <RefreshCw size={12} style={mut.isPending ? { animation: 'spin 1s linear infinite' } : undefined} />
      {mut.isPending ? 'Analisi…' : 'Rianalizza'}
    </button>
  );
}

export default function ForensicPanel({ forensicStatus, forensicReport, source, docId }) {
  if (!forensicStatus) {
    return (
      <div style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 8 }}>
        Analisi forense non eseguita per questo documento.
        <span style={{ marginLeft: 'auto' }}><ReanalyzeButton docId={docId} /></span>
      </div>
    );
  }
  const report = (forensicReport && typeof forensicReport === 'object') ? forensicReport : {};
  const findings = Array.isArray(report.findings) ? report.findings : [];
  const meta = report.metadata || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
        <StatusIcon status={forensicStatus} />
        <ForensicStatusBadge status={forensicStatus} size="0.75rem" />
        {report.riskLevel && report.riskLevel !== 'none' && (
          <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>rischio: {report.riskLevel}</span>
        )}
        {source && <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginLeft: 'auto' }}>fonte: {source}</span>}
        <span style={source ? undefined : { marginLeft: 'auto' }}><ReanalyzeButton docId={docId} /></span>
      </div>
      {report.reanalyzed?.at && (
        <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
          Rianalizzato il {fmt(report.reanalyzed.at)}{report.reanalyzed.prevStatus ? ` (esito precedente: ${FORENSIC_STATUS_META[report.reanalyzed.prevStatus]?.label || report.reanalyzed.prevStatus})` : ''}
        </div>
      )}

      {report.reason === 'certified_source' && (
        <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          Forense saltato perché il documento proviene da una fonte certificata.
        </div>
      )}

      {(meta.producer || meta.creationDate || meta.modDate || report.revisions != null) && (
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 10px' }}>
          {meta.producer && (<><b>Producer</b><span>{meta.producer}</span></>)}
          {meta.creator && (<><b>Creator</b><span>{meta.creator}</span></>)}
          {meta.creationDate && (<><b>Creazione</b><span>{fmt(meta.creationDate)}</span></>)}
          {meta.modDate && (<><b>Modifica</b><span>{fmt(meta.modDate)}</span></>)}
          {report.revisions != null && (<><b>Revisioni</b><span>{report.revisions}</span></>)}
        </div>
      )}

      {report.signature && (() => {
        const sig = report.signature;
        const m = SIG_META[sig.status] || { cls: 'badge-gray', label: sig.status || '—' };
        const s0 = Array.isArray(sig.signatures) ? sig.signatures[0] : null;
        return (
          <div style={{ fontSize: '0.82rem', borderTop: '1px solid var(--border-color)', paddingTop: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <FileSignature size={14} style={{ color: 'var(--text-tertiary)' }} />
              <b>Firma digitale</b>
              <span className={`badge ${m.cls}`} style={{ fontSize: '0.72rem' }}>{m.label}</span>
              {sig.format && sig.format !== 'unknown' && <span style={{ color: 'var(--text-tertiary)' }}>{sig.format}</span>}
            </div>
            {s0 && (
              <div style={{ color: 'var(--text-secondary)', display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 10px' }}>
                {s0.signer && (<><b>Firmatario</b><span>{s0.signer}</span></>)}
                {s0.signingTime && (<><b>Data firma</b><span>{fmt(s0.signingTime)}</span></>)}
                {s0.timestampTime && (<><b>Marca temporale</b><span>{fmt(s0.timestampTime)}</span></>)}
                <b>Integrità</b><span>{s0.intact ? 'OK — contenuto non alterato' : 'COMPROMESSA — modificato dopo la firma'}</span>
                <b>Catena</b><span>{
                  s0.trusted ? 'Fidata (CA riconosciuta sulla trust list)'
                    : sig.validationLevel === 'trusted-chain' ? 'Non fidata (CA non riconosciuta o catena non valida)'
                      : 'Non validata su trust list (verifica tecnica)'
                }</span>
              </div>
            )}
            {sig.note && <div style={{ color: 'var(--text-tertiary)', marginTop: 2 }}>{sig.note}</div>}
            {sig.qualified?.enabled && (
              <div style={{ marginTop: 4 }}>
                <b>Validazione qualificata</b> (QTSP {sig.qualified.provider}):{' '}
                <span className={`badge ${sig.qualified.status === 'valid' ? 'badge-green' : 'badge-gray'}`} style={{ fontSize: '0.72rem' }}>{sig.qualified.status}</span>
                {sig.qualified.note && <span style={{ color: 'var(--text-tertiary)' }}> — {sig.qualified.note}</span>}
              </div>
            )}
          </div>
        );
      })()}

      {report.image && (
        <div style={{ fontSize: '0.82rem', borderTop: '1px solid var(--border-color)', paddingTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <b>Forense immagine</b>
            {report.image.format && <span style={{ color: 'var(--text-tertiary)' }}>{report.image.format}</span>}
            {report.image.ela && <span style={{ color: 'var(--text-tertiary)' }}>· ELA media {report.image.ela.mean}</span>}
            {report.image.jpeg?.quality && <span style={{ color: 'var(--text-tertiary)' }}>· qualità JPEG {report.image.jpeg.quality}{report.image.jpeg.standard === false ? ' (tabelle non std)' : ''}</span>}
          </div>
          {report.image.exif?.software && <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>Software: {report.image.exif.software}</div>}
          {report.image.c2pa?.present && (
            <div style={{ marginTop: 2 }}>
              C2PA:{' '}
              <span className={`badge ${report.image.c2pa.valid ? 'badge-green' : report.image.c2pa.valid === false ? 'badge-red' : 'badge-gray'}`} style={{ fontSize: '0.72rem' }}>
                {report.image.c2pa.valid ? 'valido' : report.image.c2pa.valid === false ? 'non valido' : 'presente'}
              </span>
              {report.image.c2pa.claimGenerator && <span style={{ color: 'var(--text-tertiary)' }}> — {report.image.c2pa.claimGenerator}</span>}
            </div>
          )}
          {report.image.copyMove && (
            <div style={{ marginTop: 2, color: report.image.copyMove.detected ? 'var(--accent-red)' : 'var(--text-tertiary)' }}>
              Copy-move: {report.image.copyMove.detected ? `regioni duplicate rilevate (cluster ${report.image.copyMove.topCluster})` : 'nessuna regione duplicata'}
            </div>
          )}
        </div>
      )}

      {findings.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {findings.map((f, i) => (
            <div key={i} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '0.82rem' }}>
              <FileWarning size={14} style={{ color: SEV_COLOR[f.severity] || 'var(--text-tertiary)', marginTop: 2, flexShrink: 0 }} />
              <span style={{ color: 'var(--text-secondary)' }}>{f.message || f.code}</span>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>Nessuna anomalia rilevata.</div>
      )}

      {report.override && (
        <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', borderTop: '1px solid var(--border-color)', paddingTop: '6px' }}>
          Sbloccato manualmente{report.override.reason ? ` — ${report.override.reason}` : ''} ({fmt(report.override.at)})
        </div>
      )}
    </div>
  );
}
