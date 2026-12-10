/**
 * Test del servizio di export pre-notifica ACN. Progetto "unit", no DB.
 */
import { buildAcnNotification, isIncidentReport } from '../../src/services/acnExportService.js';

const fullDoc = {
  id: 'doc-1',
  originalName: 'incident.pdf',
  finalCategory: 'incident_report',
  extractedFields: {
    titolo: 'Ransomware su file server',
    sistemiCoinvolti: ['file server FS01', 'protocollo'],
    dataRilevamento: '2026-03-12T08:30:00Z',
    dataIncidente: '2026-03-11',
    impatto: 'indisponibilità 6h',
    gravita: 'ALTA',
    azioniIntraprese: 'isolamento, ripristino',
    responsabile: 'SOC',
    notificaACNInviata: true,
    dataNotificaACN: '2026-03-12',
  },
};

describe('acnExportService', () => {
  test('isIncidentReport riconosce per finalCategory o autoCategory', () => {
    expect(isIncidentReport({ finalCategory: 'incident_report' })).toBe(true);
    expect(isIncidentReport({ autoCategory: 'incident_report' })).toBe(true);
    expect(isIncidentReport({ finalCategory: 'contratto' })).toBe(false);
  });

  test('documento completo → complete, payload e scadenze 24h/72h/1mese', () => {
    const r = buildAcnNotification(fullDoc);
    expect(r.complete).toBe(true);
    expect(r.missing).toEqual([]);
    expect(r.alreadyNotified).toBe(true);
    expect(r.payload.sistemiCoinvolti).toHaveLength(2);
    expect(r.payload.titolo).toBe('Ransomware su file server');
    // 12/03 08:30 → preavviso 13/03 08:30, notifica 15/03 08:30, finale 12/04
    expect(r.deadlines.preavviso24h).toBe('2026-03-13T08:30:00.000Z');
    expect(r.deadlines.notifica72h).toBe('2026-03-15T08:30:00.000Z');
    expect(r.deadlines.relazioneFinale1Mese).toBe('2026-04-12T08:30:00.000Z');
  });

  test('campi obbligatori mancanti → incomplete con elenco', () => {
    const r = buildAcnNotification({ id: 'd', finalCategory: 'incident_report', extractedFields: { impatto: 'x' } });
    expect(r.complete).toBe(false);
    expect(r.missing).toEqual(expect.arrayContaining(['sistemiCoinvolti', 'dataRilevamento']));
    expect(r.deadlines).toBeNull();
  });

  test('sistemiCoinvolti vuoto conta come mancante', () => {
    const r = buildAcnNotification({ id: 'd', extractedFields: { sistemiCoinvolti: [], dataRilevamento: '2026-03-12T08:30:00Z' } });
    expect(r.missing).toContain('sistemiCoinvolti');
    expect(r.missing).not.toContain('dataRilevamento');
  });

  test('rollover di fine mese: 31 gennaio + 1 mese → 28 febbraio', () => {
    const r = buildAcnNotification({ id: 'd', extractedFields: { sistemiCoinvolti: ['x'], dataRilevamento: '2026-01-31T10:00:00Z' } });
    expect(r.deadlines.relazioneFinale1Mese.startsWith('2026-02-28')).toBe(true);
  });

  test('dataRilevamento non valida → mancante, niente scadenze', () => {
    const r = buildAcnNotification({ id: 'd', extractedFields: { sistemiCoinvolti: ['x'], dataRilevamento: 'non-una-data' } });
    expect(r.missing).toContain('dataRilevamento');
    expect(r.deadlines).toBeNull();
  });
});
