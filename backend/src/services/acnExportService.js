/**
 * acnExportService.js — export strutturato pre-notifica ACN (NIS2 art. 23).
 *
 * DocuMind NON invia la notifica ad ACN (il portale è esterno e non integrato), ma a
 * partire da un documento "incident_report" produce un payload validato, completo e
 * tracciato — pronto da riportare nel portale ACN — riducendo il rischio di notifiche
 * incomplete. Calcola anche le scadenze (preavviso 24h, notifica 72h, relazione finale 1
 * mese) dalla data di rilevamento.
 */

export const ACN_INCIDENT_CATEGORY = 'incident_report';

/** Campi indispensabili per una notifica ACN sensata. */
const MANDATORY = ['sistemiCoinvolti', 'dataRilevamento'];

function addMonths(date, n) {
  // Metodi UTC: l'orario del giorno resta costante in UTC (niente slittamenti da DST).
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + n);
  // Gestione rollover (es. 31 gennaio + 1 mese): clampa a fine mese.
  if (d.getUTCDate() < day) d.setUTCDate(0);
  return d;
}

/**
 * Costruisce la pre-notifica ACN da un documento incident_report.
 * @param {{id:string, originalName?:string, finalCategory?:string, autoCategory?:string, extractedFields?:object}} doc
 * @returns {{complete:boolean, missing:string[], alreadyNotified:boolean, deadlines:?object, payload:object}}
 */
export function buildAcnNotification(doc) {
  const f = doc?.extractedFields || {};

  const missing = [];
  if (!Array.isArray(f.sistemiCoinvolti) || f.sistemiCoinvolti.length === 0) missing.push('sistemiCoinvolti');
  if (!f.dataRilevamento) missing.push('dataRilevamento');

  const detected = f.dataRilevamento ? new Date(f.dataRilevamento) : null;
  const validDetected = detected && !Number.isNaN(detected.getTime());
  if (f.dataRilevamento && !validDetected && !missing.includes('dataRilevamento')) missing.push('dataRilevamento');

  const deadlines = validDetected ? {
    rilevamento: detected.toISOString(),
    preavviso24h: new Date(detected.getTime() + 24 * 3600 * 1000).toISOString(),
    notifica72h: new Date(detected.getTime() + 72 * 3600 * 1000).toISOString(),
    relazioneFinale1Mese: addMonths(detected, 1).toISOString(),
  } : null;

  return {
    complete: missing.length === 0,
    missing,
    alreadyNotified: f.notificaACNInviata === true,
    deadlines,
    payload: {
      documentId: doc?.id ?? null,
      titolo: f.titolo ?? doc?.originalName ?? null,
      sistemiCoinvolti: Array.isArray(f.sistemiCoinvolti) ? f.sistemiCoinvolti : [],
      dataRilevamento: f.dataRilevamento ?? null,
      dataIncidente: f.dataIncidente ?? null,
      impatto: f.impatto ?? null,
      gravita: f.gravita ?? null,
      azioniIntraprese: f.azioniIntraprese ?? null,
      responsabile: f.responsabile ?? null,
      notificaACNInviata: f.notificaACNInviata ?? null,
      dataNotificaACN: f.dataNotificaACN ?? null,
    },
  };
}

/** True se il documento è un incident report (per category finale o automatica). */
export function isIncidentReport(doc) {
  return doc?.finalCategory === ACN_INCIDENT_CATEGORY || doc?.autoCategory === ACN_INCIDENT_CATEGORY;
}
