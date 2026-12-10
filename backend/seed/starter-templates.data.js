/**
 * AUTO-GENERATED — DO NOT EDIT MANUALLY
 *
 * Bundle dei template starter, esportato dal tenant donor "master" del DB di sviluppo.
 * Generato il 2026-06-04T14:21:32.192Z da scripts/export-starter-templates.js.
 *
 * Per rigenerare:
 *   1) Modifica i template nel tenant "master" via UI standard
 *   2) Esegui:  npm run export-starter-templates
 *      (oppure usa il bottone "Esporta Template Starter" nel vendor tool)
 *   3) Questo file viene aggiornato e va committato in git
 *
 * Il file è incluso nel bytecode V8 dall'esbuild build-onprem.js,
 * quindi NON appare in chiaro nell'immagine Docker finale.
 */

export const STARTER_TEMPLATES_METADATA = {
  "generatedAt": "2026-06-04T14:21:32.192Z",
  "sourceSlug": "master",
  "count": 21
};

export const STARTER_TEMPLATES = [
  {
    "name": "Asseverazione Superbonus 110% - Stato Finale (Atto Notorio ex art. 47 DPR 445/2000)",
    "category": "atto_notorio",
    "description": "Template per dichiarazioni sostitutive di atto notorio rese da tecnici abilitati ai sensi dell'art. 119 comma 13 D.L. 34/2020 (Superbonus 110%), relative allo stato finale dei lavori su edifici condominiali o singole unità immobiliari.",
    "extractionSchema": {
      "fields": [
        {
          "name": "tipoDocumento",
          "type": "string",
          "required": true,
          "description": "Tipologia del documento (es. 'Dichiarazione Sostitutiva di Atto di Notorietà')"
        },
        {
          "name": "riferimentoNormativo",
          "type": "string",
          "required": true,
          "description": "Riferimento normativo principale (es. 'art. 47 D.P.R. n. 445/2000')"
        },
        {
          "name": "tipoAsseverazione",
          "type": "string",
          "required": true,
          "description": "Tipo di asseverazione (es. 'Stato Finale', 'Stato Avanzamento Lavori')"
        },
        {
          "name": "dataAsseverazione",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di redazione/chiusura dell'asseverazione"
        },
        {
          "name": "identificativoDocumento",
          "type": "string",
          "required": true,
          "description": "Codice identificativo univoco del documento (es. IDA o ASID)"
        },
        {
          "name": "tecnicoAsseveratore.cognome",
          "type": "string",
          "required": true,
          "description": "Cognome del tecnico asseveratore"
        },
        {
          "name": "tecnicoAsseveratore.nome",
          "type": "string",
          "required": true,
          "description": "Nome del tecnico asseveratore"
        },
        {
          "name": "tecnicoAsseveratore.luogoNascita",
          "type": "string",
          "required": true,
          "description": "Comune di nascita del tecnico asseveratore"
        },
        {
          "name": "tecnicoAsseveratore.provinciaNascita",
          "type": "string",
          "format": "Sigla provincia 2 lettere",
          "required": true,
          "description": "Provincia di nascita del tecnico asseveratore"
        },
        {
          "name": "tecnicoAsseveratore.dataNascita",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di nascita del tecnico asseveratore"
        },
        {
          "name": "tecnicoAsseveratore.codiceFiscale",
          "type": "string",
          "format": "^[A-Z]{6}[0-9]{2}[A-Z][0-9]{2}[A-Z][0-9]{3}[A-Z]$",
          "required": true,
          "description": "Codice fiscale del tecnico asseveratore"
        },
        {
          "name": "tecnicoAsseveratore.residenza.comune",
          "type": "string",
          "required": true,
          "description": "Comune di residenza del tecnico"
        },
        {
          "name": "tecnicoAsseveratore.residenza.cap",
          "type": "string",
          "format": "^[0-9]{5}$",
          "required": true,
          "description": "CAP di residenza del tecnico"
        },
        {
          "name": "tecnicoAsseveratore.residenza.provincia",
          "type": "string",
          "required": true,
          "description": "Provincia di residenza del tecnico"
        },
        {
          "name": "tecnicoAsseveratore.residenza.indirizzo",
          "type": "string",
          "required": true,
          "description": "Via e numero civico di residenza del tecnico"
        },
        {
          "name": "tecnicoAsseveratore.studio.comune",
          "type": "string",
          "required": false,
          "description": "Comune dello studio professionale del tecnico"
        },
        {
          "name": "tecnicoAsseveratore.studio.cap",
          "type": "string",
          "format": "^[0-9]{5}$",
          "required": false,
          "description": "CAP dello studio professionale"
        },
        {
          "name": "tecnicoAsseveratore.studio.indirizzo",
          "type": "string",
          "required": false,
          "description": "Indirizzo dello studio professionale"
        },
        {
          "name": "tecnicoAsseveratore.ordineCollegio",
          "type": "string",
          "required": true,
          "description": "Denominazione dell'ordine o collegio professionale di iscrizione"
        },
        {
          "name": "tecnicoAsseveratore.numeroIscrizione",
          "type": "string",
          "required": true,
          "description": "Numero di iscrizione all'ordine/collegio professionale"
        },
        {
          "name": "edificio.denominazione",
          "type": "string",
          "required": false,
          "description": "Denominazione o nome dell'edificio (es. 'via Lucca 6 e 8')"
        },
        {
          "name": "edificio.indirizzo",
          "type": "string",
          "required": true,
          "description": "Via e numero civico dell'edificio oggetto degli interventi"
        },
        {
          "name": "edificio.cap",
          "type": "string",
          "format": "^[0-9]{5}$",
          "required": true,
          "description": "CAP dell'edificio"
        },
        {
          "name": "edificio.comune",
          "type": "string",
          "required": true,
          "description": "Comune in cui è situato l'edificio"
        },
        {
          "name": "edificio.provincia",
          "type": "string",
          "required": true,
          "description": "Provincia in cui è situato l'edificio"
        },
        {
          "name": "edificio.tipoEdificio",
          "type": "string",
          "required": true,
          "description": "Tipologia dell'edificio (es. 'edificio condominiale', 'unifamiliare')"
        },
        {
          "name": "edificio.numeroUnitaImmobiliari",
          "type": "number",
          "required": true,
          "description": "Numero totale di unità immobiliari che compongono l'edificio"
        },
        {
          "name": "edificio.superficieLordaDisperdente",
          "type": "number",
          "required": true,
          "description": "Superficie lorda complessiva disperdente dell'edificio in m²"
        },
        {
          "name": "edificio.gradiGiorno",
          "type": "number",
          "required": true,
          "description": "Gradi giorno (GG) della zona climatica dell'edificio"
        },
        {
          "name": "edificio.zonaClimatica",
          "type": "string",
          "required": true,
          "description": "Zona climatica dell'edificio (es. 'E', 'F')"
        },
        {
          "name": "variazioniInCorsoOpera",
          "type": "boolean",
          "required": true,
          "description": "Indica se ci sono state variazioni in corso d'opera"
        },
        {
          "name": "relazioneTecnica.comuneDeposito",
          "type": "string",
          "required": true,
          "description": "Comune presso cui è stata depositata la relazione tecnica"
        },
        {
          "name": "relazioneTecnica.dataDeposito",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di deposito della relazione tecnica"
        },
        {
          "name": "relazioneTecnica.protocollo",
          "type": "string",
          "required": true,
          "description": "Numero di protocollo del deposito della relazione tecnica"
        },
        {
          "name": "lavori.dataInizio",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di inizio dei lavori"
        },
        {
          "name": "lavori.dataConclusione",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di conclusione dei lavori"
        },
        {
          "name": "interventiTrainanti",
          "type": "array",
          "required": true,
          "description": "Lista degli interventi trainanti eseguiti sull'edificio"
        },
        {
          "name": "interventiTrainanti[].tipo",
          "type": "string",
          "required": true,
          "description": "Tipo di intervento trainante (es. 'isolamento termico superfici opache', 'sostituzione impianto termico')"
        },
        {
          "name": "interventiTrainanti[].superficiOggetto",
          "type": "array",
          "required": false,
          "description": "Lista delle superfici oggetto dell'intervento trainante"
        },
        {
          "name": "interventiTrainanti[].superficiOggetto[].codice",
          "type": "string",
          "required": false,
          "description": "Codice della superficie (es. 'PV' pareti verticali, 'PO' pareti orizzontali, 'PS' pareti inclinate)"
        },
        {
          "name": "interventiTrainanti[].superficiOggetto[].superficie",
          "type": "number",
          "required": false,
          "description": "Superficie oggetto dell'intervento in m²"
        },
        {
          "name": "interventiTrainanti[].superficiOggetto[].trasmittanzaAnte",
          "type": "number",
          "required": false,
          "description": "Trasmittanza termica prima dell'intervento in W/m²K"
        },
        {
          "name": "interventiTrainanti[].superficiOggetto[].trasmittanzaPost",
          "type": "number",
          "required": false,
          "description": "Trasmittanza termica dopo l'intervento in W/m²K"
        },
        {
          "name": "interventiTrainanti[].superficiOggetto[].trasmittanzaTermicaPeriodica",
          "type": "number",
          "required": false,
          "description": "Trasmittanza termica periodica YIE in W/m²K"
        },
        {
          "name": "interventiTrainanti[].superficiOggetto[].confine",
          "type": "string",
          "required": false,
          "description": "Tipo di confine della superficie (es. 'Verso Esterno')"
        },
        {
          "name": "interventiTrainanti[].superficiOggetto[].tipoCoibentazione",
          "type": "string",
          "required": false,
          "description": "Tipo di coibentazione applicata (es. 'Esterna', 'Interna')"
        },
        {
          "name": "interventiTrainanti[].superficieRealizzata",
          "type": "number",
          "required": false,
          "description": "Superficie effettivamente realizzata in m²"
        },
        {
          "name": "interventiTrainanti[].superficieTotaleDisperdenteOggetto",
          "type": "number",
          "required": false,
          "description": "Superficie totale disperdente oggetto dell'intervento in m²"
        },
        {
          "name": "costiPartiOpache.spesaMassimaAmmissibile",
          "type": "number",
          "required": true,
          "description": "Spesa massima ammissibile per i lavori sulle parti opache in EUR"
        },
        {
          "name": "costiPartiOpache.costoComplessivoProgetto",
          "type": "number",
          "required": true,
          "description": "Costo complessivo previsto in progetto per i lavori sulle parti opache in EUR"
        },
        {
          "name": "costiPartiOpache.spesaAmmessa",
          "type": "number",
          "required": true,
          "description": "Spesa ammessa per i lavori sulle parti opache in EUR"
        },
        {
          "name": "costiPartiOpache.costoLavoriRealizzati",
          "type": "number",
          "required": true,
          "description": "Costo dei lavori effettivamente realizzati sulle parti opache in EUR"
        },
        {
          "name": "unitaImmobiliari",
          "type": "array",
          "required": true,
          "description": "Lista delle unità immobiliari facenti parte dell'edificio"
        },
        {
          "name": "unitaImmobiliari[].progressivo",
          "type": "number",
          "required": true,
          "description": "Numero progressivo dell'unità immobiliare"
        },
        {
          "name": "unitaImmobiliari[].datiCatastali.foglio",
          "type": "string",
          "required": true,
          "description": "Foglio catastale dell'unità immobiliare"
        },
        {
          "name": "unitaImmobiliari[].datiCatastali.particella",
          "type": "string",
          "required": true,
          "description": "Particella catastale dell'unità immobiliare"
        },
        {
          "name": "unitaImmobiliari[].datiCatastali.subalterno",
          "type": "string",
          "required": true,
          "description": "Subalterno catastale dell'unità immobiliare"
        },
        {
          "name": "unitaImmobiliari[].datiCatastali.quotaMillesimiInvolucro",
          "type": "number",
          "required": false,
          "description": "Quota millesimale dell'involucro dell'unità immobiliare"
        },
        {
          "name": "unitaImmobiliari[].datiCatastali.quotaMillesimiImpianti",
          "type": "number",
          "required": false,
          "description": "Quota millesimale degli impianti dell'unità immobiliare"
        },
        {
          "name": "unitaImmobiliari[].datiCatastali.superficie",
          "type": "number",
          "required": false,
          "description": "Superficie dell'unità immobiliare in m²"
        },
        {
          "name": "unitaImmobiliari[].datiCatastali.categoriaCatastale",
          "type": "string",
          "required": false,
          "description": "Categoria catastale dell'unità immobiliare (es. 'A/2')"
        },
        {
          "name": "unitaImmobiliari[].beneficiari",
          "type": "array",
          "required": true,
          "description": "Lista dei beneficiari della detrazione per l'unità immobiliare"
        },
        {
          "name": "unitaImmobiliari[].beneficiari[].tipoBeneficiario",
          "type": "string",
          "required": true,
          "description": "Tipo di beneficiario (es. 'Persona fisica', 'Condominio')"
        },
        {
          "name": "unitaImmobiliari[].beneficiari[].titoloPossesso",
          "type": "string",
          "required": true,
          "description": "Titolo di possesso del beneficiario (es. 'Proprietario o comproprietario')"
        },
        {
          "name": "unitaImmobiliari[].beneficiari[].codiceFiscale",
          "type": "string",
          "format": "^[A-Z]{6}[0-9]{2}[A-Z][0-9]{2}[A-Z][0-9]{3}[A-Z]$",
          "required": true,
          "description": "Codice fiscale del beneficiario"
        },
        {
          "name": "unitaImmobiliari[].unitaRiscaldata",
          "type": "boolean",
          "required": true,
          "description": "Indica se l'unità immobiliare è riscaldata"
        },
        {
          "name": "unitaImmobiliari[].interventiTrainatiEseguiti",
          "type": "boolean",
          "required": true,
          "description": "Indica se sono stati eseguiti interventi trainati sull'unità immobiliare"
        },
        {
          "name": "unitaImmobiliari[].interventiTrainatiPrivati",
          "type": "array",
          "required": false,
          "description": "Lista degli interventi trainati sulle parti private dell'unità immobiliare"
        },
        {
          "name": "unitaImmobiliari[].interventiTrainatiPrivati[].tipo",
          "type": "string",
          "required": false,
          "description": "Tipo di intervento trainato (es. 'IN' sostituzione infissi, 'SS' schermature solari, 'FV' fotovoltaico, 'AC' accumulo)"
        },
        {
          "name": "unitaImmobiliari[].interventiTrainatiPrivati[].descrizione",
          "type": "string",
          "required": false,
          "description": "Descrizione estesa dell'intervento trainato"
        },
        {
          "name": "unitaImmobiliari[].interventiTrainatiPrivati[].spesaProgetto",
          "type": "number",
          "required": false,
          "description": "Spesa prevista in progetto per l'intervento trainato in EUR"
        },
        {
          "name": "unitaImmobiliari[].interventiTrainatiPrivati[].spesaMassimaAmmissibile",
          "type": "number",
          "required": false,
          "description": "Spesa massima ammissibile per l'intervento trainato in EUR"
        },
        {
          "name": "unitaImmobiliari[].interventiTrainatiPrivati[].spesaAmmessa",
          "type": "number",
          "required": false,
          "description": "Spesa ammessa per l'intervento trainato in EUR"
        },
        {
          "name": "unitaImmobiliari[].interventiInfissi",
          "type": "array",
          "required": false,
          "description": "Dettaglio degli infissi sostituiti nell'unità immobiliare"
        },
        {
          "name": "unitaImmobiliari[].interventiInfissi[].telaioAnte",
          "type": "string",
          "required": false,
          "description": "Materiale del telaio prima della sostituzione (es. 'Legno', 'PVC')"
        },
        {
          "name": "unitaImmobiliari[].interventiInfissi[].vetroAnte",
          "type": "string",
          "required": false,
          "description": "Tipo di vetro prima della sostituzione (es. 'Doppio', 'Nessuno')"
        },
        {
          "name": "unitaImmobiliari[].interventiInfissi[].trasmittanzaAnte",
          "type": "number",
          "required": false,
          "description": "Trasmittanza termica dell'infisso prima della sostituzione in W/m²K"
        },
        {
          "name": "unitaImmobiliari[].interventiInfissi[].superficie",
          "type": "number",
          "required": false,
          "description": "Superficie dell'infisso in m²"
        },
        {
          "name": "unitaImmobiliari[].interventiInfissi[].telaioPost",
          "type": "string",
          "required": false,
          "description": "Materiale del telaio dopo la sostituzione"
        },
        {
          "name": "unitaImmobiliari[].interventiInfissi[].vetroPost",
          "type": "string",
          "required": false,
          "description": "Tipo di vetro dopo la sostituzione (es. 'A bassa emissione')"
        },
        {
          "name": "unitaImmobiliari[].interventiInfissi[].trasmittanzaPost",
          "type": "number",
          "required": false,
          "description": "Trasmittanza termica dell'infisso dopo la sostituzione in W/m²K"
        },
        {
          "name": "unitaImmobiliari[].interventiInfissi[].chiusuraOscurante",
          "type": "boolean",
          "required": false,
          "description": "Indica se è presente chiusura oscurante"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari",
          "type": "array",
          "required": false,
          "description": "Dettaglio delle schermature solari e chiusure oscuranti installate"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari[].tipoSchermatura",
          "type": "string",
          "required": false,
          "description": "Tipo di schermatura o chiusura oscurante (es. 'Persiana avvolgibile')"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari[].installazione",
          "type": "string",
          "required": false,
          "description": "Tipo di installazione (es. 'Esterna', 'Interna')"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari[].superficieSchermatura",
          "type": "number",
          "required": false,
          "description": "Superficie della schermatura in m²"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari[].superficieFinestrata",
          "type": "number",
          "required": false,
          "description": "Superficie finestrata protetta in m²"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari[].resistenzaTermicaSupplementare",
          "type": "number",
          "required": false,
          "description": "Resistenza termica supplementare in m²K/W"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari[].orientamento",
          "type": "string",
          "required": false,
          "description": "Orientamento della schermatura (es. 'nord', 'est', 'sud', 'ovest')"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari[].tipoCalcolo",
          "type": "string",
          "required": false,
          "description": "Metodo di calcolo utilizzato (es. 'Calcolato secondo UNI EN 13125')"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari[].grof",
          "type": "number",
          "required": false,
          "description": "Fattore di riduzione della radiazione solare grof"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari[].classeSchermatura",
          "type": "string",
          "required": false,
          "description": "Classe di schermatura"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari[].materialeSchermatura",
          "type": "string",
          "required": false,
          "description": "Materiale della schermatura (es. 'PVC')"
        },
        {
          "name": "unitaImmobiliari[].schermatureSolari[].meccanismoRegolazione",
          "type": "string",
          "required": false,
          "description": "Meccanismo di regolazione della schermatura (es. 'manuale', 'automatico')"
        },
        {
          "name": "unitaImmobiliari[].impiantoFotovoltaico.codicePOD",
          "type": "string",
          "required": false,
          "description": "Codice POD del punto di connessione dell'impianto fotovoltaico"
        },
        {
          "name": "unitaImmobiliari[].impiantoFotovoltaico.potenzaPicco",
          "type": "number",
          "required": false,
          "description": "Potenza di picco dell'impianto fotovoltaico in kW"
        },
        {
          "name": "unitaImmobiliari[].impiantoFotovoltaico.costoComplessivoProgetto",
          "type": "number",
          "required": false,
          "description": "Costo complessivo di progetto dell'impianto fotovoltaico in EUR"
        },
        {
          "name": "unitaImmobiliari[].impiantoFotovoltaico.spesaMassimaAmmissibile",
          "type": "number",
          "required": false,
          "description": "Spesa massima ammissibile per l'impianto fotovoltaico in EUR"
        },
        {
          "name": "unitaImmobiliari[].impiantoFotovoltaico.spesaAmmessa",
          "type": "number",
          "required": false,
          "description": "Spesa ammessa per l'impianto fotovoltaico in EUR"
        },
        {
          "name": "unitaImmobiliari[].sistemaAccumulo.capacita",
          "type": "number",
          "required": false,
          "description": "Capacità del sistema di accumulo in kWh"
        },
        {
          "name": "unitaImmobiliari[].sistemaAccumulo.costoComplessivoProgetto",
          "type": "number",
          "required": false,
          "description": "Costo complessivo di progetto del sistema di accumulo in EUR"
        },
        {
          "name": "unitaImmobiliari[].sistemaAccumulo.spesaMassimaAmmissibile",
          "type": "number",
          "required": false,
          "description": "Spesa massima ammissibile per il sistema di accumulo in EUR"
        },
        {
          "name": "unitaImmobiliari[].sistemaAccumulo.spesaAmmessa",
          "type": "number",
          "required": false,
          "description": "Spesa ammessa per il sistema di accumulo in EUR"
        },
        {
          "name": "unitaImmobiliari[].totaleSpesePrevisteProgetto",
          "type": "number",
          "required": false,
          "description": "Totale delle spese previste in progetto per gli interventi trainati sull'unità immobiliare in EUR"
        },
        {
          "name": "unitaImmobiliari[].totaleSpesaAmmissibile",
          "type": "number",
          "required": false,
          "description": "Totale della spesa ammissibile per gli interventi trainati sull'unità immobiliare in EUR"
        },
        {
          "name": "unitaImmobiliari[].interventiConclusi",
          "type": "array",
          "required": false,
          "description": "Lista dei codici degli interventi trainati effettivamente conclusi sull'unità immobiliare"
        },
        {
          "name": "unitaImmobiliari[].totaleIntervetiConclusiImporto",
          "type": "number",
          "required": false,
          "description": "Importo totale degli interventi trainati conclusi sull'unità immobiliare in EUR"
        },
        {
          "name": "riepilogoFinanziario.spesaMassimaAmmissibilePartiOpache",
          "type": "number",
          "required": true,
          "description": "Spesa massima ammissibile complessiva per le parti opache calcolata come numero UI × 40.000 EUR"
        },
        {
          "name": "riepilogoFinanziario.costoTotalePartiOpache",
          "type": "number",
          "required": true,
          "description": "Costo totale dei lavori sulle parti opache in EUR"
        },
        {
          "name": "riepilogoFinanziario.spesaAmmessaPartiOpache",
          "type": "number",
          "required": true,
          "description": "Spesa ammessa complessiva per le parti opache in EUR"
        },
        {
          "name": "normativeRiferite",
          "type": "array",
          "required": false,
          "description": "Lista dei riferimenti normativi citati nel documento"
        },
        {
          "name": "normativeRiferite[].codice",
          "type": "string",
          "required": false,
          "description": "Codice del riferimento normativo (es. 'D.L. 34/2020', 'L. 10/91')"
        },
        {
          "name": "normativeRiferite[].articolo",
          "type": "string",
          "required": false,
          "description": "Articolo specifico del riferimento normativo"
        },
        {
          "name": "normativeRiferite[].descrizione",
          "type": "string",
          "required": false,
          "description": "Descrizione sintetica del riferimento normativo"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "tecnicoAsseveratore.codiceFiscale",
        "message": "Il codice fiscale del tecnico asseveratore è obbligatorio e deve essere presente",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "tecnicoAsseveratore.codiceFiscale",
        "message": "Il codice fiscale del tecnico deve rispettare il formato alfanumerico italiano (16 caratteri: 6 lettere + 2 cifre + 1 lettera + 2 cifre + 1 lettera + 3 cifre + 1 lettera)",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "unitaImmobiliari[].beneficiari[].codiceFiscale",
        "message": "Il codice fiscale di ciascun beneficiario deve rispettare il formato alfanumerico italiano (16 caratteri)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "costiPartiOpache.spesaMassimaAmmissibile",
        "message": "La spesa massima ammissibile per le parti opache deve essere uguale al numero di unità immobiliari × 40.000 EUR (edificio.numeroUnitaImmobiliari × 40000)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "costiPartiOpache.spesaAmmessa",
        "message": "La spesa ammessa per le parti opache non può superare la spesa massima ammissibile (costiPartiOpache.spesaAmmessa ≤ costiPartiOpache.spesaMassimaAmmissibile)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "costiPartiOpache.costoLavoriRealizzati",
        "message": "Il costo dei lavori realizzati sulle parti opache dovrebbe corrispondere al costo complessivo previsto in progetto (costiPartiOpache.costoLavoriRealizzati ≈ costiPartiOpache.costoComplessivoProgetto)",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "edificio.numeroUnitaImmobiliari",
        "message": "Il numero di unità immobiliari dichiarato deve corrispondere al numero effettivo di elementi nell'array unitaImmobiliari",
        "severity": "error"
      },
      {
        "type": "range_check",
        "field": "interventiTrainanti[].superficiOggetto[].trasmittanzaPost",
        "message": "La trasmittanza termica post-intervento delle pareti verticali in zona E deve essere ≤ 0,26 W/m²K secondo i requisiti minimi del D.M. 26/06/2015",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "unitaImmobiliari[].totaleSpesePrevisteProgetto",
        "message": "Il totale delle spese previste per l'unità immobiliare deve essere uguale alla somma delle spese dei singoli interventi trainati (IN + SS + FV + AC)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "unitaImmobiliari[].totaleIntervetiConclusiImporto",
        "message": "L'importo totale degli interventi conclusi deve corrispondere alla spesa ammessa per l'unità immobiliare (unitaImmobiliari[].totaleIntervetiConclusiImporto = unitaImmobiliari[].totaleSpesaAmmissibile)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "unitaImmobiliari[].impiantoFotovoltaico.spesaMassimaAmmissibile",
        "message": "La spesa massima ammissibile per il fotovoltaico deve essere pari a 2.400 EUR × potenza installata in kW (unitaImmobiliari[].impiantoFotovoltaico.potenzaPicco × 2400)",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "unitaImmobiliari[].sistemaAccumulo.spesaMassimaAmmissibile",
        "message": "La spesa massima ammissibile per il sistema di accumulo deve essere pari a 1.000 EUR × capacità in kWh, con un massimo di 48.000 EUR (min(unitaImmobiliari[].sistemaAccumulo.capacita × 1000, 48000))",
        "severity": "warning"
      },
      {
        "type": "required_field",
        "field": "relazioneTecnica.protocollo",
        "message": "Il numero di protocollo del deposito della relazione tecnica è obbligatorio",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "lavori.dataConclusione",
        "message": "La data di conclusione dei lavori deve essere successiva alla data di inizio (lavori.dataConclusione > lavori.dataInizio)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "dataAsseverazione",
        "message": "La data dell'asseverazione deve essere uguale o successiva alla data di conclusione dei lavori (dataAsseverazione ≥ lavori.dataConclusione)",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "interventiTrainanti[].superficiOggetto[].superficie",
        "message": "La somma delle superfici delle pareti verticali oggetto dell'intervento non deve superare la superficie lorda complessiva disperdente dell'edificio (edificio.superficieLordaDisperdente)",
        "severity": "warning"
      },
      {
        "type": "range_check",
        "field": "edificio.gradiGiorno",
        "message": "I gradi giorno devono essere coerenti con la zona climatica dichiarata (zona E: 2101-3000 GG)",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "unitaImmobiliari[].impiantoFotovoltaico.codicePOD",
        "message": "Il codice POD deve rispettare il formato italiano (es. IT001E seguito da 8 cifre)",
        "severity": "warning"
      }
    ],
    "promptTemplate": "Sei un esperto di analisi documentale per pratiche Superbonus 110%. Analizza il seguente documento di asseverazione (Dichiarazione Sostitutiva di Atto di Notorietà ex art. 47 DPR 445/2000, art. 119 D.L. 34/2020) ed estrai in modo preciso e strutturato tutti i seguenti campi:\n\n**DATI GENERALI DEL DOCUMENTO:**\n- tipoDocumento, riferimentoNormativo, tipoAsseverazione (Stato Finale / SAL)\n- dataAsseverazione (formato YYYY-MM-DD)\n- identificativoDocumento (codice IDA o ASID)\n\n**DATI DEL TECNICO ASSEVERATORE:**\n- tecnicoAsseveratore.cognome, tecnicoAsseveratore.nome\n- tecnicoAsseveratore.luogoNascita, tecnicoAsseveratore.provinciaNascita, tecnicoAsseveratore.dataNascita\n- tecnicoAsseveratore.codiceFiscale\n- tecnicoAsseveratore.residenza (comune, cap, provincia, indirizzo)\n- tecnicoAsseveratore.studio (comune, cap, indirizzo) se diverso dalla residenza\n- tecnicoAsseveratore.ordineCollegio, tecnicoAsseveratore.numeroIscrizione\n\n**DATI DELL'EDIFICIO:**\n- edificio.denominazione, edificio.indirizzo, edificio.cap, edificio.comune, edificio.provincia\n- edificio.tipoEdificio, edificio.numeroUnitaImmobiliari\n- edificio.superficieLordaDisperdente (m²)\n- edificio.gradiGiorno, edificio.zonaClimatica\n\n**DATI DEI LAVORI:**\n- variazioniInCorsoOpera (true/false)\n- relazioneTecnica.comuneDeposito, relazioneTecnica.dataDeposito, relazioneTecnica.protocollo\n- lavori.dataInizio, lavori.dataConclusione\n\n**INTERVENTI TRAINANTI (parti comuni):**\n- Per ogni intervento trainante: tipo, superfici oggetto con codice (PV/PO/PS), superficie (m²), trasmittanzaAnte (W/m²K), trasmittanzaPost (W/m²K), trasmittanzaTermicaPeriodica, confine, tipoCoibentazione, superficieRealizzata\n\n**COSTI PARTI OPACHE:**\n- costiPartiOpache.spesaMassimaAmmissibile, costiPartiOpache.costoComplessivoProgetto\n- costiPartiOpache.spesaAmmessa, costiPartiOpache.costoLavoriRealizzati\n\n**UNITÀ IMMOBILIARI (per ciascuna):**\n- progressivo, datiCatastali (foglio, particella, subalterno, quotaMillesimiInvolucro, quotaMillesimiImpianti, superficie, categoriaCatastale)\n- beneficiari (tipoBeneficiario, titoloPossesso, codiceFiscale)\n- unitaRiscaldata (true/false), interventiTrainatiEseguiti (true/false)\n- Per ogni intervento trainato privato (IN/SS/FV/AC/altro): tipo, spesaProgetto, spesaMassimaAmmissibile, spesaAmmessa\n- Per infissi: telaioAnte, vetroAnte, trasmittanzaAnte, superficie, telaioPost, vetroPost, trasmittanzaPost, chiusuraOscurante\n- Per schermature: tipoSchermatura, installazione, superficieSchermatura, superficieFinestrata, resistenzaTermicaSupplementare, orientamento, tipoCalcolo, grof, classeSchermatura, materialeSchermatura, meccanismoRegolazione\n- Per fotovoltaico: codicePOD, potenzaPicco (kW), costoComplessivoProgetto, spesaMassimaAmmissibile, spesaAmmessa\n- Per accumulo: capacita (kWh), costoComplessivoProgetto, spesaMassimaAmmissibile, spesaAmmessa\n- totaleSpesePrevisteProgetto, totaleSpesaAmmissibile, interventiConclusi (lista codici), totaleIntervetiConclusiImporto\n\n**RIFERIMENTI NORMATIVI:**\n- Elenca tutti i riferimenti normativi citati (codice, articolo, descrizione)\n\nIMPORTANTE:\n- Converti tutte le date nel formato YYYY-MM-DD\n- Converti tutti gli importi in numeri decimali (senza simbolo €)\n- Converti le superfici in numeri decimali (senza unità di misura)\n- Per i valori booleani usa true/false\n- Se un campo non è presente nel documento, omettilo o impostalo a null\n- Mantieni la struttura gerarchica per le unità immobiliari e i loro interventi\n\nDocumento da analizzare:\n{{documentText}}",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Dichiarazione Assenza conflitto d'interesse",
    "category": "autocertificazione",
    "description": "",
    "extractionSchema": {
      "fields": []
    },
    "validationRules": [],
    "promptTemplate": "estrai principalemente le informazioni del Titolare effettivo",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Dichiarazione Sostitutiva Anti-Duplicazione Finanziamenti PNRR (DPR 445/2000)",
    "category": "autocertificazione",
    "description": "Template per dichiarazioni sostitutive rese ai sensi degli artt. 46 e 47 del DPR 445/2000, relative al rispetto del divieto di doppio finanziamento ai sensi dell'art. 9 del Reg. (UE) 2021/241, nell'ambito di progetti PNRR",
    "extractionSchema": {
      "fields": [
        {
          "name": "intestazioneEnte.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione dell'ente/istituto che emette la dichiarazione (intestazione)"
        },
        {
          "name": "intestazioneEnte.indirizzo",
          "type": "string",
          "required": true,
          "description": "Indirizzo completo dell'ente emittente (via, numero civico, CAP, città, provincia)"
        },
        {
          "name": "intestazioneEnte.emailGenerica",
          "type": "string",
          "format": "email",
          "required": false,
          "description": "Indirizzo email ordinario dell'ente emittente"
        },
        {
          "name": "titoloDocumento",
          "type": "string",
          "required": true,
          "description": "Titolo completo della dichiarazione come riportato nel documento"
        },
        {
          "name": "riferimentiNormativi",
          "type": "array",
          "required": true,
          "description": "Lista dei riferimenti normativi citati nel documento (es. DPR 445/2000 artt. 46 e 47, Reg. UE 2021/241 art. 9)"
        },
        {
          "name": "oggetto.programma",
          "type": "string",
          "required": true,
          "description": "Nome del programma di finanziamento (es. Piano Nazionale di Ripresa e Resilienza)"
        },
        {
          "name": "oggetto.missione",
          "type": "string",
          "required": true,
          "description": "Missione PNRR di riferimento (es. Missione 4 – Istruzione e ricerca)"
        },
        {
          "name": "oggetto.componente",
          "type": "string",
          "required": true,
          "description": "Componente PNRR di riferimento (es. Componente 1 – Potenziamento dell'offerta dei servizi di istruzione)"
        },
        {
          "name": "oggetto.investimento",
          "type": "string",
          "required": true,
          "description": "Codice e titolo dell'investimento PNRR (es. Investimento 1.4)"
        },
        {
          "name": "oggetto.descrizioneInvestimento",
          "type": "string",
          "required": true,
          "description": "Descrizione estesa dell'investimento PNRR come riportata nel documento"
        },
        {
          "name": "oggetto.tipoIntervento",
          "type": "string",
          "required": true,
          "description": "Tipologia specifica di intervento finanziato (es. interventi di tutoraggio e formazione)"
        },
        {
          "name": "oggetto.avvisoProt",
          "type": "string",
          "required": true,
          "description": "Numero di protocollo dell'avviso di riferimento"
        },
        {
          "name": "oggetto.avvisoData",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data dell'avviso di riferimento"
        },
        {
          "name": "progetto.codiceCUP",
          "type": "string",
          "format": "Codice CUP standard (15 caratteri alfanumerici)",
          "required": true,
          "description": "Codice Unico di Progetto (CUP) assegnato al progetto"
        },
        {
          "name": "progetto.codiceLocale",
          "type": "string",
          "required": false,
          "description": "Codice locale di progetto assegnato dall'ente gestore o dall'amministrazione"
        },
        {
          "name": "progetto.titolo",
          "type": "string",
          "required": true,
          "description": "Titolo del progetto finanziato"
        },
        {
          "name": "enteGestore.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione dell'ente gestore del progetto"
        },
        {
          "name": "enteGestore.codiceFiscale",
          "type": "string",
          "format": "11 cifre numeriche per P.IVA o 16 caratteri alfanumerici per CF",
          "required": true,
          "description": "Codice fiscale o partita IVA dell'ente gestore"
        },
        {
          "name": "enteGestore.sedeLegale.indirizzo",
          "type": "string",
          "required": true,
          "description": "Via e numero civico della sede legale dell'ente gestore"
        },
        {
          "name": "enteGestore.sedeLegale.cap",
          "type": "string",
          "format": "5 cifre numeriche",
          "required": true,
          "description": "CAP della sede legale dell'ente gestore"
        },
        {
          "name": "enteGestore.telefono",
          "type": "string",
          "required": false,
          "description": "Numero di telefono dell'ente gestore"
        },
        {
          "name": "enteGestore.pec",
          "type": "string",
          "format": "email PEC",
          "required": true,
          "description": "Indirizzo PEC (Posta Elettronica Certificata) dell'ente gestore"
        },
        {
          "name": "scuolaCapofila.denominazione",
          "type": "string",
          "required": false,
          "description": "Denominazione della scuola paritaria non commerciale capofila del progetto"
        },
        {
          "name": "dichiarante.cognome",
          "type": "string",
          "required": true,
          "description": "Cognome del soggetto dichiarante (legale rappresentante)"
        },
        {
          "name": "dichiarante.nome",
          "type": "string",
          "required": true,
          "description": "Nome del soggetto dichiarante (legale rappresentante)"
        },
        {
          "name": "dichiarante.luogoNascita",
          "type": "string",
          "required": true,
          "description": "Comune di nascita del dichiarante"
        },
        {
          "name": "dichiarante.provinciaNascita",
          "type": "string",
          "format": "2 lettere maiuscole",
          "required": true,
          "description": "Sigla della provincia di nascita del dichiarante"
        },
        {
          "name": "dichiarante.dataNascita",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di nascita del dichiarante"
        },
        {
          "name": "dichiarante.codiceFiscale",
          "type": "string",
          "format": "16 caratteri alfanumerici",
          "required": true,
          "description": "Codice fiscale del dichiarante"
        },
        {
          "name": "dichiarante.qualifica",
          "type": "string",
          "required": true,
          "description": "Qualifica del dichiarante (es. legale rappresentante, organo titolare del potere di impegnare l'Amministrazione)"
        },
        {
          "name": "contenutoDichiarazione.coperturaCostiEsclusivamenteRRF",
          "type": "boolean",
          "required": true,
          "description": "Indica se i costi del progetto sono coperti esclusivamente da fonte RRF (true) oppure da fonti miste (false)"
        },
        {
          "name": "contenutoDichiarazione.fontiFinanziamento.importoRRF",
          "type": "number",
          "required": false,
          "description": "Importo in EUR coperto dalla fonte RRF/PNRR (valorizzato solo se copertura mista)"
        },
        {
          "name": "contenutoDichiarazione.fontiFinanziamento.importoAltreFontiPubbliche",
          "type": "number",
          "required": false,
          "description": "Importo in EUR coperto da altre fonti pubbliche (nazionali/regionali/locali)"
        },
        {
          "name": "contenutoDichiarazione.fontiFinanziamento.descrizioneAltreFontiPubbliche",
          "type": "string",
          "required": false,
          "description": "Specifica delle altre fonti di finanziamento pubbliche utilizzate"
        },
        {
          "name": "contenutoDichiarazione.fontiFinanziamento.importoAltreFontiNonPubbliche",
          "type": "number",
          "required": false,
          "description": "Importo in EUR coperto da fonti di finanziamento non pubbliche"
        },
        {
          "name": "contenutoDichiarazione.fontiFinanziamento.descrizioneAltreFontiNonPubbliche",
          "type": "string",
          "required": false,
          "description": "Specifica delle fonti di finanziamento non pubbliche utilizzate"
        },
        {
          "name": "contenutoDichiarazione.fontiFinanziamento.importoComplessivoProgetto",
          "type": "number",
          "required": false,
          "description": "Importo complessivo totale del progetto in EUR"
        },
        {
          "name": "contenutoDichiarazione.conformitaMisuraPNRR",
          "type": "boolean",
          "required": true,
          "description": "Dichiarazione che solo i costi indicati concorrono al raggiungimento della performance della Misura PNRR"
        },
        {
          "name": "luogoFirma",
          "type": "string",
          "required": true,
          "description": "Luogo in cui è stata firmata la dichiarazione"
        },
        {
          "name": "dataFirma",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di sottoscrizione della dichiarazione"
        },
        {
          "name": "firmaDigitale",
          "type": "boolean",
          "required": false,
          "description": "Indica se la dichiarazione è sottoscritta con firma digitale"
        },
        {
          "name": "privacyConsapevolezza.dpr445Sanzioni",
          "type": "boolean",
          "required": true,
          "description": "Indica se il dichiarante è consapevole delle sanzioni penali ex art. 76 DPR 445/2000 per false dichiarazioni"
        },
        {
          "name": "privacyConsapevolezza.divietoDoppioFinanziamento",
          "type": "boolean",
          "required": true,
          "description": "Indica se il dichiarante è consapevole del divieto di doppio finanziamento ex art. 9 Reg. UE 2021/241"
        },
        {
          "name": "privacyNote.normativaPrivacy",
          "type": "array",
          "required": false,
          "description": "Lista dei riferimenti normativi sulla privacy citati nel documento (es. D.Lgs 196/2003, Reg. UE 2016/679, D.Lgs 101/2018)"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "dichiarante.codiceFiscale",
        "message": "Il codice fiscale del dichiarante è obbligatorio per l'identificazione univoca del soggetto",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "dichiarante.codiceFiscale",
        "message": "Il codice fiscale del dichiarante deve essere composto da 16 caratteri alfanumerici nel formato standard italiano",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "progetto.codiceCUP",
        "message": "Il Codice Unico di Progetto (CUP) è obbligatorio per l'identificazione del progetto PNRR",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "progetto.codiceCUP",
        "message": "Il CUP deve rispettare il formato standard a 15 caratteri alfanumerici assegnato da CUPWeb",
        "severity": "warning"
      },
      {
        "type": "required_field",
        "field": "enteGestore.pec",
        "message": "La PEC dell'ente gestore è obbligatoria per le comunicazioni ufficiali",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "enteGestore.pec",
        "message": "L'indirizzo PEC deve essere un indirizzo email valido nel formato standard",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "enteGestore.codiceFiscale",
        "message": "Il codice fiscale/partita IVA dell'ente gestore deve essere composto da 11 cifre (P.IVA) o 16 caratteri (CF)",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "enteGestore.denominazione",
        "message": "La denominazione dell'ente gestore deve corrispondere a quella riportata nell'intestazione del documento",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "contenutoDichiarazione.fontiFinanziamento.importoComplessivoProgetto",
        "message": "Se la copertura non è esclusivamente RRF, l'importo complessivo deve essere uguale alla somma di importoRRF + importoAltreFontiPubbliche + importoAltreFontiNonPubbliche",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "contenutoDichiarazione.coperturaCostiEsclusivamenteRRF",
        "message": "Se coperturaCostiEsclusivamenteRRF è true, i campi delle fonti di finanziamento alternative non devono essere valorizzati",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "dataFirma",
        "message": "La data di firma della dichiarazione è obbligatoria",
        "severity": "error"
      },
      {
        "type": "range_check",
        "field": "dataFirma",
        "message": "La data di firma non può essere antecedente alla data dell'avviso di riferimento (oggetto.avvisoData)",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "dichiarante.qualifica",
        "message": "Il dichiarante deve rivestire la qualifica di legale rappresentante o organo titolare del potere di impegnare l'ente gestore indicato",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "privacyConsapevolezza.dpr445Sanzioni",
        "message": "La consapevolezza delle sanzioni penali ex art. 76 DPR 445/2000 deve essere esplicitamente dichiarata nel documento",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "privacyConsapevolezza.divietoDoppioFinanziamento",
        "message": "La consapevolezza del divieto di doppio finanziamento ex art. 9 Reg. UE 2021/241 deve essere esplicitamente dichiarata",
        "severity": "error"
      }
    ],
    "promptTemplate": "Sei un esperto di documentazione amministrativa della Pubblica Amministrazione italiana. Analizza il seguente documento di dichiarazione sostitutiva anti-duplicazione finanziamenti PNRR (DPR 445/2000) ed estrai in modo preciso e strutturato tutti i campi indicati.\n\nCAMPI DA ESTRARRE:\n1. intestazioneEnte.denominazione: denominazione dell'ente nell'intestazione\n2. intestazioneEnte.indirizzo: indirizzo completo nell'intestazione\n3. intestazioneEnte.emailGenerica: email ordinaria nell'intestazione\n4. titoloDocumento: titolo completo della dichiarazione\n5. riferimentiNormativi: array di tutti i riferimenti normativi citati\n6. oggetto.programma: nome del programma (es. PNRR)\n7. oggetto.missione: missione PNRR\n8. oggetto.componente: componente PNRR\n9. oggetto.investimento: codice e titolo investimento\n10. oggetto.descrizioneInvestimento: descrizione estesa investimento\n11. oggetto.tipoIntervento: tipologia specifica di intervento\n12. oggetto.avvisoProt: numero protocollo avviso\n13. oggetto.avvisoData: data avviso (formato YYYY-MM-DD)\n14. progetto.codiceCUP: codice CUP del progetto\n15. progetto.codiceLocale: codice locale di progetto\n16. progetto.titolo: titolo del progetto\n17. enteGestore.denominazione: denominazione ente gestore\n18. enteGestore.codiceFiscale: CF o P.IVA ente gestore\n19. enteGestore.sedeLegale.indirizzo: via e numero sede legale\n20. enteGestore.sedeLegale.cap: CAP sede legale\n21. enteGestore.telefono: numero di telefono\n22. enteGestore.pec: indirizzo PEC\n23. scuolaCapofila.denominazione: denominazione scuola capofila (se presente)\n24. dichiarante.cognome: cognome del dichiarante\n25. dichiarante.nome: nome del dichiarante\n26. dichiarante.luogoNascita: comune di nascita\n27. dichiarante.provinciaNascita: sigla provincia di nascita\n28. dichiarante.dataNascita: data di nascita (formato YYYY-MM-DD)\n29. dichiarante.codiceFiscale: codice fiscale del dichiarante (16 caratteri)\n30. dichiarante.qualifica: qualifica del dichiarante\n31. contenutoDichiarazione.coperturaCostiEsclusivamenteRRF: true se copertura solo RRF, false se mista\n32. contenutoDichiarazione.fontiFinanziamento.importoRRF: importo RRF in EUR (se copertura mista)\n33. contenutoDichiarazione.fontiFinanziamento.importoAltreFontiPubbliche: importo altre fonti pubbliche in EUR\n34. contenutoDichiarazione.fontiFinanziamento.descrizioneAltreFontiPubbliche: descrizione altre fonti pubbliche\n35. contenutoDichiarazione.fontiFinanziamento.importoAltreFontiNonPubbliche: importo fonti non pubbliche in EUR\n36. contenutoDichiarazione.fontiFinanziamento.descrizioneAltreFontiNonPubbliche: descrizione fonti non pubbliche\n37. contenutoDichiarazione.fontiFinanziamento.importoComplessivoProgetto: importo complessivo progetto in EUR\n38. contenutoDichiarazione.conformitaMisuraPNRR: true se dichiarata conformità alla misura PNRR\n39. luogoFirma: luogo di firma\n40. dataFirma: data di firma (formato YYYY-MM-DD)\n41. firmaDigitale: true se presente firma digitale\n42. privacyConsapevolezza.dpr445Sanzioni: true se dichiarata consapevolezza sanzioni art. 76 DPR 445/2000\n43. privacyConsapevolezza.divietoDoppioFinanziamento: true se dichiarata consapevolezza divieto doppio finanziamento\n44. privacyNote.normativaPrivacy: array riferimenti normativi privacy\n\nISTRUZIONI:\n- Restituisci SOLO un oggetto JSON valido con i campi sopra elencati\n- Per i campi non presenti nel documento usa null\n- Le date devono essere nel formato YYYY-MM-DD\n- Gli importi devono essere numeri senza simboli di valuta\n- I campi booleani devono essere true o false\n- Per i campi array, restituisci un array anche se contiene un solo elemento\n- Presta attenzione alla distinzione tra ente gestore e scuola capofila\n\nDOCUMENTO DA ANALIZZARE:\n{{documentText}}",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Template Autocertificazione (DPR 445)/ Dichiarazione Sostitutiva",
    "category": "autocertificazione",
    "description": "Template auto-generato per Autocertificazione (DPR 445)/ Dichiarazione Sostitutiva",
    "extractionSchema": {
      "fields": []
    },
    "validationRules": [],
    "promptTemplate": "",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Avviso / Bando / Manifestazione di Interesse - Avviso PNRR",
    "category": "avviso",
    "description": "Template per l'estrazione strutturata di avvisi, bandi e manifestazioni di interesse in ambito PA, con particolare riferimento a documenti PNRR e atti di concessione collegati all'avviso pubblico.",
    "extractionSchema": {
      "fields": [
        {
          "name": "titoloDocumento",
          "type": "string",
          "required": true,
          "description": "Titolo principale del documento"
        },
        {
          "name": "categoriaDocumento",
          "type": "string",
          "required": true,
          "description": "Categoria documentale o tipologia dell'atto"
        },
        {
          "name": "programma",
          "type": "string",
          "required": true,
          "description": "Programma o iniziativa di riferimento, ad esempio PNRR"
        },
        {
          "name": "missione",
          "type": "string",
          "required": true,
          "description": "Missione del programma di riferimento"
        },
        {
          "name": "componente",
          "type": "string",
          "required": true,
          "description": "Componente del programma di riferimento"
        },
        {
          "name": "investimento",
          "type": "string",
          "required": true,
          "description": "Investimento o sub-misura di riferimento"
        },
        {
          "name": "oggettoProgetto",
          "type": "string",
          "required": true,
          "description": "Descrizione sintetica del progetto o intervento"
        },
        {
          "name": "cup",
          "type": "string",
          "format": "^[A-Z0-9]{15}$",
          "required": true,
          "description": "Codice Unico di Progetto"
        },
        {
          "name": "avvisoPubblico.numeroProtocollo",
          "type": "string",
          "required": true,
          "description": "Numero di protocollo dell'avviso pubblico"
        },
        {
          "name": "avvisoPubblico.data",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data dell'avviso pubblico"
        },
        {
          "name": "finanziamento.fonte",
          "type": "string",
          "required": true,
          "description": "Fonte del finanziamento"
        },
        {
          "name": "finanziamento.unioneEuropea",
          "type": "boolean",
          "required": true,
          "description": "Indicatore di finanziamento da parte dell'Unione Europea"
        },
        {
          "name": "finanziamento.nextGenerationEu",
          "type": "boolean",
          "required": true,
          "description": "Indicatore di finanziamento Next Generation EU"
        },
        {
          "name": "parti",
          "type": "array",
          "required": true,
          "description": "Elenco delle parti coinvolte nel documento"
        },
        {
          "name": "parti[].denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione della parte"
        },
        {
          "name": "parti[].codiceFiscale",
          "type": "string",
          "format": "^[0-9A-Z]{11,16}$",
          "required": true,
          "description": "Codice fiscale della parte"
        },
        {
          "name": "parti[].ruolo",
          "type": "string",
          "required": true,
          "description": "Ruolo della parte nel documento"
        },
        {
          "name": "parti[].rappresentante.nome",
          "type": "string",
          "required": false,
          "description": "Nome del rappresentante legale o delegato"
        },
        {
          "name": "parti[].rappresentante.cognome",
          "type": "string",
          "required": false,
          "description": "Cognome del rappresentante legale o delegato"
        },
        {
          "name": "parti[].rappresentante.qualifica",
          "type": "string",
          "required": false,
          "description": "Qualifica del rappresentante"
        },
        {
          "name": "parti[].sedeLegale.comune",
          "type": "string",
          "required": false,
          "description": "Comune della sede legale"
        },
        {
          "name": "parti[].sedeLegale.indirizzo",
          "type": "string",
          "required": false,
          "description": "Indirizzo della sede legale"
        },
        {
          "name": "parti[].sedeLegale.cap",
          "type": "string",
          "format": "^\\d{5}$",
          "required": false,
          "description": "CAP della sede legale"
        },
        {
          "name": "parti[].sedeLegale.provincia",
          "type": "string",
          "format": "^[A-Z]{2}$",
          "required": false,
          "description": "Provincia della sede legale"
        },
        {
          "name": "parti[].sedeLegale.nazione",
          "type": "string",
          "required": false,
          "description": "Nazione della sede legale"
        },
        {
          "name": "progetto.codice",
          "type": "string",
          "required": false,
          "description": "Codice o identificativo interno del progetto"
        },
        {
          "name": "progetto.descrizione",
          "type": "string",
          "required": false,
          "description": "Descrizione completa del progetto"
        },
        {
          "name": "progetto.localizzazione.comune",
          "type": "string",
          "required": false,
          "description": "Comune di localizzazione dell'intervento"
        },
        {
          "name": "progetto.localizzazione.indirizzo",
          "type": "string",
          "required": false,
          "description": "Indirizzo dell'intervento"
        },
        {
          "name": "progetto.localizzazione.provincia",
          "type": "string",
          "format": "^[A-Z]{2}$",
          "required": false,
          "description": "Provincia dell'intervento"
        },
        {
          "name": "progetto.localizzazione.cap",
          "type": "string",
          "format": "^\\d{5}$",
          "required": false,
          "description": "CAP dell'intervento"
        },
        {
          "name": "progetto.localizzazione.regione",
          "type": "string",
          "required": false,
          "description": "Regione dell'intervento"
        },
        {
          "name": "progetto.importoFinanziato",
          "type": "number",
          "required": false,
          "description": "Importo finanziato al progetto in euro"
        },
        {
          "name": "progetto.importoTotale",
          "type": "number",
          "required": false,
          "description": "Importo complessivo del progetto in euro"
        },
        {
          "name": "progetto.obiettivi",
          "type": "array",
          "required": false,
          "description": "Elenco degli obiettivi del progetto"
        },
        {
          "name": "progetto.obiettivi[]",
          "type": "string",
          "required": false,
          "description": "Singolo obiettivo del progetto"
        },
        {
          "name": "progetto.indicatori",
          "type": "array",
          "required": false,
          "description": "Elenco degli indicatori di progetto"
        },
        {
          "name": "progetto.indicatori[].nome",
          "type": "string",
          "required": false,
          "description": "Nome dell'indicatore"
        },
        {
          "name": "progetto.indicatori[].valore",
          "type": "number",
          "required": false,
          "description": "Valore numerico dell'indicatore"
        },
        {
          "name": "progetto.indicatori[].unitaMisura",
          "type": "string",
          "required": false,
          "description": "Unità di misura dell'indicatore"
        },
        {
          "name": "progetto.parametriPrestazionali",
          "type": "array",
          "required": false,
          "description": "Elenco dei parametri prestazionali o tecnici del progetto"
        },
        {
          "name": "progetto.parametriPrestazionali[].nome",
          "type": "string",
          "required": false,
          "description": "Nome del parametro prestazionale"
        },
        {
          "name": "progetto.parametriPrestazionali[].valore",
          "type": "number",
          "required": false,
          "description": "Valore del parametro prestazionale"
        },
        {
          "name": "progetto.parametriPrestazionali[].unitaMisura",
          "type": "string",
          "required": false,
          "description": "Unità di misura del parametro prestazionale"
        },
        {
          "name": "progetto.parametriPrestazionali[].soglia",
          "type": "number",
          "required": false,
          "description": "Soglia o valore obiettivo del parametro"
        },
        {
          "name": "progetto.datiTecnici",
          "type": "object",
          "required": false,
          "description": "Dati tecnici del progetto"
        },
        {
          "name": "progetto.datiTecnici.superficie",
          "type": "number",
          "required": false,
          "description": "Superficie interessata dall'intervento"
        },
        {
          "name": "progetto.datiTecnici.volume",
          "type": "number",
          "required": false,
          "description": "Volume interessato dall'intervento"
        },
        {
          "name": "progetto.datiTecnici.capienza",
          "type": "number",
          "required": false,
          "description": "Capienza o numero posti"
        },
        {
          "name": "progetto.datiTecnici.classeEnergetica",
          "type": "string",
          "required": false,
          "description": "Classe energetica dichiarata"
        },
        {
          "name": "progetto.datiTecnici.dnsh",
          "type": "boolean",
          "required": false,
          "description": "Indicatore di conformità al principio DNSH"
        },
        {
          "name": "riferimentiNormativi",
          "type": "array",
          "required": false,
          "description": "Elenco dei riferimenti normativi citati nel documento"
        },
        {
          "name": "riferimentiNormativi[].tipo",
          "type": "string",
          "required": false,
          "description": "Tipo di riferimento normativo"
        },
        {
          "name": "riferimentiNormativi[].numero",
          "type": "string",
          "required": false,
          "description": "Numero o identificativo dell'atto normativo"
        },
        {
          "name": "riferimentiNormativi[].data",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data dell'atto normativo"
        },
        {
          "name": "riferimentiNormativi[].titolo",
          "type": "string",
          "required": false,
          "description": "Titolo o oggetto dell'atto normativo"
        },
        {
          "name": "riferimentiNormativi[].articolo",
          "type": "string",
          "required": false,
          "description": "Articolo o comma richiamato"
        },
        {
          "name": "riferimentiNormativi[].enteEmittente",
          "type": "string",
          "required": false,
          "description": "Ente o istituzione emittente"
        },
        {
          "name": "scadenze",
          "type": "array",
          "required": false,
          "description": "Elenco delle scadenze o termini presenti nel documento"
        },
        {
          "name": "scadenze[].descrizione",
          "type": "string",
          "required": false,
          "description": "Descrizione della scadenza"
        },
        {
          "name": "scadenze[].data",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data della scadenza"
        },
        {
          "name": "scadenze[].ora",
          "type": "string",
          "format": "^([01]\\d|2[0-3]):[0-5]\\d$",
          "required": false,
          "description": "Ora della scadenza"
        },
        {
          "name": "condizioniPartecipazione",
          "type": "array",
          "required": false,
          "description": "Condizioni o requisiti di partecipazione"
        },
        {
          "name": "condizioniPartecipazione[]",
          "type": "string",
          "required": false,
          "description": "Singola condizione di partecipazione"
        },
        {
          "name": "allegati",
          "type": "array",
          "required": false,
          "description": "Elenco degli allegati richiamati nel documento"
        },
        {
          "name": "allegati[].nome",
          "type": "string",
          "required": false,
          "description": "Nome dell'allegato"
        },
        {
          "name": "allegati[].tipo",
          "type": "string",
          "required": false,
          "description": "Tipo di allegato"
        },
        {
          "name": "allegati[].obbligatorio",
          "type": "boolean",
          "required": false,
          "description": "Indicatore se l'allegato è obbligatorio"
        },
        {
          "name": "allegati[].descrizione",
          "type": "string",
          "required": false,
          "description": "Descrizione dell'allegato"
        },
        {
          "name": "importi",
          "type": "object",
          "required": false,
          "description": "Sezione importi e valori economici"
        },
        {
          "name": "importi.importoTotale",
          "type": "number",
          "required": false,
          "description": "Importo totale complessivo"
        },
        {
          "name": "importi.importoConcesso",
          "type": "number",
          "required": false,
          "description": "Importo concesso o finanziato"
        },
        {
          "name": "importi.importoRichiesto",
          "type": "number",
          "required": false,
          "description": "Importo richiesto"
        },
        {
          "name": "importi.valuta",
          "type": "string",
          "required": false,
          "description": "Valuta degli importi"
        },
        {
          "name": "firmatario",
          "type": "object",
          "required": false,
          "description": "Dati del firmatario dell'atto"
        },
        {
          "name": "firmatario.nome",
          "type": "string",
          "required": false,
          "description": "Nome del firmatario"
        },
        {
          "name": "firmatario.cognome",
          "type": "string",
          "required": false,
          "description": "Cognome del firmatario"
        },
        {
          "name": "firmatario.qualifica",
          "type": "string",
          "required": false,
          "description": "Qualifica del firmatario"
        },
        {
          "name": "firmatario.ente",
          "type": "string",
          "required": false,
          "description": "Ente di appartenenza del firmatario"
        },
        {
          "name": "firmatario.dataFirma",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di firma"
        },
        {
          "name": "firmatario.firmaDigitale",
          "type": "boolean",
          "required": false,
          "description": "Indicatore di firma digitale"
        },
        {
          "name": "note",
          "type": "array",
          "required": false,
          "description": "Note o annotazioni estratte dal documento"
        },
        {
          "name": "note[]",
          "type": "string",
          "required": false,
          "description": "Singola nota"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "titoloDocumento",
        "message": "Il titolo del documento è obbligatorio",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "cup",
        "message": "Il CUP è obbligatorio nei documenti di progetto finanziati",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "cup",
        "message": "Il CUP deve rispettare il formato alfanumerico previsto di 15 caratteri",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "progetto.importoFinanziato",
        "message": "L'importo finanziato non deve superare l'importo totale del progetto",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "parti",
        "message": "Le parti devono includere almeno un soggetto concedente e un soggetto attuatore coerenti con il testo",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "finanziamento.nextGenerationEu",
        "message": "Se il documento richiama PNRR o Unione Europea, il finanziamento Next Generation EU deve risultare coerente",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "progetto.datiTecnici.dnsh",
        "message": "Se il documento richiama il principio DNSH, il campo DNSH dovrebbe essere valorizzato coerentemente",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "avvisoPubblico.data",
        "message": "La data dell'avviso deve essere in formato ISO YYYY-MM-DD",
        "severity": "error"
      },
      {
        "type": "range_check",
        "field": "progetto.importoFinanziato",
        "message": "L'importo finanziato deve essere maggiore di zero",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "firmatario.ente",
        "message": "L'ente del firmatario deve essere coerente con una delle parti indicate nel documento",
        "severity": "warning"
      }
    ],
    "promptTemplate": "Estrai in modo esaustivo tutti i campi strutturati presenti nel documento di categoria Avviso/Bando/Manifestazione di Interesse, con particolare attenzione a documenti PNRR, avvisi pubblici e atti di concessione collegati. Restituisci solo i valori effettivamente presenti nel testo, senza inferenze non supportate.\n\nCampi da estrarre:\n- titoloDocumento\n- categoriaDocumento\n- programma\n- missione\n- componente\n- investimento\n- oggettoProgetto\n- cup\n- avvisoPubblico.numeroProtocollo\n- avvisoPubblico.data\n- finanziamento.fonte\n- finanziamento.unioneEuropea\n- finanziamento.nextGenerationEu\n- parti[].denominazione\n- parti[].codiceFiscale\n- parti[].ruolo\n- parti[].rappresentante.nome\n- parti[].rappresentante.cognome\n- parti[].rappresentante.qualifica\n- parti[].sedeLegale.comune\n- parti[].sedeLegale.indirizzo\n- parti[].sedeLegale.cap\n- parti[].sedeLegale.provincia\n- parti[].sedeLegale.nazione\n- progetto.codice\n- progetto.descrizione\n- progetto.localizzazione.comune\n- progetto.localizzazione.indirizzo\n- progetto.localizzazione.provincia\n- progetto.localizzazione.cap\n- progetto.localizzazione.regione\n- progetto.importoFinanziato\n- progetto.importoTotale\n- progetto.obiettivi[]\n- progetto.indicatori[].nome\n- progetto.indicatori[].valore\n- progetto.indicatori[].unitaMisura\n- progetto.parametriPrestazionali[].nome\n- progetto.parametriPrestazionali[].valore\n- progetto.parametriPrestazionali[].unitaMisura\n- progetto.parametriPrestazionali[].soglia\n- progetto.datiTecnici.superficie\n- progetto.datiTecnici.volume\n- progetto.datiTecnici.capienza\n- progetto.datiTecnici.classeEnergetica\n- progetto.datiTecnici.dnsh\n- riferimentiNormativi[].tipo\n- riferimentiNormativi[].numero\n- riferimentiNormativi[].data\n- riferimentiNormativi[].titolo\n- riferimentiNormativi[].articolo\n- riferimentiNormativi[].enteEmittente\n- scadenze[].descrizione\n- scadenze[].data\n- scadenze[].ora\n- condizioniPartecipazione[]\n- allegati[].nome\n- allegati[].tipo\n- allegati[].obbligatorio\n- allegati[].descrizione\n- importi.importoTotale\n- importi.importoConcesso\n- importi.importoRichiesto\n- importi.valuta\n- firmatario.nome\n- firmatario.cognome\n- firmatario.qualifica\n- firmatario.ente\n- firmatario.dataFirma\n- firmatario.firmaDigitale\n- note[]\n\nRegole di estrazione:\n1. Mantieni la struttura nidificata e gli array quando presenti più elementi omogenei.\n2. Per i riferimenti normativi, estrai ogni atto citato come elemento separato dell'array.\n3. Per importi e parametri tecnici, normalizza i numeri in formato numerico senza simboli di valuta.\n4. Se un campo non è presente, valorizzalo come null o array vuoto secondo il tipo.\n5. Non unire campi distinti anche se semanticamente simili; conserva la granularità massima.\n6. Estrai anche dati secondari come protocolli, date, sedi, rappresentanti, allegati, scadenze, indicatori, parametri prestazionali e note.",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Carichi Fiscali AdE - Art. 48-bis DPR 602/73",
    "category": "carichi_fiscali",
    "description": "Template per documenti di verifica inadempienza fiscale emessi dall'Agenzia delle Entrate-Riscossione ai sensi dell'art. 48-bis del D.P.R. 602/73, relativi a richieste di controllo su soggetti destinatari di pagamenti da parte della Pubblica Amministrazione",
    "extractionSchema": {
      "fields": [
        {
          "name": "identificativoUnivocoRichiesta",
          "type": "string",
          "format": "Stringa numerica di circa 15 cifre",
          "required": true,
          "description": "Codice identificativo univoco della richiesta di verifica inadempienza"
        },
        {
          "name": "codiceFiscale",
          "type": "string",
          "format": "11 cifre per persone giuridiche, 16 caratteri alfanumerici per persone fisiche",
          "required": true,
          "description": "Codice fiscale del soggetto verificato (persona fisica o giuridica)"
        },
        {
          "name": "identificativoPagamento",
          "type": "string",
          "format": "Stringa numerica",
          "required": true,
          "description": "Identificativo del pagamento oggetto della verifica"
        },
        {
          "name": "dataInserimento",
          "type": "date",
          "format": "DD/MM/YYYY - HH:mm",
          "required": true,
          "description": "Data e ora di inserimento della richiesta nel sistema"
        },
        {
          "name": "oraInserimento",
          "type": "string",
          "format": "HH:mm",
          "required": false,
          "description": "Ora di inserimento della richiesta nel sistema"
        },
        {
          "name": "importo",
          "type": "number",
          "format": "Numero decimale con due cifre decimali, separatore virgola",
          "required": true,
          "description": "Importo in EUR oggetto della verifica di inadempienza"
        },
        {
          "name": "statoRichiesta",
          "type": "string",
          "format": "Valori attesi: 'Soggetto non inadempiente', 'Soggetto inadempiente'",
          "required": true,
          "description": "Esito della verifica di inadempienza fiscale del soggetto"
        },
        {
          "name": "codiceUtente",
          "type": "string",
          "format": "Stringa alfanumerica (es. RMMIN5022)",
          "required": true,
          "description": "Codice identificativo dell'utente o ufficio richiedente presso la PA"
        },
        {
          "name": "entePA.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione principale dell'ente della Pubblica Amministrazione richiedente"
        },
        {
          "name": "entePA.dipartimento",
          "type": "string",
          "required": false,
          "description": "Dipartimento o struttura organizzativa interna dell'ente PA richiedente"
        },
        {
          "name": "entePA.sottoArticolazione",
          "type": "string",
          "required": false,
          "description": "Ulteriore articolazione organizzativa interna (es. sotto-dipartimento, direzione)"
        },
        {
          "name": "riferimentoNormativo.articolo",
          "type": "string",
          "format": "Es. 'art. 48-bis'",
          "required": true,
          "description": "Articolo normativo di riferimento della richiesta"
        },
        {
          "name": "riferimentoNormativo.decreto",
          "type": "string",
          "format": "Es. 'D.P.R. 602/73'",
          "required": true,
          "description": "Decreto o norma di riferimento della procedura"
        },
        {
          "name": "agenteRiscossione.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione dell'agente della riscossione che ha emesso il documento"
        },
        {
          "name": "agenteRiscossione.ruolo",
          "type": "string",
          "required": false,
          "description": "Ruolo istituzionale dell'agente della riscossione (es. agente per l'intero territorio nazionale)"
        },
        {
          "name": "agenteRiscossione.sedeLegale",
          "type": "string",
          "required": false,
          "description": "Indirizzo della sede legale dell'agente della riscossione"
        },
        {
          "name": "agenteRiscossione.codiceFiscale",
          "type": "string",
          "format": "11 cifre",
          "required": false,
          "description": "Codice fiscale dell'agente della riscossione"
        },
        {
          "name": "agenteRiscossione.partitaIva",
          "type": "string",
          "format": "11 cifre",
          "required": false,
          "description": "Partita IVA dell'agente della riscossione"
        },
        {
          "name": "agenteRiscossione.registroImprese",
          "type": "string",
          "required": false,
          "description": "Riferimento all'iscrizione nel Registro delle Imprese dell'agente della riscossione"
        },
        {
          "name": "esitoInadempienza",
          "type": "boolean",
          "required": true,
          "description": "Valore booleano derivato dallo stato richiesta: true se inadempiente, false se non inadempiente"
        },
        {
          "name": "annoRichiesta",
          "type": "number",
          "format": "YYYY",
          "required": false,
          "description": "Anno di riferimento della richiesta, desumibile dall'identificativo univoco o dalla data inserimento"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "identificativoUnivocoRichiesta",
        "message": "L'identificativo univoco della richiesta è obbligatorio e deve essere presente",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "codiceFiscale",
        "message": "Il codice fiscale del soggetto verificato è obbligatorio",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "codiceFiscale",
        "message": "Il codice fiscale deve essere di 11 cifre (persona giuridica) o 16 caratteri alfanumerici (persona fisica)",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "statoRichiesta",
        "message": "Lo stato della richiesta (esito inadempienza) è obbligatorio",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "esitoInadempienza",
        "message": "Il campo esitoInadempienza deve essere coerente con statoRichiesta: false se 'Soggetto non inadempiente', true se 'Soggetto inadempiente'",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "importo",
        "message": "L'importo deve essere un valore numerico positivo con al massimo due decimali",
        "severity": "error"
      },
      {
        "type": "range_check",
        "field": "importo",
        "message": "L'importo soggetto a verifica art. 48-bis deve essere superiore a 5.000 EUR (soglia di legge)",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "dataInserimento",
        "message": "La data di inserimento deve essere nel formato DD/MM/YYYY con ora HH:mm",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "annoRichiesta",
        "message": "L'anno desumibile dall'identificativo univoco richiesta deve essere coerente con l'anno della data di inserimento",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "agenteRiscossione.partitaIva",
        "message": "La partita IVA dell'agente della riscossione deve essere composta da 11 cifre numeriche",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "agenteRiscossione.codiceFiscale",
        "message": "Il codice fiscale e la partita IVA dell'agente della riscossione devono coincidere per le persone giuridiche",
        "severity": "warning"
      },
      {
        "type": "required_field",
        "field": "entePA.denominazione",
        "message": "La denominazione dell'ente PA richiedente è obbligatoria",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "riferimentoNormativo.articolo",
        "message": "Il riferimento normativo (articolo) è obbligatorio per la validità del documento",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "riferimentoNormativo.decreto",
        "message": "Il decreto normativo di riferimento deve essere 'D.P.R. 602/73' per documenti di questa categoria",
        "severity": "error"
      }
    ],
    "promptTemplate": "Sei un esperto di documenti fiscali della Pubblica Amministrazione italiana. Analizza il seguente documento di verifica inadempienza fiscale emesso ai sensi dell'art. 48-bis del D.P.R. 602/73 e estrai in formato JSON strutturato tutti i seguenti campi:\n\n- identificativoUnivocoRichiesta: codice identificativo univoco della richiesta\n- codiceFiscale: codice fiscale del soggetto verificato\n- identificativoPagamento: identificativo del pagamento oggetto di verifica\n- dataInserimento: data e ora di inserimento della richiesta (formato DD/MM/YYYY - HH:mm)\n- oraInserimento: ora di inserimento (formato HH:mm)\n- importo: importo in EUR oggetto della verifica (numero decimale)\n- statoRichiesta: esito della verifica ('Soggetto non inadempiente' o 'Soggetto inadempiente')\n- esitoInadempienza: booleano (true=inadempiente, false=non inadempiente)\n- codiceUtente: codice identificativo dell'utente o ufficio richiedente\n- entePA.denominazione: denominazione principale dell'ente PA\n- entePA.dipartimento: dipartimento interno dell'ente PA (se presente)\n- entePA.sottoArticolazione: ulteriore articolazione organizzativa (se presente)\n- riferimentoNormativo.articolo: articolo normativo di riferimento\n- riferimentoNormativo.decreto: decreto normativo di riferimento\n- agenteRiscossione.denominazione: denominazione dell'agente della riscossione\n- agenteRiscossione.ruolo: ruolo istituzionale dell'agente\n- agenteRiscossione.sedeLegale: indirizzo sede legale\n- agenteRiscossione.codiceFiscale: codice fiscale agente riscossione\n- agenteRiscossione.partitaIva: partita IVA agente riscossione\n- agenteRiscossione.registroImprese: riferimento iscrizione registro imprese\n- annoRichiesta: anno della richiesta (YYYY)\n\nPer i campi non presenti nel documento, restituisci null. Restituisci esclusivamente un oggetto JSON valido senza testo aggiuntivo.",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Certificato Energetico APE standard",
    "category": "certificato_energetico",
    "description": "Template esaustivo per l'estrazione strutturata dell'Attestato di Prestazione Energetica (APE) di edifici o unità immobiliari della Pubblica Amministrazione italiana",
    "extractionSchema": {
      "fields": [
        {
          "name": "enteEmittente",
          "type": "string",
          "required": true,
          "description": "Regione o ente territoriale che emette o riferisce il documento"
        },
        {
          "name": "titoloDocumento",
          "type": "string",
          "required": true,
          "description": "Titolo del documento APE"
        },
        {
          "name": "codiceIdentificativo",
          "type": "string",
          "required": true,
          "description": "Codice identificativo univoco dell'attestato"
        },
        {
          "name": "dataScadenza",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di validità fino a cui l'APE è efficace"
        },
        {
          "name": "dataEmissione",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di emissione dell'attestato"
        },
        {
          "name": "paginaCorrente",
          "type": "number",
          "format": "intero",
          "required": false,
          "description": "Numero di pagina del documento"
        },
        {
          "name": "datiGenerali",
          "type": "object",
          "format": "oggetto strutturato",
          "required": true,
          "description": "Sezione dati generali dell'APE"
        },
        {
          "name": "datiGenerali.destinazioneUso",
          "type": "string",
          "required": true,
          "description": "Destinazione d'uso dell'immobile"
        },
        {
          "name": "datiGenerali.classificazioneDpr41293",
          "type": "string",
          "required": false,
          "description": "Classificazione secondo D.P.R. 412/93"
        },
        {
          "name": "datiGenerali.oggettoAttestato",
          "type": "string",
          "required": true,
          "description": "Oggetto dell'attestato: intero edificio, unità immobiliare, nuova costruzione, locazione, gruppo di unità immobiliari, altro"
        },
        {
          "name": "datiGenerali.numeroUnitaImmobiliari",
          "type": "number",
          "format": "intero",
          "required": false,
          "description": "Numero di unità immobiliari di cui è composto l'edificio"
        },
        {
          "name": "datiGenerali.tipoInterventoMotivazione",
          "type": "string",
          "required": false,
          "description": "Motivazione o contesto della redazione dell'APE, se presente"
        },
        {
          "name": "identificazioneImmobile",
          "type": "object",
          "format": "oggetto strutturato",
          "required": true,
          "description": "Dati identificativi dell'immobile"
        },
        {
          "name": "identificazioneImmobile.comune",
          "type": "string",
          "required": true,
          "description": "Comune dell'immobile"
        },
        {
          "name": "identificazioneImmobile.regione",
          "type": "string",
          "required": true,
          "description": "Regione dell'immobile"
        },
        {
          "name": "identificazioneImmobile.indirizzo",
          "type": "string",
          "required": true,
          "description": "Indirizzo dell'immobile"
        },
        {
          "name": "identificazioneImmobile.piano",
          "type": "string",
          "required": false,
          "description": "Piano dell'unità immobiliare"
        },
        {
          "name": "identificazioneImmobile.interno",
          "type": "string",
          "required": false,
          "description": "Interno dell'unità immobiliare"
        },
        {
          "name": "identificazioneImmobile.coordinateGis",
          "type": "object",
          "format": "oggetto strutturato",
          "required": false,
          "description": "Coordinate GIS dell'immobile"
        },
        {
          "name": "identificazioneImmobile.coordinateGis.latitudine",
          "type": "number",
          "required": false,
          "description": "Latitudine in coordinate decimali"
        },
        {
          "name": "identificazioneImmobile.coordinateGis.longitudine",
          "type": "number",
          "required": false,
          "description": "Longitudine in coordinate decimali"
        },
        {
          "name": "identificazioneImmobile.zonaClimatica",
          "type": "string",
          "required": true,
          "description": "Zona climatica dell'immobile"
        },
        {
          "name": "identificazioneImmobile.annoCostruzione",
          "type": "number",
          "format": "intero",
          "required": false,
          "description": "Anno di costruzione dell'edificio"
        },
        {
          "name": "identificazioneImmobile.superficieUtileRiscaldata",
          "type": "number",
          "required": true,
          "description": "Superficie utile riscaldata in m2"
        },
        {
          "name": "identificazioneImmobile.superficieUtileRaffrescata",
          "type": "number",
          "required": false,
          "description": "Superficie utile raffrescata in m2"
        },
        {
          "name": "identificazioneImmobile.volumeLordoRiscaldato",
          "type": "number",
          "required": true,
          "description": "Volume lordo riscaldato in m3"
        },
        {
          "name": "identificazioneImmobile.volumeLordoRaffrescato",
          "type": "number",
          "required": false,
          "description": "Volume lordo raffrescato in m3"
        },
        {
          "name": "identificazioneCatastale",
          "type": "object",
          "format": "oggetto strutturato",
          "required": false,
          "description": "Dati catastali dell'immobile"
        },
        {
          "name": "identificazioneCatastale.comuneCatastale",
          "type": "string",
          "required": false,
          "description": "Comune catastale con eventuale codice"
        },
        {
          "name": "identificazioneCatastale.sezione",
          "type": "string",
          "required": false,
          "description": "Sezione catastale"
        },
        {
          "name": "identificazioneCatastale.foglio",
          "type": "string",
          "required": false,
          "description": "Foglio catastale"
        },
        {
          "name": "identificazioneCatastale.particella",
          "type": "string",
          "required": false,
          "description": "Particella catastale"
        },
        {
          "name": "identificazioneCatastale.subalterni",
          "type": "array",
          "format": "array di stringhe o numeri",
          "required": false,
          "description": "Elenco dei subalterni catastali"
        },
        {
          "name": "serviziEnergeticiPresenti",
          "type": "object",
          "format": "oggetto strutturato",
          "required": true,
          "description": "Servizi energetici presenti nell'immobile"
        },
        {
          "name": "serviziEnergeticiPresenti.climatizzazioneInvernale",
          "type": "boolean",
          "required": true,
          "description": "Presenza del servizio di climatizzazione invernale"
        },
        {
          "name": "serviziEnergeticiPresenti.ventilazioneMeccanica",
          "type": "boolean",
          "required": true,
          "description": "Presenza del servizio di ventilazione meccanica"
        },
        {
          "name": "serviziEnergeticiPresenti.produzioneAcquaCaldaSanitaria",
          "type": "boolean",
          "required": true,
          "description": "Presenza del servizio di produzione acqua calda sanitaria"
        },
        {
          "name": "serviziEnergeticiPresenti.illuminazione",
          "type": "boolean",
          "required": true,
          "description": "Presenza del servizio di illuminazione"
        },
        {
          "name": "serviziEnergeticiPresenti.climatizzazioneEstiva",
          "type": "boolean",
          "required": true,
          "description": "Presenza del servizio di climatizzazione estiva"
        },
        {
          "name": "serviziEnergeticiPresenti.trasportoPersoneOCose",
          "type": "boolean",
          "required": true,
          "description": "Presenza del servizio di trasporto di persone o cose"
        },
        {
          "name": "prestazioneEnergeticaFabbricato",
          "type": "object",
          "format": "oggetto strutturato",
          "required": true,
          "description": "Indicatori di prestazione energetica del fabbricato"
        },
        {
          "name": "prestazioneEnergeticaFabbricato.classeEnergetica",
          "type": "string",
          "format": "A4|A3|A2|A1|B|C|D|E|F|G",
          "required": true,
          "description": "Classe energetica assegnata all'immobile"
        },
        {
          "name": "prestazioneEnergeticaFabbricato.epGlNren",
          "type": "number",
          "required": true,
          "description": "Indice di prestazione energetica globale non rinnovabile EPgl,nren in kWh/m2anno"
        },
        {
          "name": "prestazioneEnergeticaFabbricato.qualitaInverno",
          "type": "string",
          "required": false,
          "description": "Qualità della prestazione del fabbricato in inverno"
        },
        {
          "name": "prestazioneEnergeticaFabbricato.qualitaEstate",
          "type": "string",
          "required": false,
          "description": "Qualità della prestazione del fabbricato in estate"
        },
        {
          "name": "prestazioneEnergeticaFabbricato.riferimentoNuovi",
          "type": "string",
          "required": false,
          "description": "Riferimento di confronto per edifici nuovi"
        },
        {
          "name": "prestazioneEnergeticaFabbricato.riferimentoEsistenti",
          "type": "string",
          "required": false,
          "description": "Riferimento di confronto per edifici esistenti"
        },
        {
          "name": "prestazioneEnergeticaFabbricato.edificioNZEB",
          "type": "boolean",
          "required": false,
          "description": "Indicazione se l'edificio è a energia quasi zero"
        },
        {
          "name": "prestazioniImpianti",
          "type": "object",
          "format": "oggetto strutturato",
          "required": true,
          "description": "Prestazioni energetiche degli impianti e consumi stimati"
        },
        {
          "name": "prestazioniImpianti.fontiEnergeticheUtilizzate",
          "type": "array",
          "format": "array di stringhe",
          "required": true,
          "description": "Elenco delle fonti energetiche utilizzate"
        },
        {
          "name": "prestazioniImpianti.indiceEpGlNren",
          "type": "number",
          "required": false,
          "description": "Indice di prestazione energetica globale non rinnovabile riportato nella sezione impianti"
        },
        {
          "name": "prestazioniImpianti.indiceEpGlRen",
          "type": "number",
          "required": false,
          "description": "Indice di prestazione energetica globale rinnovabile EPgl,ren in kWh/m2anno"
        },
        {
          "name": "prestazioniImpianti.emissioniCo2",
          "type": "number",
          "required": false,
          "description": "Emissioni di CO2 in kg/m2anno"
        },
        {
          "name": "prestazioniImpianti.consumiStimati",
          "type": "array",
          "format": "array di oggetti",
          "required": false,
          "description": "Stima dei consumi annuali per fonte energetica"
        },
        {
          "name": "prestazioniImpianti.consumiStimati[].fonteEnergetica",
          "type": "string",
          "required": true,
          "description": "Fonte energetica associata al consumo stimato"
        },
        {
          "name": "prestazioniImpianti.consumiStimati[].quantitaAnnua",
          "type": "number",
          "required": true,
          "description": "Quantità annua consumata in uso standard"
        },
        {
          "name": "prestazioniImpianti.consumiStimati[].unitaMisura",
          "type": "string",
          "required": true,
          "description": "Unità di misura del consumo stimato"
        },
        {
          "name": "raccomandazioni",
          "type": "array",
          "format": "array di oggetti",
          "required": false,
          "description": "Elenco degli interventi raccomandati"
        },
        {
          "name": "raccomandazioni[].codice",
          "type": "string",
          "format": "REN1|REN2|REN3|REN4|REN5|REN6",
          "required": true,
          "description": "Codice dell'intervento raccomandato"
        },
        {
          "name": "raccomandazioni[].tipoIntervento",
          "type": "string",
          "required": true,
          "description": "Descrizione del tipo di intervento raccomandato"
        },
        {
          "name": "raccomandazioni[].comportaRistrutturazioneImportante",
          "type": "boolean",
          "required": false,
          "description": "Indica se l'intervento comporta una ristrutturazione importante"
        },
        {
          "name": "raccomandazioni[].tempoRitornoInvestimentoAnni",
          "type": "number",
          "required": false,
          "description": "Tempo di ritorno dell'investimento in anni"
        },
        {
          "name": "raccomandazioni[].classeEnergeticaRaggiungibile",
          "type": "string",
          "required": false,
          "description": "Classe energetica raggiungibile con il singolo intervento"
        },
        {
          "name": "raccomandazioni[].epGlNrenRaggiungibile",
          "type": "number",
          "required": false,
          "description": "Valore EPgl,nren raggiungibile con il singolo intervento"
        },
        {
          "name": "raccomandazioni.classeEnergeticaRaggiungibileConTuttiGliInterventi",
          "type": "string",
          "required": false,
          "description": "Classe energetica raggiungibile se si realizzano tutti gli interventi raccomandati"
        },
        {
          "name": "altriDatiEnergeticiGenerali",
          "type": "object",
          "format": "oggetto strutturato",
          "required": false,
          "description": "Ulteriori dati energetici generali"
        },
        {
          "name": "altriDatiEnergeticiGenerali.energiaEsportata",
          "type": "number",
          "required": false,
          "description": "Energia esportata annualmente in kWh/anno"
        },
        {
          "name": "altriDatiEnergeticiGenerali.vettoreEnergetico",
          "type": "string",
          "required": false,
          "description": "Vettore energetico associato all'energia esportata"
        },
        {
          "name": "altriDatiDettaglioFabbricato",
          "type": "object",
          "format": "oggetto strutturato",
          "required": false,
          "description": "Dati di dettaglio del fabbricato"
        },
        {
          "name": "altriDatiDettaglioFabbricato.volumeRiscaldato",
          "type": "number",
          "required": false,
          "description": "Volume riscaldato V in m3"
        },
        {
          "name": "altriDatiDettaglioFabbricato.superficieDisperdente",
          "type": "number",
          "required": false,
          "description": "Superficie disperdente S in m2"
        },
        {
          "name": "altriDatiDettaglioFabbricato.rapportoSV",
          "type": "number",
          "required": false,
          "description": "Rapporto S/V"
        },
        {
          "name": "altriDatiDettaglioFabbricato.ephNd",
          "type": "number",
          "required": false,
          "description": "EPH,nd in kWh/m2anno"
        },
        {
          "name": "altriDatiDettaglioFabbricato.asolAsupUtile",
          "type": "number",
          "required": false,
          "description": "Rapporto Asol/Asup,utile"
        },
        {
          "name": "altriDatiDettaglioFabbricato.yie",
          "type": "number",
          "required": false,
          "description": "YIE in W/m2K"
        },
        {
          "name": "datiImpianti",
          "type": "array",
          "format": "array di oggetti",
          "required": false,
          "description": "Dettaglio degli impianti per servizio energetico"
        },
        {
          "name": "datiImpianti[].servizioEnergetico",
          "type": "string",
          "required": true,
          "description": "Servizio energetico a cui si riferisce l'impianto"
        },
        {
          "name": "datiImpianti[].tipoImpianto",
          "type": "string",
          "required": false,
          "description": "Tipo di impianto"
        },
        {
          "name": "datiImpianti[].annoInstallazione",
          "type": "number",
          "format": "intero",
          "required": false,
          "description": "Anno di installazione dell'impianto"
        },
        {
          "name": "datiImpianti[].codiceCatastoRegionaleImpiantiTermici",
          "type": "string",
          "required": false,
          "description": "Codice del catasto regionale impianti termici"
        },
        {
          "name": "datiImpianti[].vettoreEnergeticoUtilizzato",
          "type": "string",
          "required": false,
          "description": "Vettore energetico utilizzato dall'impianto"
        },
        {
          "name": "datiImpianti[].potenzaNominaleKw",
          "type": "number",
          "required": false,
          "description": "Potenza nominale in kW"
        },
        {
          "name": "datiImpianti[].efficienzaMediaStagionale",
          "type": "string",
          "required": false,
          "description": "Efficienza media stagionale con eventuale sigla di riferimento"
        },
        {
          "name": "datiImpianti[].epRen",
          "type": "number",
          "required": false,
          "description": "EPren dell'impianto"
        },
        {
          "name": "datiImpianti[].epNren",
          "type": "number",
          "required": false,
          "description": "EPnren dell'impianto"
        },
        {
          "name": "soggettoCertificatore",
          "type": "object",
          "format": "oggetto strutturato",
          "required": true,
          "description": "Dati del soggetto certificatore"
        },
        {
          "name": "soggettoCertificatore.qualifica",
          "type": "string",
          "required": true,
          "description": "Tipologia del soggetto certificatore: ente/organismo pubblico, tecnico abilitato, organismo/società"
        },
        {
          "name": "soggettoCertificatore.nomeDenominazione",
          "type": "string",
          "required": true,
          "description": "Nome e cognome o denominazione del certificatore"
        },
        {
          "name": "soggettoCertificatore.indirizzo",
          "type": "string",
          "required": false,
          "description": "Indirizzo del certificatore"
        },
        {
          "name": "soggettoCertificatore.email",
          "type": "string",
          "required": false,
          "description": "Indirizzo e-mail del certificatore"
        },
        {
          "name": "soggettoCertificatore.telefono",
          "type": "string",
          "required": false,
          "description": "Numero di telefono del certificatore"
        },
        {
          "name": "soggettoCertificatore.titolo",
          "type": "string",
          "required": false,
          "description": "Titolo professionale del certificatore"
        },
        {
          "name": "soggettoCertificatore.ordineIscrizione",
          "type": "string",
          "required": false,
          "description": "Ordine o collegio di iscrizione"
        },
        {
          "name": "dichiarazioneIndipendenza",
          "type": "string",
          "required": false,
          "description": "Testo della dichiarazione di indipendenza del certificatore"
        },
        {
          "name": "informazioniAggiuntive",
          "type": "object",
          "format": "oggetto strutturato",
          "required": false,
          "description": "Informazioni aggiuntive e dichiarazioni operative"
        },
        {
          "name": "informazioniAggiuntive.sopralluogoEseguito",
          "type": "boolean",
          "required": true,
          "description": "Indica se è stato eseguito almeno un sopralluogo/rilievo"
        },
        {
          "name": "informazioniAggiuntive.softwareConforme",
          "type": "boolean",
          "required": true,
          "description": "Indica se il software utilizzato risponde ai requisiti di conformità"
        },
        {
          "name": "informazioniAggiuntive.softwareSemplificato",
          "type": "boolean",
          "required": true,
          "description": "Indica se è stato utilizzato un software con metodo di calcolo semplificato"
        },
        {
          "name": "informazioniAggiuntive.formaDichiarazione",
          "type": "string",
          "required": false,
          "description": "Riferimento alla forma di dichiarazione sostitutiva di atto notorio"
        },
        {
          "name": "noteLeggenda",
          "type": "string",
          "required": false,
          "description": "Testo della sezione legenda e note per la compilazione"
        },
        {
          "name": "riferimentiNormativi",
          "type": "array",
          "format": "array di stringhe",
          "required": false,
          "description": "Riferimenti normativi citati nel documento"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "codiceIdentificativo",
        "message": "Il codice identificativo dell'APE è obbligatorio",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "dataEmissione",
        "message": "La data di emissione è obbligatoria",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "dataScadenza",
        "message": "La data di scadenza è obbligatoria",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "dataScadenza",
        "message": "La data di scadenza deve essere successiva alla data di emissione",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "codiceIdentificativo",
        "message": "Il codice identificativo deve essere una stringa numerica o alfanumerica coerente con il codice APE",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "soggettoCertificatore.email",
        "message": "L'e-mail del certificatore deve avere un formato valido",
        "severity": "warning"
      },
      {
        "type": "range_check",
        "field": "prestazioneEnergeticaFabbricato.epGlNren",
        "message": "EPgl,nren deve essere un valore numerico non negativo",
        "severity": "error"
      },
      {
        "type": "range_check",
        "field": "identificazioneImmobile.superficieUtileRiscaldata",
        "message": "La superficie utile riscaldata deve essere maggiore di zero",
        "severity": "error"
      },
      {
        "type": "range_check",
        "field": "identificazioneImmobile.volumeLordoRiscaldato",
        "message": "Il volume lordo riscaldato deve essere maggiore di zero",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "prestazioneEnergeticaFabbricato.classeEnergetica",
        "message": "La classe energetica deve essere coerente con il valore EPgl,nren e la scala A4-G",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "prestazioniImpianti.indiceEpGlNren",
        "message": "L'indice EPgl,nren nella sezione impianti deve essere coerente con l'EPgl,nren del fabbricato",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "informazioniAggiuntive.sopralluogoEseguito",
        "message": "Per la redazione dell'APE deve risultare almeno un sopralluogo eseguito",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "serviziEnergeticiPresenti",
        "message": "I servizi energetici presenti devono essere coerenti con gli impianti dettagliati e con le sezioni prestazionali",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "raccomandazioni[].codice",
        "message": "I codici delle raccomandazioni devono appartenere al set REN1-REN6",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "identificazioneImmobile.coordinateGis.latitudine",
        "message": "La latitudine deve essere espressa in formato decimale valido",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "identificazioneImmobile.coordinateGis.longitudine",
        "message": "La longitudine deve essere espressa in formato decimale valido",
        "severity": "warning"
      },
      {
        "type": "range_check",
        "field": "altriDatiDettaglioFabbricato.rapportoSV",
        "message": "Il rapporto S/V deve essere un valore positivo e plausibile",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "raccomandazioni.classeEnergeticaRaggiungibileConTuttiGliInterventi",
        "message": "La classe raggiungibile con tutti gli interventi deve essere almeno pari o migliore della classe attuale",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "informazioniAggiuntive.softwareSemplificato",
        "message": "Se è indicato un software con metodo semplificato, verificare la coerenza con la dichiarazione di conformità del software",
        "severity": "warning"
      }
    ],
    "promptTemplate": "Estrai in modo completo e strutturato tutti i campi dell'Attestato di Prestazione Energetica (APE). Restituisci solo JSON conforme allo schema. Campi da estrarre: enteEmittente, titoloDocumento, codiceIdentificativo, dataScadenza, dataEmissione, paginaCorrente, datiGenerali.destinazioneUso, datiGenerali.classificazioneDpr41293, datiGenerali.oggettoAttestato, datiGenerali.numeroUnitaImmobiliari, datiGenerali.tipoInterventoMotivazione, identificazioneImmobile.comune, identificazioneImmobile.regione, identificazioneImmobile.indirizzo, identificazioneImmobile.piano, identificazioneImmobile.interno, identificazioneImmobile.coordinateGis.latitudine, identificazioneImmobile.coordinateGis.longitudine, identificazioneImmobile.zonaClimatica, identificazioneImmobile.annoCostruzione, identificazioneImmobile.superficieUtileRiscaldata, identificazioneImmobile.superficieUtileRaffrescata, identificazioneImmobile.volumeLordoRiscaldato, identificazioneImmobile.volumeLordoRaffrescato, identificazioneCatastale.comuneCatastale, identificazioneCatastale.sezione, identificazioneCatastale.foglio, identificazioneCatastale.particella, identificazioneCatastale.subalterni, serviziEnergeticiPresenti.climatizzazioneInvernale, serviziEnergeticiPresenti.ventilazioneMeccanica, serviziEnergeticiPresenti.produzioneAcquaCaldaSanitaria, serviziEnergeticiPresenti.illuminazione, serviziEnergeticiPresenti.climatizzazioneEstiva, serviziEnergeticiPresenti.trasportoPersoneOCose, prestazioneEnergeticaFabbricato.classeEnergetica, prestazioneEnergeticaFabbricato.epGlNren, prestazioneEnergeticaFabbricato.qualitaInverno, prestazioneEnergeticaFabbricato.qualitaEstate, prestazioneEnergeticaFabbricato.riferimentoNuovi, prestazioneEnergeticaFabbricato.riferimentoEsistenti, prestazioneEnergeticaFabbricato.edificioNZEB, prestazioniImpianti.fontiEnergeticheUtilizzate, prestazioniImpianti.indiceEpGlNren, prestazioniImpianti.indiceEpGlRen, prestazioniImpianti.emissioniCo2, prestazioniImpianti.consumiStimati.fonteEnergetica, prestazioniImpianti.consumiStimati.quantitaAnnua, prestazioniImpianti.consumiStimati.unitaMisura, raccomandazioni.codice, raccomandazioni.tipoIntervento, raccomandazioni.comportaRistrutturazioneImportante, raccomandazioni.tempoRitornoInvestimentoAnni, raccomandazioni.classeEnergeticaRaggiungibile, raccomandazioni.epGlNrenRaggiungibile, raccomandazioni.classeEnergeticaRaggiungibileConTuttiGliInterventi, altriDatiEnergeticiGenerali.energiaEsportata, altriDatiEnergeticiGenerali.vettoreEnergetico, altriDatiDettaglioFabbricato.volumeRiscaldato, altriDatiDettaglioFabbricato.superficieDisperdente, altriDatiDettaglioFabbricato.rapportoSV, altriDatiDettaglioFabbricato.ephNd, altriDatiDettaglioFabbricato.asolAsupUtile, altriDatiDettaglioFabbricato.yie, datiImpianti.servizioEnergetico, datiImpianti.tipoImpianto, datiImpianti.annoInstallazione, datiImpianti.codiceCatastoRegionaleImpiantiTermici, datiImpianti.vettoreEnergeticoUtilizzato, datiImpianti.potenzaNominaleKw, datiImpianti.efficienzaMediaStagionale, datiImpianti.epRen, datiImpianti.epNren, soggettoCertificatore.qualifica, soggettoCertificatore.nomeDenominazione, soggettoCertificatore.indirizzo, soggettoCertificatore.email, soggettoCertificatore.telefono, soggettoCertificatore.titolo, soggettoCertificatore.ordineIscrizione, dichiarazioneIndipendenza, informazioniAggiuntive.sopralluogoEseguito, informazioniAggiuntive.softwareConforme, informazioniAggiuntive.softwareSemplificato, informazioniAggiuntive.formaDichiarazione, noteLeggenda, riferimentiNormativi. Estrai anche eventuali tabelle di impianti e raccomandazioni come array di oggetti, mantenendo i valori numerici come number e le date nel formato YYYY-MM-DD. Se un campo non è presente, impostalo a null o omettilo solo se non strutturabile.",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Accordo di Concessione di Finanziamento PNRR",
    "category": "contratto",
    "description": "Template per accordi di concessione di finanziamento PNRR tra Ministero dell'Istruzione e soggetti attuatori (Comuni/Enti) per progetti di investimento pubblico nell'ambito del Piano Nazionale di Ripresa e Resilienza",
    "extractionSchema": {
      "fields": [
        {
          "name": "titoloAccordo",
          "type": "string",
          "required": true,
          "description": "Titolo completo dell'accordo di concessione di finanziamento"
        },
        {
          "name": "progetto.titolo",
          "type": "string",
          "required": true,
          "description": "Denominazione completa del progetto finanziato"
        },
        {
          "name": "progetto.cup",
          "type": "string",
          "format": "[A-Z][0-9]{2}[A-Z][0-9]{11}",
          "required": true,
          "description": "Codice Unico di Progetto (CUP) assegnato al progetto"
        },
        {
          "name": "progetto.avvisoPubblico",
          "type": "object",
          "required": true,
          "description": "Riferimento all'avviso pubblico di selezione del progetto"
        },
        {
          "name": "progetto.avvisoPubblico.protocollo",
          "type": "string",
          "required": true,
          "description": "Numero di protocollo dell'avviso pubblico"
        },
        {
          "name": "progetto.avvisoPubblico.data",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di pubblicazione dell'avviso pubblico"
        },
        {
          "name": "pnrr.missione",
          "type": "string",
          "required": true,
          "description": "Missione PNRR di riferimento (es. Missione 4 - Istruzione e Ricerca)"
        },
        {
          "name": "pnrr.componente",
          "type": "string",
          "required": true,
          "description": "Componente PNRR di riferimento"
        },
        {
          "name": "pnrr.investimento",
          "type": "string",
          "required": true,
          "description": "Investimento PNRR specifico (es. Investimento 1.2)"
        },
        {
          "name": "pnrr.fonteFinanziamento",
          "type": "string",
          "required": true,
          "description": "Fonte di finanziamento (es. Unione Europea - Next Generation EU)"
        },
        {
          "name": "concedente.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione del soggetto concedente (es. Ministero dell'Istruzione)"
        },
        {
          "name": "concedente.codiceFiscale",
          "type": "string",
          "format": "^[0-9]{11}$",
          "required": true,
          "description": "Codice fiscale del soggetto concedente"
        },
        {
          "name": "concedente.rappresentanteLegale.nominativo",
          "type": "string",
          "required": true,
          "description": "Nome e cognome del rappresentante legale del concedente"
        },
        {
          "name": "concedente.rappresentanteLegale.qualifica",
          "type": "string",
          "required": true,
          "description": "Qualifica/ruolo del rappresentante legale del concedente"
        },
        {
          "name": "soggettoAttuatore.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione del soggetto attuatore (es. Comune di Inverigo)"
        },
        {
          "name": "soggettoAttuatore.codiceFiscale",
          "type": "string",
          "format": "^[0-9]{11}$",
          "required": true,
          "description": "Codice fiscale del soggetto attuatore"
        },
        {
          "name": "soggettoAttuatore.rappresentanteLegale.nominativo",
          "type": "string",
          "required": true,
          "description": "Nome e cognome del rappresentante legale del soggetto attuatore"
        },
        {
          "name": "soggettoAttuatore.rappresentanteLegale.qualifica",
          "type": "string",
          "required": true,
          "description": "Qualifica/ruolo del rappresentante legale del soggetto attuatore"
        },
        {
          "name": "soggettoAttuatore.sedeLegale.indirizzo",
          "type": "string",
          "required": true,
          "description": "Via e numero civico della sede legale del soggetto attuatore"
        },
        {
          "name": "soggettoAttuatore.sedeLegale.comune",
          "type": "string",
          "required": true,
          "description": "Comune della sede legale del soggetto attuatore"
        },
        {
          "name": "soggettoAttuatore.sedeLegale.cap",
          "type": "string",
          "format": "^[0-9]{5}$",
          "required": true,
          "description": "CAP della sede legale del soggetto attuatore"
        },
        {
          "name": "importoFinanziamento",
          "type": "number",
          "required": true,
          "description": "Importo totale del finanziamento concesso in EUR"
        },
        {
          "name": "dataStipula",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di stipula/sottoscrizione dell'accordo"
        },
        {
          "name": "durataProgetto.dataInizio",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di inizio prevista per il progetto"
        },
        {
          "name": "durataProgetto.dataFine",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di fine prevista per il progetto"
        },
        {
          "name": "normativeRiferite",
          "type": "array",
          "required": false,
          "description": "Elenco delle normative citate nei 'Visti' dell'accordo"
        },
        {
          "name": "meccanismiSanzionatori",
          "type": "boolean",
          "required": true,
          "description": "Indica se l'accordo include meccanismi sanzionatori espliciti"
        },
        {
          "name": "obblighiRendicontazione",
          "type": "string",
          "required": false,
          "description": "Descrizione degli obblighi di rendicontazione e monitoraggio a carico del soggetto attuatore"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "progetto.cup",
        "message": "Il CUP è elemento essenziale dell'atto ai sensi dell'art. 11, comma 2-bis, L. 3/2003 e non può essere assente",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "progetto.cup",
        "message": "Il CUP deve rispettare il formato standard di 15 caratteri alfanumerici assegnato da CUPWeb",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "concedente.codiceFiscale",
        "message": "Il codice fiscale del concedente deve essere composto da 11 cifre numeriche",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "soggettoAttuatore.codiceFiscale",
        "message": "Il codice fiscale del soggetto attuatore deve essere composto da 11 cifre numeriche",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "pnrr.missione",
        "message": "La Missione PNRR di riferimento è obbligatoria per la tracciabilità dei fondi",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "pnrr.investimento",
        "message": "L'Investimento PNRR specifico è obbligatorio per la corretta imputazione del finanziamento",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "pnrr.componente",
        "message": "La Componente PNRR deve essere coerente con la Missione indicata (es. Missione 4 → Componente 1 o 2)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "durataProgetto.dataFine",
        "message": "La data di fine progetto deve essere successiva alla data di inizio progetto",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "soggettoAttuatore.denominazione",
        "message": "La denominazione del soggetto attuatore deve corrispondere a quella associata al codice fiscale nei registri anagrafici PA",
        "severity": "warning"
      },
      {
        "type": "range_check",
        "field": "importoFinanziamento",
        "message": "L'importo del finanziamento deve essere maggiore di zero e coerente con i massimali previsti dall'avviso pubblico di riferimento",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "progetto.avvisoPubblico.protocollo",
        "message": "Il numero di protocollo dell'avviso pubblico deve essere coerente con la data dell'avviso indicata nel documento",
        "severity": "warning"
      }
    ],
    "promptTemplate": "Sei un esperto di documenti della Pubblica Amministrazione italiana specializzato in accordi PNRR. Analizza il seguente testo di un Accordo di Concessione di Finanziamento PNRR ed estrai con precisione le seguenti informazioni strutturate:\n\n1. PROGETTO: titolo completo del progetto, CUP (Codice Unico di Progetto), protocollo e data dell'avviso pubblico di riferimento.\n2. PNRR: Missione, Componente, Investimento specifico e fonte di finanziamento (es. Next Generation EU).\n3. CONCEDENTE: denominazione dell'ente concedente, codice fiscale, nome e qualifica del rappresentante legale firmatario.\n4. SOGGETTO ATTUATORE: denominazione dell'ente attuatore, codice fiscale, nome e qualifica del rappresentante legale, indirizzo completo della sede legale (via, comune, CAP).\n5. FINANZIAMENTO: importo totale concesso in EUR, data di stipula dell'accordo.\n6. DURATA: data di inizio e data di fine previste per il progetto.\n7. MECCANISMI SANZIONATORI: indica true se l'accordo prevede esplicitamente meccanismi sanzionatori, false altrimenti.\n8. OBBLIGHI DI RENDICONTAZIONE: descrizione sintetica degli obblighi di monitoraggio e rendicontazione.\n\nRestituisci i dati estratti in formato JSON strutturato, rispettando i tipi di dato indicati. Per i campi non presenti nel testo, utilizza null.",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Polizza Fideiussoria PA - Garanzia Contributi",
    "category": "contratto",
    "description": "Template per polizze fideiussorie assicurative emesse a garanzia della restituzione di contributi, aiuti, premi e anticipi concessi a norma di direttive comunitarie, leggi e regolamenti, con beneficiario ente della Pubblica Amministrazione",
    "extractionSchema": {
      "fields": [
        {
          "name": "polizza.numero",
          "type": "string",
          "format": "Es. F37.071.0000000168",
          "required": true,
          "description": "Numero identificativo univoco della polizza fideiussoria"
        },
        {
          "name": "polizza.dataEmissione",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di emissione della polizza"
        },
        {
          "name": "polizza.luogoEmissione",
          "type": "string",
          "required": true,
          "description": "Città in cui è stata emessa la polizza"
        },
        {
          "name": "polizza.numeroCopie",
          "type": "number",
          "required": false,
          "description": "Numero di copie emesse ad un solo effetto"
        },
        {
          "name": "polizza.tipologia",
          "type": "string",
          "required": true,
          "description": "Tipologia della polizza (es. Polizza Fideiussoria a garanzia restituzione contributi PNRR)"
        },
        {
          "name": "polizza.codiceControllo",
          "type": "string",
          "format": "UUID o stringa esadecimale segmentata",
          "required": false,
          "description": "Codice di controllo per verifica validità digitale del documento"
        },
        {
          "name": "societa.ragioneSociale",
          "type": "string",
          "required": true,
          "description": "Denominazione della compagnia assicurativa emittente"
        },
        {
          "name": "societa.partitaIva",
          "type": "string",
          "format": "11 cifre numeriche",
          "required": true,
          "description": "Partita IVA della società assicurativa"
        },
        {
          "name": "societa.codiceFiscale",
          "type": "string",
          "format": "11 cifre numeriche",
          "required": true,
          "description": "Codice fiscale della società assicurativa"
        },
        {
          "name": "societa.registroImprese",
          "type": "string",
          "required": false,
          "description": "Numero iscrizione Registro Imprese della società"
        },
        {
          "name": "societa.sede.indirizzo",
          "type": "string",
          "required": true,
          "description": "Indirizzo della sede legale della società assicurativa"
        },
        {
          "name": "societa.sede.comune",
          "type": "string",
          "required": true,
          "description": "Comune della sede legale della società assicurativa"
        },
        {
          "name": "societa.sede.cap",
          "type": "string",
          "format": "5 cifre numeriche",
          "required": true,
          "description": "CAP della sede legale della società assicurativa"
        },
        {
          "name": "societa.pec",
          "type": "string",
          "format": "indirizzo email PEC valido",
          "required": false,
          "description": "Indirizzo PEC della società assicurativa"
        },
        {
          "name": "societa.alboImprese",
          "type": "string",
          "required": false,
          "description": "Numero iscrizione Albo Imprese di Assicurazione e Riassicurazione"
        },
        {
          "name": "societa.capitaleSociale",
          "type": "number",
          "required": false,
          "description": "Capitale sociale della società assicurativa in EUR"
        },
        {
          "name": "societa.gruppoAssicurativo",
          "type": "string",
          "required": false,
          "description": "Nome del gruppo assicurativo di appartenenza"
        },
        {
          "name": "societa.capogruppo",
          "type": "string",
          "required": false,
          "description": "Denominazione della capogruppo che esercita direzione e coordinamento"
        },
        {
          "name": "agenzia.denominazione",
          "type": "string",
          "format": "Es. AGENZIA DI MILANO SPECIALE CAUZIONI F37",
          "required": true,
          "description": "Denominazione dell'agenzia emittente la polizza"
        },
        {
          "name": "agenzia.codice",
          "type": "string",
          "required": false,
          "description": "Codice identificativo dell'agenzia"
        },
        {
          "name": "firmatario.cognome",
          "type": "string",
          "required": true,
          "description": "Cognome del funzionario procuratore firmatario della polizza"
        },
        {
          "name": "firmatario.nome",
          "type": "string",
          "required": true,
          "description": "Nome del funzionario procuratore firmatario della polizza"
        },
        {
          "name": "firmatario.qualifica",
          "type": "string",
          "required": true,
          "description": "Qualifica del firmatario (es. Funzionario Procuratore)"
        },
        {
          "name": "firmatario.luogoNascita",
          "type": "string",
          "required": false,
          "description": "Comune di nascita del firmatario"
        },
        {
          "name": "firmatario.dataNascita",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di nascita del firmatario"
        },
        {
          "name": "procura.notaio",
          "type": "string",
          "required": true,
          "description": "Nome e cognome del notaio che ha autenticato la procura speciale"
        },
        {
          "name": "procura.luogoNotaio",
          "type": "string",
          "required": false,
          "description": "Città in cui opera il notaio"
        },
        {
          "name": "procura.dataStipula",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di stipula della procura speciale"
        },
        {
          "name": "procura.numeroRepertorio",
          "type": "string",
          "format": "Es. 17188/9507",
          "required": true,
          "description": "Numero di repertorio della procura notarile"
        },
        {
          "name": "procura.dataRegistrazione",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di registrazione della procura all'Agenzia delle Entrate"
        },
        {
          "name": "procura.agenziaEntrate",
          "type": "string",
          "required": false,
          "description": "Ufficio dell'Agenzia delle Entrate presso cui è stata registrata la procura"
        },
        {
          "name": "contraente.ragioneSociale",
          "type": "string",
          "required": true,
          "description": "Denominazione del soggetto contraente la polizza"
        },
        {
          "name": "contraente.codiceFiscale",
          "type": "string",
          "format": "11 cifre numeriche (persona giuridica)",
          "required": true,
          "description": "Codice fiscale del contraente"
        },
        {
          "name": "contraente.partitaIva",
          "type": "string",
          "format": "11 cifre numeriche",
          "required": false,
          "description": "Partita IVA del contraente (se diversa dal CF)"
        },
        {
          "name": "contraente.sede.indirizzo",
          "type": "string",
          "required": true,
          "description": "Indirizzo della sede del contraente"
        },
        {
          "name": "contraente.sede.comune",
          "type": "string",
          "required": true,
          "description": "Comune della sede del contraente"
        },
        {
          "name": "contraente.sede.cap",
          "type": "string",
          "format": "5 cifre numeriche",
          "required": true,
          "description": "CAP della sede del contraente"
        },
        {
          "name": "contraente.sede.provincia",
          "type": "string",
          "format": "2 lettere maiuscole",
          "required": true,
          "description": "Sigla provincia della sede del contraente"
        },
        {
          "name": "beneficiario.ragioneSociale",
          "type": "string",
          "required": true,
          "description": "Denominazione dell'ente PA beneficiario della garanzia"
        },
        {
          "name": "beneficiario.codiceFiscale",
          "type": "string",
          "format": "11 cifre numeriche",
          "required": true,
          "description": "Codice fiscale del beneficiario PA"
        },
        {
          "name": "beneficiario.partitaIva",
          "type": "string",
          "format": "11 cifre numeriche",
          "required": false,
          "description": "Partita IVA del beneficiario PA"
        },
        {
          "name": "beneficiario.sede.indirizzo",
          "type": "string",
          "required": true,
          "description": "Indirizzo della sede del beneficiario"
        },
        {
          "name": "beneficiario.sede.comune",
          "type": "string",
          "required": true,
          "description": "Comune della sede del beneficiario"
        },
        {
          "name": "beneficiario.sede.cap",
          "type": "string",
          "format": "5 cifre numeriche",
          "required": true,
          "description": "CAP della sede del beneficiario"
        },
        {
          "name": "beneficiario.sede.provincia",
          "type": "string",
          "format": "2 lettere maiuscole",
          "required": true,
          "description": "Sigla provincia della sede del beneficiario"
        },
        {
          "name": "garanzia.oggetto",
          "type": "string",
          "required": true,
          "description": "Descrizione dell'oggetto della garanzia fideiussoria"
        },
        {
          "name": "garanzia.sommaMassimaGarantita",
          "type": "number",
          "required": true,
          "description": "Importo massimo garantito dalla polizza in EUR"
        },
        {
          "name": "garanzia.sommaMassimaGarantitaLettere",
          "type": "string",
          "required": false,
          "description": "Importo massimo garantito espresso in lettere"
        },
        {
          "name": "garanzia.riferimentoNormativo",
          "type": "string",
          "required": false,
          "description": "Riferimento normativo o avviso pubblico a cui si riferisce la garanzia"
        },
        {
          "name": "garanzia.cup",
          "type": "string",
          "format": "Es. G74D21000220006",
          "required": false,
          "description": "Codice Unico di Progetto (CUP) associato alla garanzia"
        },
        {
          "name": "garanzia.nomeProgetto",
          "type": "string",
          "required": false,
          "description": "Denominazione del progetto oggetto della garanzia"
        },
        {
          "name": "garanzia.avvisoPubblico.numero",
          "type": "string",
          "required": false,
          "description": "Numero dell'avviso pubblico di riferimento"
        },
        {
          "name": "garanzia.avvisoPubblico.data",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data dell'avviso pubblico di riferimento"
        },
        {
          "name": "garanzia.programmaFinanziamento",
          "type": "string",
          "required": false,
          "description": "Programma di finanziamento di riferimento (es. PNRR, fondi comunitari)"
        },
        {
          "name": "garanzia.missionePNRR",
          "type": "string",
          "required": false,
          "description": "Missione PNRR di riferimento (es. Missione 4 - Istruzione e ricerca)"
        },
        {
          "name": "garanzia.componentePNRR",
          "type": "string",
          "required": false,
          "description": "Componente PNRR di riferimento"
        },
        {
          "name": "garanzia.investimentoPNRR",
          "type": "string",
          "required": false,
          "description": "Investimento PNRR specifico di riferimento"
        },
        {
          "name": "copertura.dataInizio",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di inizio della copertura assicurativa"
        },
        {
          "name": "copertura.dataFine",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di fine del periodo iniziale di copertura"
        },
        {
          "name": "copertura.tipoProroga",
          "type": "string",
          "required": false,
          "description": "Tipologia di proroga prevista (es. SEMESTRALE, ANNUALE)"
        },
        {
          "name": "copertura.dataInizioProroga",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data a partire dalla quale scatta la proroga automatica"
        },
        {
          "name": "premio.rataInizialeImponibile",
          "type": "number",
          "required": true,
          "description": "Importo imponibile della rata iniziale di premio in EUR"
        },
        {
          "name": "premio.rataInizialeImposte",
          "type": "number",
          "required": true,
          "description": "Importo delle imposte sulla rata iniziale di premio in EUR"
        },
        {
          "name": "premio.rataInizialeLordo",
          "type": "number",
          "required": true,
          "description": "Importo lordo totale della rata iniziale di premio in EUR"
        },
        {
          "name": "premio.prorogaImponibile",
          "type": "number",
          "required": false,
          "description": "Importo imponibile del premio di proroga in EUR"
        },
        {
          "name": "premio.prorogaImposte",
          "type": "number",
          "required": false,
          "description": "Importo delle imposte sul premio di proroga in EUR"
        },
        {
          "name": "premio.prorogaLordo",
          "type": "number",
          "required": false,
          "description": "Importo lordo totale del premio di proroga in EUR"
        },
        {
          "name": "dichiarazioneSostitutiva.presente",
          "type": "boolean",
          "required": false,
          "description": "Indica se è allegata dichiarazione sostitutiva di atto di notorietà ex DPR 445/2000"
        },
        {
          "name": "dichiarazioneSostitutiva.riferimentoNormativo",
          "type": "string",
          "required": false,
          "description": "Riferimento normativo della dichiarazione sostitutiva (es. artt. 47, 75 e 76 DPR 445/2000)"
        },
        {
          "name": "firmaDigitale.presente",
          "type": "boolean",
          "required": false,
          "description": "Indica se la polizza è sottoscritta con firma digitale"
        },
        {
          "name": "firmaDigitale.riferimentoDPCM",
          "type": "string",
          "required": false,
          "description": "Riferimento al DPCM che disciplina la firma digitale applicata"
        },
        {
          "name": "documentoIdentita.tipo",
          "type": "string",
          "required": false,
          "description": "Tipo di documento di identità allegato (es. Carta di Identità)"
        },
        {
          "name": "documentoIdentita.comune",
          "type": "string",
          "required": false,
          "description": "Comune di rilascio del documento di identità"
        },
        {
          "name": "documentoIdentita.codiceFiscaleTitolare",
          "type": "string",
          "format": "16 caratteri alfanumerici",
          "required": false,
          "description": "Codice fiscale del titolare del documento di identità"
        },
        {
          "name": "identificativiInterni",
          "type": "array",
          "required": false,
          "description": "Lista di codici identificativi interni o di protocollo presenti nel documento"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "polizza.numero",
        "message": "Il numero di polizza è obbligatorio e deve essere presente nel documento",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "garanzia.sommaMassimaGarantita",
        "message": "La somma massima garantita è obbligatoria per la validità della polizza fideiussoria",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "contraente.codiceFiscale",
        "message": "Il codice fiscale del contraente è obbligatorio",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "beneficiario.ragioneSociale",
        "message": "Il beneficiario della garanzia è obbligatorio",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "contraente.codiceFiscale",
        "message": "Il codice fiscale del contraente deve essere composto da 11 cifre numeriche (persona giuridica)",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "societa.partitaIva",
        "message": "La partita IVA della società assicurativa deve essere composta da 11 cifre numeriche",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "garanzia.cup",
        "message": "Il CUP deve rispettare il formato standard (es. G74D21000220006) se presente",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "premio.rataInizialeLordo",
        "message": "Il premio lordo della rata iniziale deve essere uguale alla somma di imponibile e imposte (rataInizialeImponibile + rataInizialeImposte)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "premio.prorogaLordo",
        "message": "Il premio lordo di proroga deve essere uguale alla somma di imponibile e imposte di proroga (prorogaImponibile + prorogaImposte)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "copertura.dataFine",
        "message": "La data di fine copertura deve essere successiva alla data di inizio copertura",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "copertura.dataInizioProroga",
        "message": "La data di inizio proroga deve coincidere con la data di fine del periodo iniziale di copertura",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "polizza.dataEmissione",
        "message": "La data di emissione della polizza deve essere uguale o precedente alla data di inizio copertura",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "firmatario.qualifica",
        "message": "Il firmatario deve risultare munito di procura speciale valida e non revocata, coerentemente con i dati della procura indicati nel documento",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "garanzia.oggetto",
        "message": "L'oggetto della garanzia deve contenere riferimento all'avviso pubblico o al programma di finanziamento indicato nel documento",
        "severity": "warning"
      },
      {
        "type": "range_check",
        "field": "garanzia.sommaMassimaGarantita",
        "message": "La somma massima garantita deve essere un valore positivo maggiore di zero",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "contraente.sede.provincia",
        "message": "La provincia del contraente deve essere una sigla di 2 lettere maiuscole",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "beneficiario.sede.provincia",
        "message": "La provincia del beneficiario deve essere una sigla di 2 lettere maiuscole",
        "severity": "warning"
      }
    ],
    "promptTemplate": "Sei un esperto di analisi documentale per la Pubblica Amministrazione italiana. Analizza il seguente documento di polizza fideiussoria e estrai in modo preciso e strutturato tutti i campi indicati.\n\nCAMPI DA ESTRARRE:\n1. polizza.numero: numero identificativo della polizza\n2. polizza.dataEmissione: data di emissione (formato YYYY-MM-DD)\n3. polizza.luogoEmissione: città di emissione\n4. polizza.tipologia: tipologia della polizza\n5. polizza.codiceControllo: codice di controllo per verifica digitale\n6. societa.ragioneSociale: denominazione della compagnia assicurativa\n7. societa.partitaIva: partita IVA della compagnia (11 cifre)\n8. societa.codiceFiscale: codice fiscale della compagnia\n9. societa.sede.indirizzo, societa.sede.comune, societa.sede.cap: sede legale compagnia\n10. societa.pec: indirizzo PEC della compagnia\n11. societa.alboImprese: numero iscrizione Albo Imprese Assicurazione\n12. societa.capitaleSociale: capitale sociale in EUR\n13. agenzia.denominazione: denominazione agenzia emittente\n14. firmatario.cognome, firmatario.nome, firmatario.qualifica: dati del firmatario\n15. firmatario.luogoNascita, firmatario.dataNascita: dati anagrafici firmatario\n16. procura.notaio: nome notaio autenticante\n17. procura.dataStipula: data stipula procura (YYYY-MM-DD)\n18. procura.numeroRepertorio: numero di repertorio notarile\n19. procura.dataRegistrazione: data registrazione Agenzia Entrate (YYYY-MM-DD)\n20. contraente.ragioneSociale: denominazione del contraente\n21. contraente.codiceFiscale: codice fiscale contraente\n22. contraente.sede.indirizzo, contraente.sede.comune, contraente.sede.cap, contraente.sede.provincia\n23. beneficiario.ragioneSociale: denominazione ente PA beneficiario\n24. beneficiario.codiceFiscale: codice fiscale beneficiario\n25. beneficiario.sede.indirizzo, beneficiario.sede.comune, beneficiario.sede.cap, beneficiario.sede.provincia\n26. garanzia.oggetto: descrizione oggetto della garanzia\n27. garanzia.sommaMassimaGarantita: importo massimo garantito in EUR (numero)\n28. garanzia.sommaMassimaGarantitaLettere: importo in lettere\n29. garanzia.cup: Codice Unico di Progetto\n30. garanzia.nomeProgetto: nome del progetto\n31. garanzia.avvisoPubblico.numero e garanzia.avvisoPubblico.data\n32. garanzia.programmaFinanziamento: es. PNRR\n33. garanzia.missionePNRR, garanzia.componentePNRR, garanzia.investimentoPNRR\n34. copertura.dataInizio, copertura.dataFine: periodo di copertura iniziale\n35. copertura.tipoProroga, copertura.dataInizioProroga: modalità di proroga\n36. premio.rataInizialeImponibile, premio.rataInizialeImposte, premio.rataInizialeLordo\n37. premio.prorogaImponibile, premio.prorogaImposte, premio.prorogaLordo\n38. firmaDigitale.presente: true/false\n39. dichiarazioneSostitutiva.presente: true/false\n\nREGOLE DI ESTRAZIONE:\n- Converti tutte le date nel formato YYYY-MM-DD\n- Gli importi devono essere numeri decimali (es. 8890.79, non '€ 8.890,79')\n- Se un campo non è presente nel documento, restituisci null\n- Per i codici fiscali e le partite IVA, rimuovi spazi e caratteri non numerici\n- Distingui sempre il contraente (chi stipula la polizza) dal beneficiario (ente PA che riceve la garanzia)\n- Verifica che il totale lordo del premio corrisponda alla somma di imponibile e imposte\n\nDocumento da analizzare:\n{{document_text}}",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Template Corrispondenza",
    "category": "corrispondenza",
    "description": "Template auto-generato per Corrispondenza",
    "extractionSchema": {
      "fields": []
    },
    "validationRules": [],
    "promptTemplate": "",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "decreto-avviso",
    "category": "decreto_liquidazione",
    "description": "",
    "extractionSchema": {
      "fields": []
    },
    "validationRules": [],
    "promptTemplate": "estrai le informazioni piùimportanti dal documento",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Determina Dirigenziale PA - PNRR",
    "category": "determina",
    "description": "Template per determine dirigenziali della Pubblica Amministrazione italiana, con particolare riferimento a provvedimenti di liquidazione e pagamento nell'ambito di contratti esecutivi PNRR",
    "extractionSchema": {
      "fields": [
        {
          "name": "intestazione.amministrazione",
          "type": "string",
          "required": true,
          "description": "Denominazione dell'amministrazione emittente (es. Ministero della Salute)"
        },
        {
          "name": "intestazione.dipartimento",
          "type": "string",
          "required": true,
          "description": "Dipartimento o struttura organizzativa di primo livello emittente"
        },
        {
          "name": "intestazione.ufficio",
          "type": "string",
          "required": true,
          "description": "Ufficio o unità organizzativa di secondo livello emittente"
        },
        {
          "name": "intestazione.programma",
          "type": "string",
          "required": false,
          "description": "Programma o piano di riferimento (es. PNRR, Missione 6 - Salute)"
        },
        {
          "name": "dirigente.nome",
          "type": "string",
          "required": true,
          "description": "Nome e cognome del dirigente firmatario della determina"
        },
        {
          "name": "dirigente.qualifica",
          "type": "string",
          "required": false,
          "description": "Qualifica o titolo del dirigente (es. Ing., Dott.)"
        },
        {
          "name": "dirigente.incarico",
          "type": "string",
          "required": false,
          "description": "Incarico formale del dirigente firmatario"
        },
        {
          "name": "determina.numero",
          "type": "string",
          "required": false,
          "description": "Numero identificativo della determina"
        },
        {
          "name": "determina.data",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di adozione della determina"
        },
        {
          "name": "determina.oggetto",
          "type": "string",
          "required": true,
          "description": "Oggetto sintetico della determina dirigenziale"
        },
        {
          "name": "determina.tipologia",
          "type": "string",
          "required": true,
          "description": "Tipologia del provvedimento (es. liquidazione, affidamento, approvazione, proroga)"
        },
        {
          "name": "riferimentiNormativi",
          "type": "array",
          "required": true,
          "description": "Lista dei riferimenti normativi citati nella determina (VISTA/VISTO)"
        },
        {
          "name": "riferimentiNormativi[].tipo",
          "type": "string",
          "required": true,
          "description": "Tipo di atto normativo (es. legge, decreto-legge, DPCM, regolamento UE, decreto ministeriale)"
        },
        {
          "name": "riferimentiNormativi[].estremi",
          "type": "string",
          "required": true,
          "description": "Estremi dell'atto normativo (numero, data, anno)"
        },
        {
          "name": "riferimentiNormativi[].descrizione",
          "type": "string",
          "required": false,
          "description": "Titolo o oggetto sintetico dell'atto normativo citato"
        },
        {
          "name": "contratto.cigCup",
          "type": "object",
          "required": false,
          "description": "Codici identificativi del contratto"
        },
        {
          "name": "contratto.cigCup.cig",
          "type": "string",
          "format": "10 caratteri alfanumerici",
          "required": false,
          "description": "Codice Identificativo Gara (CIG)"
        },
        {
          "name": "contratto.cigCup.cup",
          "type": "string",
          "format": "15 caratteri alfanumerici",
          "required": false,
          "description": "Codice Unico di Progetto (CUP)"
        },
        {
          "name": "contratto.dataStipula",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di stipula del contratto esecutivo"
        },
        {
          "name": "contratto.oggetto",
          "type": "string",
          "required": false,
          "description": "Oggetto del contratto esecutivo"
        },
        {
          "name": "contratto.importoNettoOriginario",
          "type": "number",
          "required": false,
          "description": "Importo netto complessivo del contratto originario in EUR"
        },
        {
          "name": "contratto.accordoQuadro",
          "type": "string",
          "required": false,
          "description": "Riferimento all'accordo quadro o convenzione Consip di riferimento"
        },
        {
          "name": "fornitore.ragioneSociale",
          "type": "string",
          "required": true,
          "description": "Denominazione del fornitore o mandataria del RTI"
        },
        {
          "name": "fornitore.tipoSoggetto",
          "type": "string",
          "required": false,
          "description": "Tipo di soggetto giuridico (es. S.p.A., S.r.l., RTI)"
        },
        {
          "name": "fornitore.componentiRTI",
          "type": "array",
          "required": false,
          "description": "Lista delle imprese componenti il Raggruppamento Temporaneo di Imprese (RTI)"
        },
        {
          "name": "fornitore.componentiRTI[].ragioneSociale",
          "type": "string",
          "required": false,
          "description": "Denominazione della singola impresa componente il RTI"
        },
        {
          "name": "fornitore.componentiRTI[].ruolo",
          "type": "string",
          "required": false,
          "description": "Ruolo nel RTI (mandataria o mandante)"
        },
        {
          "name": "addendum.presente",
          "type": "boolean",
          "required": false,
          "description": "Indica se è presente un atto di addendum al contratto originario"
        },
        {
          "name": "addendum.data",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data dell'atto di addendum"
        },
        {
          "name": "addendum.importoNetto",
          "type": "number",
          "required": false,
          "description": "Importo netto dell'addendum in EUR"
        },
        {
          "name": "addendum.percentualeQuinto",
          "type": "number",
          "required": false,
          "description": "Percentuale di aumento rispetto al contratto originario (max 20% - quinto d'obbligo)"
        },
        {
          "name": "addendum.riferimentoNormativo",
          "type": "string",
          "required": false,
          "description": "Norma di riferimento per l'addendum (es. art. 106 comma 12 D.lgs. 50/2016)"
        },
        {
          "name": "errataCorrrige.presente",
          "type": "boolean",
          "required": false,
          "description": "Indica se è presente un'errata corrige all'addendum"
        },
        {
          "name": "errataCorrige.data",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data dell'errata corrige"
        },
        {
          "name": "errataCorrige.oggetto",
          "type": "string",
          "required": false,
          "description": "Oggetto della correzione apportata dall'errata corrige"
        },
        {
          "name": "sal.periodoRiferimento",
          "type": "string",
          "required": false,
          "description": "Periodo di riferimento dello Stato Avanzamento Lavori (SAL)"
        },
        {
          "name": "sal.dataTrasmissione",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di trasmissione della documentazione SAL da parte del fornitore"
        },
        {
          "name": "sal.protocolloRicezione",
          "type": "string",
          "required": false,
          "description": "Numero di protocollo con cui è stata acquisita la documentazione SAL"
        },
        {
          "name": "sal.protocolloApprovazioneDEC",
          "type": "string",
          "required": false,
          "description": "Numero di protocollo della nota con cui il DEC approva il SAL"
        },
        {
          "name": "sal.dataApprovazioneDEC",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data della nota di approvazione del SAL da parte del DEC"
        },
        {
          "name": "sal.importoNettoAutorizzato",
          "type": "number",
          "required": false,
          "description": "Importo netto complessivo autorizzato alla fatturazione per il periodo SAL in EUR"
        },
        {
          "name": "fattura.numero",
          "type": "string",
          "required": true,
          "description": "Numero della fattura elettronica emessa dal fornitore"
        },
        {
          "name": "fattura.data",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di emissione della fattura"
        },
        {
          "name": "fattura.imponibile",
          "type": "number",
          "required": true,
          "description": "Importo imponibile della fattura in EUR"
        },
        {
          "name": "fattura.aliquotaIva",
          "type": "number",
          "required": true,
          "description": "Aliquota IVA applicata in percentuale"
        },
        {
          "name": "fattura.importoIva",
          "type": "number",
          "required": true,
          "description": "Importo IVA della fattura in EUR"
        },
        {
          "name": "fattura.totaleDocumento",
          "type": "number",
          "required": true,
          "description": "Importo totale della fattura (imponibile + IVA) in EUR"
        },
        {
          "name": "fattura.emittente",
          "type": "string",
          "required": true,
          "description": "Denominazione della società emittente la fattura"
        },
        {
          "name": "liquidazione.importoNetto",
          "type": "number",
          "required": false,
          "description": "Importo netto liquidato con la determina in EUR"
        },
        {
          "name": "liquidazione.importoIva",
          "type": "number",
          "required": false,
          "description": "Importo IVA liquidato in EUR"
        },
        {
          "name": "liquidazione.importoTotale",
          "type": "number",
          "required": false,
          "description": "Importo totale liquidato (netto + IVA) in EUR"
        },
        {
          "name": "liquidazione.capitoloBilancio",
          "type": "string",
          "required": false,
          "description": "Capitolo di bilancio su cui grava la spesa"
        },
        {
          "name": "liquidazione.missioneProgramma",
          "type": "string",
          "required": false,
          "description": "Missione e programma di bilancio di riferimento"
        },
        {
          "name": "liquidazione.annoEsercizio",
          "type": "number",
          "required": false,
          "description": "Anno di esercizio finanziario di riferimento"
        },
        {
          "name": "pnrr.missione",
          "type": "string",
          "required": false,
          "description": "Missione PNRR di riferimento (es. Missione 6 - Salute)"
        },
        {
          "name": "pnrr.componente",
          "type": "string",
          "required": false,
          "description": "Componente PNRR di riferimento"
        },
        {
          "name": "pnrr.subInvestimento",
          "type": "string",
          "required": false,
          "description": "Codice e denominazione del sub-investimento PNRR"
        },
        {
          "name": "pnrr.subLinee",
          "type": "array",
          "required": false,
          "description": "Lista delle sub-linee di intervento PNRR coinvolte"
        },
        {
          "name": "pnrr.subLinee[].codice",
          "type": "string",
          "required": false,
          "description": "Codice della sub-linea di intervento (es. 1.3.2.1)"
        },
        {
          "name": "pnrr.subLinee[].descrizione",
          "type": "string",
          "required": false,
          "description": "Descrizione della sub-linea di intervento"
        },
        {
          "name": "pnrr.importoComplessivo",
          "type": "number",
          "required": false,
          "description": "Importo complessivo assegnato al sub-investimento PNRR in EUR"
        },
        {
          "name": "responsabileProcedimento.nome",
          "type": "string",
          "required": false,
          "description": "Nome e cognome del Responsabile del Procedimento (RUP)"
        },
        {
          "name": "responsabileProcedimento.qualifica",
          "type": "string",
          "required": false,
          "description": "Qualifica del Responsabile del Procedimento"
        },
        {
          "name": "dec.nome",
          "type": "string",
          "required": false,
          "description": "Nome e cognome del Direttore dell'Esecuzione del Contratto (DEC)"
        },
        {
          "name": "serviziOggetto",
          "type": "array",
          "required": false,
          "description": "Lista delle tipologie di servizi oggetto del contratto/liquidazione"
        },
        {
          "name": "serviziOggetto[].codice",
          "type": "string",
          "required": false,
          "description": "Codice del tipo di servizio (es. EV, MD, SS, QA, GA)"
        },
        {
          "name": "serviziOggetto[].descrizione",
          "type": "string",
          "required": false,
          "description": "Descrizione del tipo di servizio (es. Evoluzione Applicazioni Software)"
        },
        {
          "name": "dispositivoProvvedimento",
          "type": "string",
          "required": true,
          "description": "Testo del dispositivo della determina (parte DETERMINA/DISPONE)"
        },
        {
          "name": "visti.capodipartimento",
          "type": "string",
          "required": false,
          "description": "Nome del Capo Dipartimento che ha conferito l'incarico al dirigente firmatario"
        },
        {
          "name": "delegaFirma.protocollo",
          "type": "string",
          "required": false,
          "description": "Protocollo della delega di firma assegnata al dirigente"
        },
        {
          "name": "delegaFirma.data",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di trasmissione della delega di firma"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "determina.data",
        "message": "La data di adozione della determina è obbligatoria",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "fattura.numero",
        "message": "Il numero della fattura elettronica è obbligatorio per le determine di liquidazione",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "fornitore.ragioneSociale",
        "message": "La ragione sociale del fornitore è obbligatoria",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "fattura.totaleDocumento",
        "message": "Il totale fattura deve essere uguale alla somma di imponibile e importoIva (fattura.imponibile + fattura.importoIva)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "liquidazione.importoTotale",
        "message": "L'importo totale liquidato deve corrispondere al totale della fattura (liquidazione.importoTotale ≈ fattura.totaleDocumento)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "addendum.importoNetto",
        "message": "Se addendum.presente è true, l'importo dell'addendum non deve superare il 20% del contratto originario (quinto d'obbligo): addendum.importoNetto ≤ contratto.importoNettoOriginario * 0.20",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "contratto.cigCup.cig",
        "message": "Il CIG deve essere composto da 10 caratteri alfanumerici",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "contratto.cigCup.cup",
        "message": "Il CUP deve essere composto da 15 caratteri alfanumerici",
        "severity": "error"
      },
      {
        "type": "range_check",
        "field": "fattura.aliquotaIva",
        "message": "L'aliquota IVA deve essere un valore ammesso dalla normativa italiana (0, 4, 5, 10, 22)",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "sal.importoNettoAutorizzato",
        "message": "L'importo netto autorizzato dal DEC nel SAL deve essere coerente con l'imponibile della fattura (sal.importoNettoAutorizzato ≥ fattura.imponibile)",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "fornitore.ragioneSociale",
        "message": "La ragione sociale del fornitore nella fattura deve corrispondere alla mandataria del RTI indicata nel contratto (fattura.emittente = fornitore.ragioneSociale)",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "sal.dataApprovazioneDEC",
        "message": "La data di approvazione SAL da parte del DEC deve essere antecedente alla data di emissione della fattura (sal.dataApprovazioneDEC ≤ fattura.data)",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "pnrr.subInvestimento",
        "message": "Se il documento fa riferimento al PNRR, devono essere presenti missione, componente e sub-investimento",
        "severity": "warning"
      },
      {
        "type": "required_field",
        "field": "riferimentiNormativi",
        "message": "La sezione dei riferimenti normativi (VISTO/VISTA) è obbligatoria in una determina dirigenziale",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "dispositivoProvvedimento",
        "message": "Il dispositivo del provvedimento (parte DETERMINA/DISPONE) è obbligatorio",
        "severity": "error"
      }
    ],
    "promptTemplate": "Sei un esperto di documenti della Pubblica Amministrazione italiana. Analizza la seguente Determina Dirigenziale ed estrai in formato JSON strutturato tutti i campi indicati.\n\nCAMPI DA ESTRARRE:\n\n1. INTESTAZIONE E FIRMATARIO:\n   - intestazione.amministrazione: nome dell'amministrazione emittente\n   - intestazione.dipartimento: dipartimento emittente\n   - intestazione.ufficio: ufficio emittente\n   - intestazione.programma: programma di riferimento (es. PNRR)\n   - dirigente.nome: nome e cognome del dirigente firmatario\n   - dirigente.qualifica: titolo del dirigente\n   - dirigente.incarico: incarico formale\n\n2. DATI DELLA DETERMINA:\n   - determina.numero: numero identificativo\n   - determina.data: data di adozione (formato YYYY-MM-DD)\n   - determina.oggetto: oggetto sintetico\n   - determina.tipologia: tipo di provvedimento (liquidazione/affidamento/approvazione/proroga)\n   - dispositivoProvvedimento: testo del dispositivo (parte DETERMINA/DISPONE)\n\n3. RIFERIMENTI NORMATIVI (array):\n   Per ogni VISTA/VISTO estrai: tipo, estremi, descrizione\n\n4. CONTRATTO:\n   - contratto.cigCup.cig: codice CIG (10 caratteri)\n   - contratto.cigCup.cup: codice CUP (15 caratteri)\n   - contratto.dataStipula: data stipula (YYYY-MM-DD)\n   - contratto.oggetto: oggetto del contratto\n   - contratto.importoNettoOriginario: importo netto originario in EUR\n   - contratto.accordoQuadro: riferimento accordo quadro/Consip\n\n5. FORNITORE:\n   - fornitore.ragioneSociale: denominazione mandataria\n   - fornitore.tipoSoggetto: tipo soggetto giuridico\n   - fornitore.componentiRTI: array con ragioneSociale e ruolo di ogni componente RTI\n\n6. ADDENDUM (se presente):\n   - addendum.presente: true/false\n   - addendum.data: data addendum (YYYY-MM-DD)\n   - addendum.importoNetto: importo netto addendum in EUR\n   - addendum.percentualeQuinto: percentuale di aumento\n   - addendum.riferimentoNormativo: norma di riferimento\n   - errataCorrige.presente: true/false\n   - errataCorrige.data: data errata corrige\n   - errataCorrige.oggetto: oggetto della correzione\n\n7. STATO AVANZAMENTO LAVORI (SAL):\n   - sal.periodoRiferimento: periodo di riferimento\n   - sal.dataTrasmissione: data trasmissione SAL (YYYY-MM-DD)\n   - sal.protocolloRicezione: protocollo di ricezione\n   - sal.protocolloApprovazioneDEC: protocollo approvazione DEC\n   - sal.dataApprovazioneDEC: data approvazione DEC (YYYY-MM-DD)\n   - sal.importoNettoAutorizzato: importo netto autorizzato in EUR\n\n8. FATTURA:\n   - fattura.numero: numero fattura elettronica\n   - fattura.data: data emissione (YYYY-MM-DD)\n   - fattura.imponibile: importo imponibile in EUR\n   - fattura.aliquotaIva: aliquota IVA (%)\n   - fattura.importoIva: importo IVA in EUR\n   - fattura.totaleDocumento: totale fattura in EUR\n   - fattura.emittente: denominazione emittente\n\n9. LIQUIDAZIONE:\n   - liquidazione.importoNetto: importo netto liquidato in EUR\n   - liquidazione.importoIva: importo IVA liquidato in EUR\n   - liquidazione.importoTotale: importo totale liquidato in EUR\n   - liquidazione.capitoloBilancio: capitolo di bilancio\n   - liquidazione.missioneProgramma: missione e programma di bilancio\n   - liquidazione.annoEsercizio: anno di esercizio finanziario\n\n10. PNRR (se applicabile):\n    - pnrr.missione: missione PNRR\n    - pnrr.componente: componente PNRR\n    - pnrr.subInvestimento: codice e denominazione sub-investimento\n    - pnrr.subLinee: array con codice e descrizione di ogni sub-linea\n    - pnrr.importoComplessivo: importo complessivo assegnato in EUR\n\n11. RESPONSABILI:\n    - responsabileProcedimento.nome: nome RUP\n    - responsabileProcedimento.qualifica: qualifica RUP\n    - dec.nome: nome DEC\n    - visti.capodipartimento: nome Capo Dipartimento\n    - delegaFirma.protocollo: protocollo delega firma\n    - delegaFirma.data: data delega firma\n\n12. SERVIZI OGGETTO (array):\n    Per ogni tipologia di servizio: codice (es. EV, MD, SS, QA, GA) e descrizione\n\nREGOLE DI ESTRAZIONE:\n- Usa null per i campi non presenti nel documento\n- Le date devono essere nel formato YYYY-MM-DD\n- Gli importi devono essere numeri decimali senza simbolo di valuta\n- Estrai tutti i componenti del RTI con il loro ruolo (mandataria/mandante)\n- Per i riferimenti normativi, crea una voce per ogni VISTA/VISTO distinto\n- Il dispositivo del provvedimento è la parte che inizia con DETERMINA o DISPONE\n\nDOCUMENTO DA ANALIZZARE:\n{{documentText}}",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "DURC - Documento Unico di Regolarità Contributiva",
    "category": "durc",
    "description": "Template per l'estrazione dei dati dal DURC On Line emesso da INPS/INAIL, attestante la regolarità contributiva di un'impresa",
    "extractionSchema": {
      "fields": [
        {
          "name": "numeroProtocollo",
          "type": "string",
          "format": "INPS_[0-9]+",
          "required": true,
          "description": "Numero di protocollo univoco del documento DURC"
        },
        {
          "name": "dataRichiesta",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data in cui è stata effettuata la richiesta del DURC"
        },
        {
          "name": "scadenzaValidita",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di scadenza della validità del documento (120 giorni dalla data di richiesta)"
        },
        {
          "name": "durataValiditaGiorni",
          "type": "number",
          "required": false,
          "description": "Durata della validità del documento in giorni (normalmente 120)"
        },
        {
          "name": "soggetto.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione o ragione sociale completa dell'impresa soggetto del DURC"
        },
        {
          "name": "soggetto.denominazioneBreve",
          "type": "string",
          "required": false,
          "description": "Denominazione abbreviata o nome breve dell'impresa, se presente"
        },
        {
          "name": "soggetto.codiceFiscale",
          "type": "string",
          "format": "[0-9]{11}",
          "required": true,
          "description": "Codice fiscale del soggetto intestatario del DURC (11 cifre per persone giuridiche)"
        },
        {
          "name": "soggetto.sedeLegale.indirizzo",
          "type": "string",
          "required": true,
          "description": "Via e numero civico della sede legale dell'impresa"
        },
        {
          "name": "soggetto.sedeLegale.comune",
          "type": "string",
          "required": true,
          "description": "Comune della sede legale dell'impresa"
        },
        {
          "name": "soggetto.sedeLegale.provincia",
          "type": "string",
          "format": "[A-Z]{2}",
          "required": true,
          "description": "Sigla della provincia della sede legale"
        },
        {
          "name": "soggetto.sedeLegale.cap",
          "type": "string",
          "format": "[0-9]{5}",
          "required": true,
          "description": "Codice di avviamento postale della sede legale"
        },
        {
          "name": "esito",
          "type": "string",
          "format": "REGOLARE|IRREGOLARE",
          "required": true,
          "description": "Esito della verifica di regolarità contributiva: REGOLARE o IRREGOLARE"
        },
        {
          "name": "regolaritaINPS",
          "type": "boolean",
          "required": true,
          "description": "Indica se il soggetto risulta regolare nei confronti dell'INPS"
        },
        {
          "name": "regolaritaINAIL",
          "type": "boolean",
          "required": true,
          "description": "Indica se il soggetto risulta regolare nei confronti dell'INAIL"
        },
        {
          "name": "regolaritaCNCE",
          "type": "boolean",
          "required": false,
          "description": "Indica se il soggetto risulta regolare nei confronti della CNCE (solo per imprese edili)"
        },
        {
          "name": "settoreEdilizia",
          "type": "boolean",
          "required": false,
          "description": "Indica se l'impresa svolge attività nel settore dell'edilizia (con verifica CNCE)"
        },
        {
          "name": "enteEmittente",
          "type": "string",
          "format": "INPS|INAIL",
          "required": true,
          "description": "Ente che ha emesso il documento (es. INPS)"
        },
        {
          "name": "fontiInterrogate",
          "type": "array",
          "required": true,
          "description": "Lista degli archivi/enti interrogati per la verifica (INPS, INAIL, CNCE)"
        },
        {
          "name": "paginaCorrente",
          "type": "number",
          "required": false,
          "description": "Numero della pagina corrente del documento"
        },
        {
          "name": "totalePagine",
          "type": "number",
          "required": false,
          "description": "Numero totale di pagine del documento"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "numeroProtocollo",
        "message": "Il numero di protocollo è obbligatorio e deve essere presente nel documento DURC",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "soggetto.codiceFiscale",
        "message": "Il codice fiscale del soggetto è obbligatorio per identificare univocamente l'impresa",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "soggetto.codiceFiscale",
        "message": "Il codice fiscale di una persona giuridica deve essere composto da 11 cifre numeriche",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "numeroProtocollo",
        "message": "Il numero di protocollo deve seguire il formato INPS_[numero] o analogo formato istituzionale",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "scadenzaValidita",
        "message": "La data di scadenza deve essere esattamente 120 giorni successiva alla data di richiesta",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "esito",
        "message": "L'esito complessivo deve essere REGOLARE solo se regolaritaINPS e regolaritaINAIL sono entrambi true",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "regolaritaCNCE",
        "message": "Se settoreEdilizia è true, il campo regolaritaCNCE deve essere valorizzato",
        "severity": "warning"
      },
      {
        "type": "range_check",
        "field": "durataValiditaGiorni",
        "message": "La durata di validità del DURC deve essere pari a 120 giorni secondo la normativa vigente",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "dataRichiesta",
        "message": "La data di richiesta deve essere una data valida nel formato YYYY-MM-DD e non futura",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "fontiInterrogate",
        "message": "Le fonti interrogate devono includere almeno INPS e INAIL; CNCE solo per imprese edili",
        "severity": "warning"
      }
    ],
    "promptTemplate": "Sei un esperto di documenti amministrativi italiani. Analizza il seguente testo estratto da un DURC (Documento Unico di Regolarità Contributiva) On Line e restituisci un oggetto JSON con i seguenti campi:\n\n- numeroProtocollo: numero di protocollo del documento (es. INPS_XXXXXXXX)\n- dataRichiesta: data della richiesta in formato YYYY-MM-DD\n- scadenzaValidita: data di scadenza validità in formato YYYY-MM-DD\n- durataValiditaGiorni: durata validità in giorni (di norma 120)\n- soggetto.denominazione: ragione sociale completa dell'impresa\n- soggetto.denominazioneBreve: denominazione abbreviata se presente\n- soggetto.codiceFiscale: codice fiscale dell'impresa (11 cifre)\n- soggetto.sedeLegale.indirizzo: via e numero civico\n- soggetto.sedeLegale.comune: comune della sede legale\n- soggetto.sedeLegale.provincia: sigla provincia (2 lettere)\n- soggetto.sedeLegale.cap: CAP (5 cifre)\n- esito: REGOLARE o IRREGOLARE\n- regolaritaINPS: true se regolare verso INPS, false altrimenti\n- regolaritaINAIL: true se regolare verso INAIL, false altrimenti\n- regolaritaCNCE: true/false se presente (solo imprese edili)\n- settoreEdilizia: true se l'impresa opera nel settore edile\n- enteEmittente: ente che ha emesso il documento\n- fontiInterrogate: array degli enti/archivi interrogati\n- paginaCorrente: numero pagina corrente\n- totalePagine: numero totale pagine\n\nTesto DURC da analizzare:\n{{documentText}}",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Template F24 / Quietanza di Versamento",
    "category": "f24_quietanza",
    "description": "Template auto-generato per F24 / Quietanza di Versamento",
    "extractionSchema": {
      "fields": []
    },
    "validationRules": [],
    "promptTemplate": "",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Fattura Elettronica PA (FPA12)",
    "category": "fattura",
    "description": "Template per fatture elettroniche emesse verso enti della Pubblica Amministrazione italiana nel formato FatturaPA versione FPA12, trasmesse tramite Sistema di Interscambio (SdI)",
    "extractionSchema": {
      "fields": [
        {
          "name": "versioneFormato",
          "type": "string",
          "format": "FPA[0-9]{2}",
          "required": true,
          "description": "Versione del formato FatturaPA (es. FPA12)"
        },
        {
          "name": "trasmissione.identificativoTrasmittente",
          "type": "string",
          "format": "IT[0-9]{11}",
          "required": true,
          "description": "Codice fiscale/P.IVA del soggetto trasmittente con prefisso paese"
        },
        {
          "name": "trasmissione.progressivoInvio",
          "type": "string",
          "required": true,
          "description": "Progressivo univoco di invio della trasmissione"
        },
        {
          "name": "trasmissione.formatoTrasmissione",
          "type": "string",
          "format": "FP[AR]12",
          "required": true,
          "description": "Codice formato di trasmissione (FPA12 per PA, FPR12 per privati)"
        },
        {
          "name": "trasmissione.codiceDestinatario",
          "type": "string",
          "format": "[A-Z0-9]{6}",
          "required": true,
          "description": "Codice univoco ufficio dell'amministrazione destinataria (IPA)"
        },
        {
          "name": "trasmissione.telefono",
          "type": "string",
          "required": false,
          "description": "Numero di telefono del trasmittente"
        },
        {
          "name": "trasmissione.email",
          "type": "string",
          "format": "email",
          "required": false,
          "description": "Indirizzo e-mail del trasmittente"
        },
        {
          "name": "cedente.partitaIva",
          "type": "string",
          "format": "IT[0-9]{11}",
          "required": true,
          "description": "Partita IVA del cedente/prestatore con prefisso paese"
        },
        {
          "name": "cedente.codiceFiscale",
          "type": "string",
          "format": "[0-9]{11}",
          "required": true,
          "description": "Codice fiscale del cedente/prestatore (11 cifre per società)"
        },
        {
          "name": "cedente.denominazione",
          "type": "string",
          "required": true,
          "description": "Ragione sociale o denominazione del cedente/prestatore"
        },
        {
          "name": "cedente.regimeFiscale",
          "type": "string",
          "format": "RF[0-9]{2}",
          "required": true,
          "description": "Codice regime fiscale del cedente (es. RF01 = ordinario)"
        },
        {
          "name": "cedente.sede.indirizzo",
          "type": "string",
          "required": true,
          "description": "Via/piazza della sede legale del cedente"
        },
        {
          "name": "cedente.sede.numeroCivico",
          "type": "string",
          "required": false,
          "description": "Numero civico della sede legale del cedente"
        },
        {
          "name": "cedente.sede.cap",
          "type": "string",
          "format": "[0-9]{5}",
          "required": true,
          "description": "CAP della sede legale del cedente"
        },
        {
          "name": "cedente.sede.comune",
          "type": "string",
          "required": true,
          "description": "Comune della sede legale del cedente"
        },
        {
          "name": "cedente.sede.provincia",
          "type": "string",
          "format": "[A-Z]{2}",
          "required": false,
          "description": "Sigla provincia della sede legale del cedente"
        },
        {
          "name": "cedente.sede.nazione",
          "type": "string",
          "format": "[A-Z]{2}",
          "required": true,
          "description": "Codice ISO nazione della sede legale del cedente"
        },
        {
          "name": "cedente.iscrizioneRI.provinciaUfficio",
          "type": "string",
          "format": "[A-Z]{2}",
          "required": false,
          "description": "Provincia dell'ufficio del Registro Imprese"
        },
        {
          "name": "cedente.iscrizioneRI.numeroIscrizione",
          "type": "string",
          "required": false,
          "description": "Numero di iscrizione nel Registro delle Imprese"
        },
        {
          "name": "cedente.iscrizioneRI.capitaleSociale",
          "type": "number",
          "required": false,
          "description": "Capitale sociale del cedente in EUR"
        },
        {
          "name": "cedente.iscrizioneRI.numeroSoci",
          "type": "string",
          "format": "S[UM]",
          "required": false,
          "description": "Codice numero soci (SU = unico, SM = più soci)"
        },
        {
          "name": "cedente.iscrizioneRI.statoLiquidazione",
          "type": "string",
          "format": "L[NS]",
          "required": false,
          "description": "Stato di liquidazione (LN = non in liquidazione, LS = in liquidazione)"
        },
        {
          "name": "cessionario.codiceFiscale",
          "type": "string",
          "format": "[0-9]{11}",
          "required": true,
          "description": "Codice fiscale del cessionario/committente (ente PA)"
        },
        {
          "name": "cessionario.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione dell'ente PA cessionario/committente"
        },
        {
          "name": "cessionario.sede.indirizzo",
          "type": "string",
          "required": true,
          "description": "Via/piazza della sede del cessionario"
        },
        {
          "name": "cessionario.sede.cap",
          "type": "string",
          "format": "[0-9]{5}",
          "required": true,
          "description": "CAP della sede del cessionario"
        },
        {
          "name": "cessionario.sede.comune",
          "type": "string",
          "required": true,
          "description": "Comune della sede del cessionario"
        },
        {
          "name": "cessionario.sede.provincia",
          "type": "string",
          "format": "[A-Z]{2}",
          "required": false,
          "description": "Sigla provincia della sede del cessionario"
        },
        {
          "name": "cessionario.sede.nazione",
          "type": "string",
          "format": "[A-Z]{2}",
          "required": true,
          "description": "Codice ISO nazione della sede del cessionario"
        },
        {
          "name": "documento.tipoDocumento",
          "type": "string",
          "format": "TD[0-9]{2}",
          "required": true,
          "description": "Codice tipologia documento (es. TD01 = fattura, TD04 = nota credito)"
        },
        {
          "name": "documento.valuta",
          "type": "string",
          "format": "[A-Z]{3}",
          "required": true,
          "description": "Codice ISO valuta degli importi (es. EUR)"
        },
        {
          "name": "documento.dataDocumento",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di emissione del documento"
        },
        {
          "name": "documento.numeroDocumento",
          "type": "string",
          "required": true,
          "description": "Numero identificativo univoco del documento"
        },
        {
          "name": "documento.importoTotaleDocumento",
          "type": "number",
          "required": true,
          "description": "Importo totale del documento comprensivo di IVA in EUR"
        },
        {
          "name": "documento.causale",
          "type": "string",
          "required": false,
          "description": "Causale descrittiva della fattura, può includere riferimenti a SAL, CIG, CUP"
        },
        {
          "name": "riferimentiAmministrativi.cup",
          "type": "string",
          "format": "[A-Z][0-9]{2}[A-Z][0-9]{11}",
          "required": false,
          "description": "Codice Unitario Progetto (CUP) associato alla fornitura"
        },
        {
          "name": "riferimentiAmministrativi.cig",
          "type": "string",
          "format": "[0-9A-Z]{10}",
          "required": false,
          "description": "Codice Identificativo Gara (CIG) associato alla fornitura"
        },
        {
          "name": "riferimentiAmministrativi.identificativoOrdineAcquisto",
          "type": "string",
          "required": false,
          "description": "Identificativo dell'ordine di acquisto di riferimento"
        },
        {
          "name": "riferimentiAmministrativi.identificativoContratto",
          "type": "string",
          "required": false,
          "description": "Identificativo del contratto di riferimento"
        },
        {
          "name": "lineeDettaglio",
          "type": "array",
          "required": true,
          "description": "Lista delle linee di dettaglio della fornitura"
        },
        {
          "name": "lineeDettaglio[].numeroLinea",
          "type": "number",
          "required": true,
          "description": "Numero progressivo della linea di dettaglio"
        },
        {
          "name": "lineeDettaglio[].descrizione",
          "type": "string",
          "required": true,
          "description": "Descrizione del bene o servizio fornito"
        },
        {
          "name": "lineeDettaglio[].quantita",
          "type": "number",
          "required": false,
          "description": "Quantità del bene/servizio"
        },
        {
          "name": "lineeDettaglio[].unitaMisura",
          "type": "string",
          "required": false,
          "description": "Unità di misura della quantità (es. COR, KG, NR)"
        },
        {
          "name": "lineeDettaglio[].prezzoUnitario",
          "type": "number",
          "required": true,
          "description": "Prezzo unitario del bene/servizio in EUR"
        },
        {
          "name": "lineeDettaglio[].prezzoTotale",
          "type": "number",
          "required": true,
          "description": "Prezzo totale della linea (quantità × prezzo unitario) in EUR"
        },
        {
          "name": "lineeDettaglio[].aliquotaIva",
          "type": "number",
          "required": true,
          "description": "Aliquota IVA applicata alla linea in percentuale"
        },
        {
          "name": "riepilogoIva",
          "type": "array",
          "required": true,
          "description": "Riepilogo degli importi per aliquota IVA"
        },
        {
          "name": "riepilogoIva[].aliquotaIva",
          "type": "number",
          "required": true,
          "description": "Aliquota IVA del riepilogo in percentuale"
        },
        {
          "name": "riepilogoIva[].totaleImponibile",
          "type": "number",
          "required": true,
          "description": "Totale imponibile per l'aliquota IVA in EUR"
        },
        {
          "name": "riepilogoIva[].totaleImposta",
          "type": "number",
          "required": true,
          "description": "Totale imposta IVA per l'aliquota in EUR"
        },
        {
          "name": "riepilogoIva[].esigibilitaIva",
          "type": "string",
          "format": "[IDS]",
          "required": false,
          "description": "Codice esigibilità IVA (I = immediata, D = differita, S = scissione pagamenti)"
        },
        {
          "name": "pagamento.condizioniPagamento",
          "type": "string",
          "format": "TP0[123]",
          "required": true,
          "description": "Codice condizioni di pagamento (TP01 = rate, TP02 = completo, TP03 = anticipo)"
        },
        {
          "name": "pagamento.beneficiario",
          "type": "string",
          "required": false,
          "description": "Denominazione del beneficiario del pagamento"
        },
        {
          "name": "pagamento.modalitaPagamento",
          "type": "string",
          "format": "MP[0-9]{2}",
          "required": true,
          "description": "Codice modalità di pagamento (es. MP05 = bonifico)"
        },
        {
          "name": "pagamento.dataScadenza",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di scadenza del pagamento"
        },
        {
          "name": "pagamento.importoPagamento",
          "type": "number",
          "required": true,
          "description": "Importo da pagare in EUR"
        },
        {
          "name": "pagamento.istitutoFinanziario",
          "type": "string",
          "required": false,
          "description": "Nome dell'istituto finanziario per il pagamento"
        },
        {
          "name": "pagamento.iban",
          "type": "string",
          "format": "IT[0-9]{2}[A-Z][0-9]{22}",
          "required": false,
          "description": "Codice IBAN del conto corrente per il pagamento"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "documento.numeroDocumento",
        "message": "Il numero documento è obbligatorio e deve essere univoco per cedente e anno",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "trasmissione.codiceDestinatario",
        "message": "Il codice amministrazione destinataria (IPA) è obbligatorio per la trasmissione SdI",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "cedente.partitaIva",
        "message": "La Partita IVA del cedente deve iniziare con prefisso paese e contenere 11 cifre (es. IT08450891000)",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "cedente.regimeFiscale",
        "message": "Il codice regime fiscale deve essere nel formato RF seguito da due cifre (es. RF01)",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "documento.tipoDocumento",
        "message": "Il tipo documento deve essere un codice TD valido (TD01-TD28)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "documento.importoTotaleDocumento",
        "message": "L'importo totale documento deve essere uguale alla somma di totaleImponibile e totaleImposta di tutti i riepiloghi IVA",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "lineeDettaglio[].prezzoTotale",
        "message": "Il prezzo totale di ogni linea deve essere uguale a quantità × prezzoUnitario (tolleranza ±0.01 EUR)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "riepilogoIva[].totaleImposta",
        "message": "Il totale imposta deve essere uguale a totaleImponibile × (aliquotaIva / 100) con tolleranza ±0.02 EUR",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "riepilogoIva[].totaleImponibile",
        "message": "Il totale imponibile del riepilogo IVA deve corrispondere alla somma dei prezziTotale delle linee con la stessa aliquota",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "pagamento.importoPagamento",
        "message": "L'importo di pagamento dovrebbe corrispondere al totaleImponibile (in caso di scissione dei pagamenti, esigibilitaIva=S) o al totaleDocumento",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "riepilogoIva[].esigibilitaIva",
        "message": "In presenza di scissione dei pagamenti (esigibilitaIva=S), il cessionario deve essere una PA e il pagamento deve riguardare solo l'imponibile",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "riferimentiAmministrativi.cig",
        "message": "Il CIG presente nei dati ordine di acquisto deve coincidere con il CIG nei dati contratto e nella causale del documento",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "riferimentiAmministrativi.cup",
        "message": "Il CUP presente nei dati ordine di acquisto deve coincidere con il CUP nei dati contratto e nella causale del documento",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "pagamento.iban",
        "message": "Il codice IBAN deve rispettare il formato italiano: IT + 2 cifre di controllo + 1 lettera + 22 caratteri alfanumerici",
        "severity": "error"
      },
      {
        "type": "range_check",
        "field": "documento.dataDocumento",
        "message": "La data del documento non può essere futura rispetto alla data di trasmissione al SdI",
        "severity": "error"
      },
      {
        "type": "range_check",
        "field": "pagamento.dataScadenza",
        "message": "La data di scadenza pagamento deve essere uguale o successiva alla data del documento",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "trasmissione.identificativoTrasmittente",
        "message": "L'identificativo del trasmittente dovrebbe coincidere con la partita IVA del cedente in caso di trasmissione diretta",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "documento.valuta",
        "message": "Il codice valuta deve essere un codice ISO 4217 valido di 3 lettere maiuscole (es. EUR)",
        "severity": "error"
      }
    ],
    "promptTemplate": "Sei un esperto di fatturazione elettronica italiana (FatturaPA). Analizza il documento fornito ed estrai in modo preciso tutti i seguenti campi strutturati, rispettando i tipi e i formati indicati.\n\nCAMPI DA ESTRARRE:\n\n## DATI TRASMISSIONE\n- versioneFormato: versione formato FatturaPA (es. FPA12)\n- trasmissione.identificativoTrasmittente: codice fiscale/P.IVA trasmittente con prefisso paese\n- trasmissione.progressivoInvio: progressivo univoco di invio\n- trasmissione.formatoTrasmissione: codice formato (FPA12/FPR12)\n- trasmissione.codiceDestinatario: codice IPA amministrazione destinataria (6 caratteri)\n- trasmissione.telefono: telefono trasmittente (se presente)\n- trasmissione.email: email trasmittente (se presente)\n\n## DATI CEDENTE/PRESTATORE\n- cedente.partitaIva: P.IVA con prefisso paese (es. IT08450891000)\n- cedente.codiceFiscale: codice fiscale numerico (11 cifre)\n- cedente.denominazione: ragione sociale\n- cedente.regimeFiscale: codice regime fiscale (es. RF01)\n- cedente.sede.indirizzo: via/piazza sede legale\n- cedente.sede.numeroCivico: numero civico (se separato)\n- cedente.sede.cap: CAP 5 cifre\n- cedente.sede.comune: comune\n- cedente.sede.provincia: sigla provincia 2 lettere\n- cedente.sede.nazione: codice ISO nazione 2 lettere\n- cedente.iscrizioneRI.provinciaUfficio: provincia ufficio Registro Imprese\n- cedente.iscrizioneRI.numeroIscrizione: numero iscrizione RI\n- cedente.iscrizioneRI.capitaleSociale: capitale sociale numerico\n- cedente.iscrizioneRI.numeroSoci: codice numero soci (SU/SM)\n- cedente.iscrizioneRI.statoLiquidazione: stato liquidazione (LN/LS)\n\n## DATI CESSIONARIO/COMMITTENTE\n- cessionario.codiceFiscale: codice fiscale ente PA (11 cifre)\n- cessionario.denominazione: denominazione ente PA\n- cessionario.sede.indirizzo: indirizzo sede\n- cessionario.sede.cap: CAP\n- cessionario.sede.comune: comune\n- cessionario.sede.provincia: sigla provincia\n- cessionario.sede.nazione: codice ISO nazione\n\n## DATI GENERALI DOCUMENTO\n- documento.tipoDocumento: codice tipo documento (es. TD01)\n- documento.valuta: codice ISO valuta (es. EUR)\n- documento.dataDocumento: data emissione formato YYYY-MM-DD\n- documento.numeroDocumento: numero identificativo documento\n- documento.importoTotaleDocumento: importo totale numerico\n- documento.causale: testo causale completo\n\n## RIFERIMENTI AMMINISTRATIVI\n- riferimentiAmministrativi.cup: Codice Unitario Progetto\n- riferimentiAmministrativi.cig: Codice Identificativo Gara\n- riferimentiAmministrativi.identificativoOrdineAcquisto: ID ordine acquisto\n- riferimentiAmministrativi.identificativoContratto: ID contratto\n\n## LINEE DI DETTAGLIO (array)\nPer ogni linea:\n- lineeDettaglio[].numeroLinea: numero progressivo linea\n- lineeDettaglio[].descrizione: descrizione bene/servizio\n- lineeDettaglio[].quantita: quantità numerica\n- lineeDettaglio[].unitaMisura: unità di misura\n- lineeDettaglio[].prezzoUnitario: prezzo unitario numerico\n- lineeDettaglio[].prezzoTotale: prezzo totale linea numerico\n- lineeDettaglio[].aliquotaIva: aliquota IVA percentuale numerica\n\n## RIEPILOGO IVA (array)\nPer ogni aliquota:\n- riepilogoIva[].aliquotaIva: aliquota percentuale numerica\n- riepilogoIva[].totaleImponibile: totale imponibile numerico\n- riepilogoIva[].totaleImposta: totale imposta numerica\n- riepilogoIva[].esigibilitaIva: codice esigibilità (I/D/S)\n\n## DATI PAGAMENTO\n- pagamento.condizioniPagamento: codice condizioni (TP01/TP02/TP03)\n- pagamento.beneficiario: nome beneficiario\n- pagamento.modalitaPagamento: codice modalità (es. MP05)\n- pagamento.dataScadenza: data scadenza formato YYYY-MM-DD\n- pagamento.importoPagamento: importo numerico\n- pagamento.istitutoFinanziario: nome banca\n- pagamento.iban: codice IBAN\n\nREGOLE DI ESTRAZIONE:\n1. Tutti gli importi devono essere estratti come numeri (non stringhe), senza simboli di valuta\n2. Le date devono essere nel formato YYYY-MM-DD\n3. I codici (CIG, CUP, IBAN, P.IVA) devono essere estratti esattamente come presenti nel documento\n4. Se un campo non è presente nel documento, restituire null\n5. Per le linee di dettaglio e i riepiloghi IVA, restituire sempre un array anche se contiene un solo elemento\n6. Verifica la coerenza matematica: prezzoTotale = quantità × prezzoUnitario; totaleImposta = totaleImponibile × aliquotaIva/100\n\nRestituisci il risultato come oggetto JSON strutturato.",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Capitolato Speciale d'Appalto - Lavori Pubblici",
    "category": "gara_appalto",
    "description": "Template per l'estrazione di dati strutturati da Capitolati Speciali d'Appalto per lavori pubblici, inclusi quadri economici, categorie di lavoro, riferimenti normativi e dati identificativi della gara",
    "extractionSchema": {
      "fields": [
        {
          "name": "tipoDocumento",
          "type": "string",
          "required": true,
          "description": "Tipologia del documento (es. Capitolato Speciale d'Appalto)"
        },
        {
          "name": "oggettoAppalto",
          "type": "string",
          "required": true,
          "description": "Descrizione completa dell'oggetto dell'appalto"
        },
        {
          "name": "luogoEmissione",
          "type": "string",
          "required": true,
          "description": "Città o luogo di emissione del documento"
        },
        {
          "name": "dataEmissione",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di emissione del documento"
        },
        {
          "name": "dataApprovazione",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di approvazione del documento da parte del RUP"
        },
        {
          "name": "riferimentoNormativoApprovazione",
          "type": "string",
          "required": false,
          "description": "Riferimento normativo citato per l'approvazione (es. art.27 c.1 d.lgs n.50/2016)"
        },
        {
          "name": "committente.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione dell'ente committente / stazione appaltante"
        },
        {
          "name": "committente.dipartimento",
          "type": "string",
          "required": false,
          "description": "Dipartimento o ufficio interno della stazione appaltante"
        },
        {
          "name": "committente.comune",
          "type": "string",
          "required": false,
          "description": "Comune di riferimento della stazione appaltante"
        },
        {
          "name": "tecnico.nome",
          "type": "string",
          "required": true,
          "description": "Nome e cognome del tecnico responsabile della progettazione"
        },
        {
          "name": "tecnico.qualifica",
          "type": "string",
          "required": false,
          "description": "Qualifica professionale del tecnico (es. ing., arch.)"
        },
        {
          "name": "rup.nome",
          "type": "string",
          "required": true,
          "description": "Nome e cognome del Responsabile Unico del Procedimento (RUP)"
        },
        {
          "name": "rup.qualifica",
          "type": "string",
          "required": false,
          "description": "Qualifica professionale del RUP"
        },
        {
          "name": "codiceIdentificativoGara",
          "type": "string",
          "format": "Stringa alfanumerica di 10 caratteri",
          "required": true,
          "description": "Codice Identificativo Gara (CIG) assegnato dall'ANAC"
        },
        {
          "name": "codiceUnicoProgetto",
          "type": "string",
          "format": "Stringa alfanumerica di 15 caratteri",
          "required": true,
          "description": "Codice Unico di Progetto (CUP)"
        },
        {
          "name": "riferimentoNormativoPrincipale",
          "type": "string",
          "required": true,
          "description": "Principale riferimento normativo del codice degli appalti (es. d.lgs. n.50/2016)"
        },
        {
          "name": "formaAppalto",
          "type": "string",
          "required": true,
          "description": "Forma contrattuale dell'appalto: a misura, a corpo, a corpo e misura"
        },
        {
          "name": "criterioOfferta",
          "type": "string",
          "required": true,
          "description": "Criterio di offerta previsto (es. unico ribasso, prezzi unitari)"
        },
        {
          "name": "quadroEconomicoSintesi.oneriSicurezza",
          "type": "number",
          "required": true,
          "description": "Importo degli oneri speciali della sicurezza in EUR"
        },
        {
          "name": "quadroEconomicoSintesi.lavoriAMisura",
          "type": "number",
          "required": true,
          "description": "Importo dei lavori a misura in EUR"
        },
        {
          "name": "quadroEconomicoSintesi.lavoriInEconomia",
          "type": "number",
          "required": false,
          "description": "Importo dei lavori in economia in EUR"
        },
        {
          "name": "quadroEconomicoSintesi.totaleLavori",
          "type": "number",
          "required": true,
          "description": "Totale dei lavori in EUR (somma delle voci principali)"
        },
        {
          "name": "quadroEconomicoSintesi.costiSicurezza",
          "type": "number",
          "required": true,
          "description": "Costi della sicurezza inclusi nel totale lavori, non soggetti a ribasso"
        },
        {
          "name": "costiManodopera",
          "type": "number",
          "required": true,
          "description": "Costi della manodopera stimati ai sensi art. 23 comma 16 d.lgs. 50/2016"
        },
        {
          "name": "quadroEconomicoGenerale.lavoriAMisura",
          "type": "number",
          "required": true,
          "description": "Importo lavori a misura nel quadro economico generale"
        },
        {
          "name": "quadroEconomicoGenerale.lavoriACorpo",
          "type": "number",
          "required": false,
          "description": "Importo lavori a corpo nel quadro economico generale"
        },
        {
          "name": "quadroEconomicoGenerale.lavoriInEconomia",
          "type": "number",
          "required": false,
          "description": "Importo lavori in economia nel quadro economico generale"
        },
        {
          "name": "quadroEconomicoGenerale.sommanoLavori",
          "type": "number",
          "required": true,
          "description": "Somma totale delle voci di lavoro nel quadro economico generale"
        },
        {
          "name": "quadroEconomicoGenerale.sommeADisposizione",
          "type": "array",
          "required": false,
          "description": "Lista delle somme a disposizione della stazione appaltante con descrizione e importo"
        },
        {
          "name": "quadroEconomicoGenerale.lavoriInEconomiaEsclusi",
          "type": "number",
          "required": false,
          "description": "Importo lavori in economia esclusi dall'appalto (b1)"
        },
        {
          "name": "quadroEconomicoGenerale.imprevisti",
          "type": "number",
          "required": false,
          "description": "Importo accantonato per imprevisti (b4)"
        },
        {
          "name": "quadroEconomicoGenerale.incentivoArt113",
          "type": "number",
          "required": false,
          "description": "Incentivo ex art. 113 d.lgs. 50/2016 (b9)"
        },
        {
          "name": "quadroEconomicoGenerale.ivaAltreImposte",
          "type": "number",
          "required": false,
          "description": "IVA ed eventuali altre imposte e contributi dovuti per legge (b15)"
        },
        {
          "name": "quadroEconomicoGenerale.sommaneSommeADisposizione",
          "type": "number",
          "required": false,
          "description": "Totale delle somme a disposizione della stazione appaltante"
        },
        {
          "name": "quadroEconomicoGenerale.totaleGenerale",
          "type": "number",
          "required": true,
          "description": "Totale generale del quadro economico IVA compresa"
        },
        {
          "name": "importoComplessivoAppalto",
          "type": "number",
          "required": true,
          "description": "Importo complessivo dell'appalto IVA compresa in EUR"
        },
        {
          "name": "importoComplessivoAppaltoLettere",
          "type": "string",
          "required": false,
          "description": "Importo complessivo dell'appalto scritto in lettere"
        },
        {
          "name": "importoSoggettoRibasso",
          "type": "number",
          "required": true,
          "description": "Importo dei lavori soggetti a ribasso d'asta in EUR"
        },
        {
          "name": "importoNonSoggettoRibasso",
          "type": "number",
          "required": true,
          "description": "Importo dei costi della sicurezza non soggetti a ribasso d'asta in EUR"
        },
        {
          "name": "categorieLavoro",
          "type": "array",
          "required": true,
          "description": "Lista delle categorie di lavoro previste nell'appalto"
        },
        {
          "name": "categoriaPrevalente.codice",
          "type": "string",
          "required": true,
          "description": "Codice SOA della categoria prevalente (es. OG10)"
        },
        {
          "name": "categoriaPrevalente.descrizione",
          "type": "string",
          "required": true,
          "description": "Descrizione della categoria prevalente"
        },
        {
          "name": "categoriaPrevalente.importo",
          "type": "number",
          "required": true,
          "description": "Importo della categoria prevalente in EUR"
        },
        {
          "name": "categoriaPrevalente.importoLettere",
          "type": "string",
          "required": false,
          "description": "Importo della categoria prevalente scritto in lettere"
        },
        {
          "name": "categoriaPrevalente.percentuale",
          "type": "number",
          "required": false,
          "description": "Percentuale dell'importo della categoria prevalente sul totale lavori"
        },
        {
          "name": "categorieScorporabili",
          "type": "array",
          "required": false,
          "description": "Lista delle categorie di lavoro scorporabili e subappaltabili"
        },
        {
          "name": "tecnologiaUtilizzata",
          "type": "string",
          "required": false,
          "description": "Tecnologia principale utilizzata nell'intervento (es. LED RGBW)"
        },
        {
          "name": "localizzazioneIntervento",
          "type": "string",
          "required": false,
          "description": "Descrizione del luogo fisico dove si realizza l'intervento"
        },
        {
          "name": "elaboratiProgetto",
          "type": "array",
          "required": false,
          "description": "Lista degli elaborati di progetto allegati (es. Relazione Tecnica, Schema d'Impianto)"
        },
        {
          "name": "normeTecnicheRiferite",
          "type": "array",
          "required": false,
          "description": "Lista delle norme tecniche UNI/CEI/ISO citate nel documento"
        },
        {
          "name": "riferimentiNormativi",
          "type": "array",
          "required": false,
          "description": "Lista dei riferimenti normativi citati nel documento (leggi, decreti, articoli)"
        },
        {
          "name": "termineStipulaContratto",
          "type": "number",
          "required": false,
          "description": "Termine in giorni per la stipula del contratto dopo l'aggiudicazione"
        },
        {
          "name": "modalitaStipulaContratto",
          "type": "string",
          "required": false,
          "description": "Modalità di stipula del contratto (atto pubblico notarile, forma pubblica amministrativa, scrittura privata)"
        },
        {
          "name": "sogliaMassimaSenzaProcedura",
          "type": "number",
          "required": false,
          "description": "Soglia massima in EUR per affidamenti senza procedura formale (es. 40.000 euro)"
        },
        {
          "name": "percentualeMassimaVariante",
          "type": "number",
          "required": false,
          "description": "Percentuale massima del valore iniziale del contratto per varianti ammesse senza nuova procedura"
        },
        {
          "name": "softwareGenerazione",
          "type": "string",
          "required": false,
          "description": "Software utilizzato per la generazione del documento (es. PriMus by ACCA software)"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "codiceIdentificativoGara",
        "message": "Il CIG è obbligatorio per ogni gara d'appalto pubblica ai sensi della Legge 136/2010",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "codiceUnicoProgetto",
        "message": "Il CUP è obbligatorio per ogni progetto di investimento pubblico",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "codiceIdentificativoGara",
        "message": "Il CIG deve essere una stringa alfanumerica di 10 caratteri",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "codiceUnicoProgetto",
        "message": "Il CUP deve essere una stringa alfanumerica di 15 caratteri nel formato standard",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "quadroEconomicoSintesi.totaleLavori",
        "message": "Il totale lavori deve essere uguale alla somma di oneriSicurezza + lavoriAMisura + lavoriInEconomia",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "quadroEconomicoGenerale.totaleGenerale",
        "message": "Il totale generale deve essere uguale a sommanoLavori + sommaneSommeADisposizione",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "importoComplessivoAppalto",
        "message": "L'importo complessivo dell'appalto deve coincidere con il totale generale del quadro economico",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "importoSoggettoRibasso",
        "message": "La somma di importoSoggettoRibasso e importoNonSoggettoRibasso deve essere uguale a quadroEconomicoSintesi.totaleLavori",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "quadroEconomicoSintesi.costiSicurezza",
        "message": "I costi della sicurezza nel quadro di sintesi devono coincidere con importoNonSoggettoRibasso",
        "severity": "warning"
      },
      {
        "type": "range_check",
        "field": "costiManodopera",
        "message": "I costi della manodopera devono essere maggiori di zero e inferiori al totale lavori",
        "severity": "warning"
      },
      {
        "type": "range_check",
        "field": "categoriaPrevalente.percentuale",
        "message": "La percentuale della categoria prevalente deve essere compresa tra 0 e 100",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "categoriaPrevalente.importo",
        "message": "L'importo della categoria prevalente non deve superare il totale lavori del quadro economico di sintesi",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "dataApprovazione",
        "message": "La data di approvazione deve essere uguale o successiva alla data di emissione del documento",
        "severity": "warning"
      },
      {
        "type": "required_field",
        "field": "rup.nome",
        "message": "Il nome del RUP è obbligatorio in tutti i documenti di gara d'appalto pubblica",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "importoComplessivoAppalto",
        "message": "L'importo complessivo dell'appalto è un campo obbligatorio",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "quadroEconomicoGenerale.lavoriAMisura",
        "message": "Il valore lavoriAMisura nel quadro economico generale deve coincidere con quello del quadro di sintesi",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "formaAppalto",
        "message": "Il criterio di offerta deve essere coerente con la forma dell'appalto (a misura, a corpo, misto)",
        "severity": "warning"
      }
    ],
    "promptTemplate": "Sei un esperto di documentazione per la Pubblica Amministrazione italiana specializzato in gare d'appalto. Analizza il seguente Capitolato Speciale d'Appalto ed estrai in formato JSON strutturato tutti i campi indicati.\n\nCAMPI DA ESTRARRE:\n1. tipoDocumento: tipologia del documento\n2. oggettoAppalto: descrizione completa dell'oggetto\n3. luogoEmissione: città di emissione\n4. dataEmissione: data emissione (formato YYYY-MM-DD)\n5. dataApprovazione: data approvazione RUP (formato YYYY-MM-DD)\n6. riferimentoNormativoApprovazione: norma citata per l'approvazione\n7. committente.denominazione: nome ente committente\n8. committente.dipartimento: dipartimento interno\n9. committente.comune: comune della stazione appaltante\n10. tecnico.nome: nome del tecnico progettista\n11. tecnico.qualifica: qualifica del tecnico\n12. rup.nome: nome del RUP\n13. rup.qualifica: qualifica del RUP\n14. codiceIdentificativoGara: CIG (10 caratteri alfanumerici)\n15. codiceUnicoProgetto: CUP (15 caratteri alfanumerici)\n16. riferimentoNormativoPrincipale: decreto legislativo principale di riferimento\n17. formaAppalto: a misura / a corpo / a corpo e misura\n18. criterioOfferta: unico ribasso / prezzi unitari\n19. quadroEconomicoSintesi.oneriSicurezza: importo oneri sicurezza (numero)\n20. quadroEconomicoSintesi.lavoriAMisura: importo lavori a misura (numero)\n21. quadroEconomicoSintesi.lavoriInEconomia: importo lavori in economia (numero)\n22. quadroEconomicoSintesi.totaleLavori: totale lavori (numero)\n23. quadroEconomicoSintesi.costiSicurezza: costi sicurezza non soggetti a ribasso (numero)\n24. costiManodopera: costi manodopera stimati (numero)\n25. quadroEconomicoGenerale.lavoriAMisura: importo a misura nel QEG (numero)\n26. quadroEconomicoGenerale.lavoriACorpo: importo a corpo nel QEG (numero)\n27. quadroEconomicoGenerale.lavoriInEconomia: importo in economia nel QEG (numero)\n28. quadroEconomicoGenerale.sommanoLavori: somma lavori nel QEG (numero)\n29. quadroEconomicoGenerale.lavoriInEconomiaEsclusi: somme a disposizione b1 (numero)\n30. quadroEconomicoGenerale.imprevisti: somme a disposizione b4 (numero)\n31. quadroEconomicoGenerale.incentivoArt113: incentivo art.113 b9 (numero)\n32. quadroEconomicoGenerale.ivaAltreImposte: IVA e imposte b15 (numero)\n33. quadroEconomicoGenerale.sommaneSommeADisposizione: totale somme a disposizione (numero)\n34. quadroEconomicoGenerale.totaleGenerale: totale generale QEG (numero)\n35. importoComplessivoAppalto: importo complessivo IVA compresa (numero)\n36. importoComplessivoAppaltoLettere: importo in lettere (stringa)\n37. importoSoggettoRibasso: importo soggetto a ribasso (numero)\n38. importoNonSoggettoRibasso: importo non soggetto a ribasso (numero)\n39. categorieLavoro: array di oggetti con codice, descrizione, importo, percentuale\n40. categoriaPrevalente.codice: codice SOA categoria prevalente\n41. categoriaPrevalente.descrizione: descrizione categoria prevalente\n42. categoriaPrevalente.importo: importo categoria prevalente (numero)\n43. categoriaPrevalente.importoLettere: importo in lettere\n44. categoriaPrevalente.percentuale: percentuale sul totale (numero)\n45. categorieScorporabili: array categorie scorporabili\n46. tecnologiaUtilizzata: tecnologia principale dell'intervento\n47. localizzazioneIntervento: luogo fisico dell'intervento\n48. elaboratiProgetto: array degli elaborati allegati\n49. normeTecnicheRiferite: array norme UNI/CEI/ISO citate\n50. riferimentiNormativi: array riferimenti normativi (leggi, decreti, articoli)\n51. termineStipulaContratto: giorni per stipula contratto (numero)\n52. modalitaStipulaContratto: modalità di stipula\n53. sogliaMassimaSenzaProcedura: soglia EUR senza procedura formale (numero)\n54. percentualeMassimaVariante: percentuale massima variante senza nuova procedura (numero)\n55. softwareGenerazione: software usato per generare il documento\n\nREGOLE:\n- Estrai i valori numerici come numeri puri senza simboli di valuta\n- Le date devono essere nel formato YYYY-MM-DD\n- Se un campo non è presente nel documento, restituisci null\n- Per gli array, restituisci una lista vuota [] se non ci sono elementi\n- Verifica la coerenza tra i valori numerici del quadro economico\n- Il CIG e il CUP sono identificatori critici: estraili con precisione\n\nDOCUMENTO DA ANALIZZARE:\n{{document_text}}",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Mandato / Distinta di Pagamento PA (IGRUE)",
    "category": "mandato_pagamento",
    "description": "Template per Disposizioni di Pagamento per Beneficiario emesse dal Sistema Finanziario IGRUE della Ragioneria Generale dello Stato, tipicamente collegate a fondi PNRR o strutturali",
    "extractionSchema": {
      "fields": [
        {
          "name": "sistemaInformativo",
          "type": "string",
          "required": true,
          "description": "Nome del sistema informativo di provenienza (es. Sistema Finanziario IGRUE)"
        },
        {
          "name": "tipoDocumento",
          "type": "string",
          "required": true,
          "description": "Tipologia del documento (es. Disposizione di Pagamento per Beneficiario)"
        },
        {
          "name": "estremiDP.riferimento",
          "type": "string",
          "format": "Stringa numerica o alfanumerica identificativa",
          "required": true,
          "description": "Codice di riferimento univoco della Disposizione di Pagamento"
        },
        {
          "name": "estremiDP.intervento",
          "type": "string",
          "required": true,
          "description": "Codice e descrizione dell'intervento finanziato (es. codice PNRR + descrizione)"
        },
        {
          "name": "estremiDP.dataDocumento",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di emissione del documento"
        },
        {
          "name": "estremiDP.fonte",
          "type": "string",
          "required": true,
          "description": "Fonte di finanziamento (es. PNRR, FSE, FESR)"
        },
        {
          "name": "estremiDP.amministrazione",
          "type": "string",
          "required": true,
          "description": "Denominazione dell'amministrazione responsabile della disposizione"
        },
        {
          "name": "estremiDP.caratteristica",
          "type": "string",
          "required": false,
          "description": "Caratteristica specifica della disposizione (campo eventualmente vuoto)"
        },
        {
          "name": "estremiDP.stato",
          "type": "string",
          "required": true,
          "description": "Stato della disposizione (es. APPROVATA, IN LAVORAZIONE, ANNULLATA)"
        },
        {
          "name": "estremiDP.tipoPagamento",
          "type": "string",
          "required": true,
          "description": "Tipo di pagamento (es. Beneficiario, Tesoreria)"
        },
        {
          "name": "estremiDP.note",
          "type": "string",
          "required": false,
          "description": "Note libere associate alla disposizione"
        },
        {
          "name": "estremiDP.numeroBeneficiari",
          "type": "number",
          "required": true,
          "description": "Numero totale di beneficiari inclusi nella disposizione"
        },
        {
          "name": "firmatario.nome",
          "type": "string",
          "required": true,
          "description": "Nome e cognome del soggetto che ha emesso la disposizione (campo Da)"
        },
        {
          "name": "firmatario.conto",
          "type": "string",
          "required": true,
          "description": "Codice e descrizione del conto di addebito (es. 06304 - PNRR-MINISTERO SALUTE)"
        },
        {
          "name": "firmatario.contoCodiceParte",
          "type": "string",
          "format": "Stringa numerica (es. 06304)",
          "required": false,
          "description": "Codice numerico del conto di addebito"
        },
        {
          "name": "firmatario.contoDescrizioneParte",
          "type": "string",
          "required": false,
          "description": "Descrizione testuale del conto di addebito"
        },
        {
          "name": "totaleDisposto",
          "type": "number",
          "required": true,
          "description": "Importo totale disposto in EUR per l'intera distinta"
        },
        {
          "name": "firmaDigitale.dataFirma",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di apposizione della firma digitale"
        },
        {
          "name": "firmaDigitale.firmatario",
          "type": "string",
          "required": true,
          "description": "Nome e cognome del firmatario digitale"
        },
        {
          "name": "firmaDigitale.codiceFiscale",
          "type": "string",
          "format": "16 caratteri alfanumerici (può essere omesso)",
          "required": false,
          "description": "Codice fiscale del firmatario digitale"
        },
        {
          "name": "beneficiari",
          "type": "array",
          "required": true,
          "description": "Lista dei beneficiari inclusi nella disposizione di pagamento"
        },
        {
          "name": "beneficiari[].denominazione",
          "type": "string",
          "required": true,
          "description": "Ragione sociale o nome/cognome del beneficiario"
        },
        {
          "name": "beneficiari[].totaleRichiesto",
          "type": "number",
          "required": true,
          "description": "Importo totale richiesto per il beneficiario in EUR"
        },
        {
          "name": "beneficiari[].modalitaPagamento",
          "type": "string",
          "required": true,
          "description": "Modalità di pagamento (es. Bonifico bancario, Pagamento in Capitolo di Entrata)"
        },
        {
          "name": "beneficiari[].ibanBeneficiario",
          "type": "string",
          "format": "IT[0-9]{2}[A-Z0-9]{23} — codice IBAN italiano",
          "required": false,
          "description": "IBAN del conto corrente del beneficiario per bonifico bancario"
        },
        {
          "name": "beneficiari[].codiceCUP",
          "type": "string",
          "format": "Stringa alfanumerica CUP (es. J87H21013490006)",
          "required": false,
          "description": "Codice Unico di Progetto associato al pagamento"
        },
        {
          "name": "beneficiari[].numeroOPF",
          "type": "string",
          "required": false,
          "description": "Numero dell'Ordine di Pagamento Finanziario (OPF)"
        },
        {
          "name": "beneficiari[].statoOPF",
          "type": "string",
          "required": false,
          "description": "Stato dell'OPF (es. Da Firmare, Firmato, Annullato)"
        },
        {
          "name": "beneficiari[].quietanzaCROCdMovTU",
          "type": "string",
          "required": false,
          "description": "Riferimento quietanza, CRO o Codice Movimento Tesoreria Unica"
        },
        {
          "name": "beneficiari[].noteBeneficiario",
          "type": "string",
          "required": false,
          "description": "Note specifiche relative al beneficiario (es. SAL, riferimenti fatture)"
        },
        {
          "name": "beneficiari[].riferimentiFatture",
          "type": "array",
          "required": false,
          "description": "Lista dei numeri di fattura citati nelle note del beneficiario"
        },
        {
          "name": "beneficiari[].periodoRiferimento",
          "type": "string",
          "required": false,
          "description": "Periodo di riferimento del SAL o della prestazione (es. nov. 2025)"
        },
        {
          "name": "beneficiari[].dettaglioIVA.importoIVA",
          "type": "number",
          "required": false,
          "description": "Importo IVA separato da versare in capitolo di entrata, se presente"
        },
        {
          "name": "beneficiari[].dettaglioIVA.capitoloEntrata",
          "type": "string",
          "required": false,
          "description": "Codice e descrizione del capitolo di entrata per il versamento IVA (split payment)"
        },
        {
          "name": "beneficiari[].dettaglioIVA.codiceCUPIva",
          "type": "string",
          "required": false,
          "description": "Codice CUP associato alla riga IVA"
        },
        {
          "name": "beneficiari[].dettaglioIVA.numeroOPFIva",
          "type": "string",
          "required": false,
          "description": "Numero OPF associato alla riga IVA"
        },
        {
          "name": "beneficiari[].dettaglioIVA.statoOPFIva",
          "type": "string",
          "required": false,
          "description": "Stato OPF della riga IVA (es. Firmato)"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "estremiDP.riferimento",
        "message": "Il riferimento univoco della Disposizione di Pagamento è obbligatorio",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "totaleDisposto",
        "message": "Il totale disposto è obbligatorio e deve essere un valore numerico positivo",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "beneficiari",
        "message": "La lista beneficiari non può essere vuota",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "estremiDP.numeroBeneficiari",
        "message": "Il numero di beneficiari dichiarato deve corrispondere alla lunghezza dell'array beneficiari",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "totaleDisposto",
        "message": "Il totale disposto deve essere uguale alla somma di tutti i totaleRichiesto dei beneficiari (incluse eventuali righe IVA)",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "firmaDigitale.firmatario",
        "message": "Il firmatario digitale dovrebbe coincidere con il soggetto indicato nel campo Da (firmatario.nome)",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "beneficiari[].ibanBeneficiario",
        "message": "L'IBAN del beneficiario deve rispettare il formato IBAN italiano (IT + 2 cifre + 23 caratteri alfanumerici)",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "beneficiari[].codiceCUP",
        "message": "Il codice CUP deve essere una stringa alfanumerica di 15 caratteri secondo lo standard CUP",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "estremiDP.stato",
        "message": "Se lo stato è APPROVATA, la data firma digitale deve essere valorizzata e successiva alla data documento",
        "severity": "warning"
      },
      {
        "type": "range_check",
        "field": "totaleDisposto",
        "message": "Il totale disposto deve essere un valore strettamente positivo (> 0)",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "beneficiari[].dettaglioIVA.importoIVA",
        "message": "Se presente una riga IVA separata (split payment), deve essere valorizzato anche il capitolo di entrata corrispondente",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "firmaDigitale.dataFirma",
        "message": "La data di firma digitale non può essere antecedente alla data del documento",
        "severity": "error"
      }
    ],
    "promptTemplate": "Sei un esperto di documenti contabili della Pubblica Amministrazione italiana. Analizza il seguente testo estratto da una Disposizione di Pagamento per Beneficiario (sistema IGRUE - Ragioneria Generale dello Stato) e restituisci un oggetto JSON strutturato con i seguenti campi:\n\n**SEZIONE ESTREMI DP:**\n- estremiDP.riferimento: codice di riferimento univoco della DP\n- estremiDP.intervento: codice e descrizione dell'intervento\n- estremiDP.dataDocumento: data documento in formato YYYY-MM-DD\n- estremiDP.fonte: fonte di finanziamento (es. PNRR)\n- estremiDP.amministrazione: denominazione amministrazione\n- estremiDP.caratteristica: caratteristica (se presente)\n- estremiDP.stato: stato della disposizione\n- estremiDP.tipoPagamento: tipo di pagamento\n- estremiDP.note: note libere\n- estremiDP.numeroBeneficiari: numero intero di beneficiari\n\n**SEZIONE FIRMATARIO / CONTO:**\n- firmatario.nome: nome del soggetto nel campo 'Da'\n- firmatario.conto: codice e descrizione del conto di addebito\n- firmatario.contoCodiceParte: solo il codice numerico del conto\n- firmatario.contoDescrizioneParte: solo la descrizione del conto\n- totaleDisposto: importo totale disposto (numero decimale)\n\n**SEZIONE FIRMA DIGITALE:**\n- firmaDigitale.dataFirma: data firma in formato YYYY-MM-DD\n- firmaDigitale.firmatario: nome firmatario digitale\n- firmaDigitale.codiceFiscale: codice fiscale firmatario (se presente)\n\n**SEZIONE BENEFICIARI (array):**\nPer ogni beneficiario nella lista:\n- denominazione: ragione sociale o nome/cognome\n- totaleRichiesto: importo principale (numero decimale)\n- modalitaPagamento: modalità (es. Bonifico bancario)\n- ibanBeneficiario: IBAN se presente\n- codiceCUP: codice CUP se presente\n- numeroOPF: numero OPF se presente\n- statoOPF: stato OPF (es. Da Firmare, Firmato)\n- quietanzaCROCdMovTU: riferimento quietanza/CRO\n- noteBeneficiario: testo note beneficiario\n- riferimentiFatture: array di numeri fattura estratti dalle note\n- periodoRiferimento: periodo SAL o competenza estratto dalle note\n- dettaglioIVA.importoIVA: importo IVA separato se presente (split payment)\n- dettaglioIVA.capitoloEntrata: codice e descrizione capitolo entrata IVA\n- dettaglioIVA.codiceCUPIva: CUP riga IVA\n- dettaglioIVA.numeroOPFIva: OPF riga IVA\n- dettaglioIVA.statoOPFIva: stato OPF riga IVA\n\nRestituisci SOLO il JSON, senza testo aggiuntivo. Usa null per i campi non presenti nel documento.",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Scheda di verifica DNSH - Costruzione nuovi edifici",
    "category": "modulo",
    "description": "Template per schede di verifica del principio Do No Significant Harm (DNSH) relative alla costruzione di nuovi edifici, contenenti checklist di elementi di controllo con esito e commento",
    "extractionSchema": {
      "fields": [
        {
          "name": "tipoScheda",
          "type": "string",
          "required": true,
          "description": "Identificativo e titolo della scheda (es. 'Scheda 01 - Costruzione di nuovi edifici')"
        },
        {
          "name": "categoriaIntervento",
          "type": "string",
          "required": true,
          "description": "Categoria dell'intervento edilizio oggetto della verifica"
        },
        {
          "name": "faseVerifica",
          "type": "string",
          "format": "ex-ante|ex-post|in-itinere",
          "required": false,
          "description": "Fase temporale della verifica (es. ex-ante, ex-post)"
        },
        {
          "name": "rispettoCriteriCAM",
          "type": "boolean",
          "required": false,
          "description": "Indica se il progetto rispetta i Criteri Ambientali Minimi (CAM) per l'edilizia approvati con DM 23 giugno 2022 n. 256"
        },
        {
          "name": "riferimentoNormativoCAM",
          "type": "string",
          "required": false,
          "description": "Riferimento normativo del DM CAM applicato (es. 'DM 23 giugno 2022 n. 256, GURI n. 183 del 6 agosto 2022')"
        },
        {
          "name": "sogliaCostoProgetto",
          "type": "number",
          "required": false,
          "description": "Soglia economica del progetto in euro, rilevante per l'applicazione di requisiti aggiuntivi (es. 10.000.000)"
        },
        {
          "name": "elementiControllo",
          "type": "array",
          "required": true,
          "description": "Lista degli elementi di controllo della checklist DNSH"
        },
        {
          "name": "elementiControllo[].numero",
          "type": "string",
          "required": true,
          "description": "Numero identificativo dell'elemento di controllo (es. '0', '1', '3.1')"
        },
        {
          "name": "elementiControllo[].descrizione",
          "type": "string",
          "required": true,
          "description": "Testo descrittivo dell'elemento di controllo o domanda di verifica"
        },
        {
          "name": "elementiControllo[].esito",
          "type": "string",
          "format": "Si|No|Non applicabile",
          "required": true,
          "description": "Esito della verifica dell'elemento di controllo"
        },
        {
          "name": "elementiControllo[].commento",
          "type": "string",
          "required": false,
          "description": "Commento obbligatorio in caso di esito 'Non applicabile', facoltativo altrimenti"
        },
        {
          "name": "elementiControllo[].motivazioneNonApplicabile",
          "type": "string",
          "required": false,
          "description": "Motivazione specifica fornita quando l'esito è 'Non applicabile', spesso riferita al rispetto dei CAM"
        },
        {
          "name": "elementiControllo[].riferimentoNormativo",
          "type": "string",
          "required": false,
          "description": "Eventuale riferimento normativo o tecnico citato nell'elemento di controllo"
        },
        {
          "name": "riepilogoEsiti",
          "type": "object",
          "required": false,
          "description": "Riepilogo aggregato degli esiti della checklist"
        },
        {
          "name": "riepilogoEsiti.totaleElementi",
          "type": "number",
          "required": false,
          "description": "Numero totale di elementi di controllo presenti nella scheda"
        },
        {
          "name": "riepilogoEsiti.numeroSi",
          "type": "number",
          "required": false,
          "description": "Numero di elementi con esito 'Si'"
        },
        {
          "name": "riepilogoEsiti.numeroNo",
          "type": "number",
          "required": false,
          "description": "Numero di elementi con esito 'No'"
        },
        {
          "name": "riepilogoEsiti.numeroNonApplicabile",
          "type": "number",
          "required": false,
          "description": "Numero di elementi con esito 'Non applicabile'"
        },
        {
          "name": "esitoComplessivo",
          "type": "string",
          "format": "Positivo|Negativo|Parziale",
          "required": false,
          "description": "Esito complessivo della verifica DNSH per la scheda, se esplicitato"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "elementiControllo",
        "message": "La lista degli elementi di controllo è obbligatoria e non può essere vuota",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "elementiControllo[].commento",
        "message": "Il commento è obbligatorio per ogni elemento di controllo con esito 'Non applicabile'",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "elementiControllo[].esito",
        "message": "L'esito di ogni elemento di controllo deve essere uno tra: 'Si', 'No', 'Non applicabile'",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "riepilogoEsiti.totaleElementi",
        "message": "Il totale degli elementi deve essere uguale alla somma di numeroSi + numeroNo + numeroNonApplicabile",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "elementiControllo[].motivazioneNonApplicabile",
        "message": "Se il progetto rispetta i CAM (rispettoCriteriCAM=true), gli elementi da 4 a 9 dovrebbero avere esito 'Non applicabile' con motivazione CAM",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "elementiControllo[3.1].esito",
        "message": "L'elemento 3.1 (valutazione vulnerabilità climatica) deve essere compilato in sostituzione del punto 3 solo se il costo del progetto supera i 10 milioni di euro",
        "severity": "warning"
      },
      {
        "type": "range_check",
        "field": "riepilogoEsiti.numeroNo",
        "message": "La presenza di uno o più esiti 'No' indica potenziale non conformità DNSH e richiede valutazione approfondita",
        "severity": "error"
      }
    ],
    "promptTemplate": "Sei un esperto di conformità DNSH (Do No Significant Harm) per progetti edilizi finanziati con fondi pubblici europei. Analizza il documento fornito, che è una scheda di verifica DNSH per la costruzione di nuovi edifici, ed estrai le seguenti informazioni in formato JSON strutturato:\n\n1. **tipoScheda**: identificativo e titolo della scheda\n2. **categoriaIntervento**: categoria dell'intervento edilizio\n3. **faseVerifica**: fase temporale della verifica (ex-ante, ex-post, in-itinere)\n4. **rispettoCriteriCAM**: true/false se il progetto rispetta i CAM DM 23 giugno 2022 n. 256\n5. **riferimentoNormativoCAM**: riferimento normativo CAM citato\n6. **sogliaCostoProgetto**: soglia economica del progetto se menzionata\n7. **elementiControllo**: array di tutti gli elementi di controllo, ciascuno con:\n   - numero (es. '0', '1', '3.1')\n   - descrizione (testo completo della domanda/elemento)\n   - esito ('Si', 'No', 'Non applicabile')\n   - commento (se presente)\n   - motivazioneNonApplicabile (motivazione specifica se esito è Non applicabile)\n   - riferimentoNormativo (norme o standard citati nell'elemento)\n8. **riepilogoEsiti**: oggetto con totaleElementi, numeroSi, numeroNo, numeroNonApplicabile\n9. **esitoComplessivo**: esito complessivo se esplicitato\n\nPer ogni elemento di controllo, riporta il testo integrale della descrizione senza troncamenti. Distingui con precisione tra esito 'Si' (con o senza accento), 'No' e 'Non applicabile'. Quando la motivazione di non applicabilità fa riferimento ai CAM, riportala integralmente nel campo motivazioneNonApplicabile.",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Nulla Osta / Autorizzazione Pagamento PNRR",
    "category": "nulla_osta",
    "description": "Template per nulla osta all'emissione di disposizioni di pagamento su fatture nell'ambito di interventi PNRR, emesso dal Responsabile Unico di Progetto (RUP)",
    "extractionSchema": {
      "fields": [
        {
          "name": "numeroProtocollo",
          "type": "string",
          "format": "Formato alfanumerico con slash, es. F.5.b.b/YYYY/N",
          "required": true,
          "description": "Numero di protocollo del documento (es. F.5.b.b/2022/1)"
        },
        {
          "name": "oggetto",
          "type": "string",
          "required": true,
          "description": "Testo completo dell'oggetto del documento"
        },
        {
          "name": "tipoAtto",
          "type": "string",
          "required": true,
          "description": "Tipologia dell'atto emesso (es. nulla-osta, autorizzazione)"
        },
        {
          "name": "dataDocumento",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": false,
          "description": "Data di emissione del documento"
        },
        {
          "name": "luogoEmissione",
          "type": "string",
          "required": false,
          "description": "Luogo di emissione del documento (es. Roma)"
        },
        {
          "name": "enteEmittente.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione dell'unità organizzativa emittente"
        },
        {
          "name": "enteEmittente.ufficio",
          "type": "string",
          "required": true,
          "description": "Ufficio specifico dell'ente emittente"
        },
        {
          "name": "enteEmittente.indirizzo",
          "type": "string",
          "required": false,
          "description": "Indirizzo fisico dell'ente emittente"
        },
        {
          "name": "enteEmittente.pec",
          "type": "string",
          "format": "Indirizzo email PEC valido",
          "required": false,
          "description": "Indirizzo PEC dell'ente emittente"
        },
        {
          "name": "enteEmittente.telefono",
          "type": "string",
          "required": false,
          "description": "Numero di telefono dell'ente emittente"
        },
        {
          "name": "destinatario.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione del dipartimento/ufficio destinatario"
        },
        {
          "name": "destinatario.ufficio",
          "type": "string",
          "required": false,
          "description": "Ufficio specifico del destinatario"
        },
        {
          "name": "destinatario.referenteNominativo",
          "type": "string",
          "required": false,
          "description": "Nome e cognome del referente destinatario (es. Ing. Sabatino Bartolomei)"
        },
        {
          "name": "destinatario.indirizzo",
          "type": "string",
          "required": false,
          "description": "Indirizzo fisico del destinatario"
        },
        {
          "name": "destinatario.pec",
          "type": "string",
          "format": "Indirizzo email PEC valido",
          "required": false,
          "description": "Indirizzo PEC del destinatario"
        },
        {
          "name": "modalitaTrasmissione",
          "type": "string",
          "required": false,
          "description": "Modalità di trasmissione del documento (es. PEC, raccomandata)"
        },
        {
          "name": "riferimentoDetermina.descrizione",
          "type": "string",
          "required": true,
          "description": "Descrizione della determina di riferimento che legittima il nulla osta"
        },
        {
          "name": "riferimentoDetermina.data",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data della determina del Capo Dipartimento di riferimento"
        },
        {
          "name": "riferimentoDetermina.autorità",
          "type": "string",
          "required": false,
          "description": "Autorità che ha emesso la determina di riferimento (es. Capo Dipartimento)"
        },
        {
          "name": "rup.nominativo",
          "type": "string",
          "required": true,
          "description": "Nome e cognome del Responsabile Unico di Progetto (RUP)"
        },
        {
          "name": "rup.titolo",
          "type": "string",
          "required": false,
          "description": "Titolo o qualifica del RUP (es. dott.)"
        },
        {
          "name": "rup.firmaDigitale",
          "type": "boolean",
          "required": false,
          "description": "Indica se il documento è firmato digitalmente dal RUP"
        },
        {
          "name": "funzionarioReferente.nominativo",
          "type": "string",
          "required": false,
          "description": "Nome e cognome del funzionario referente"
        },
        {
          "name": "funzionarioReferente.telefono",
          "type": "string",
          "required": false,
          "description": "Numero di telefono del funzionario referente"
        },
        {
          "name": "funzionarioReferente.email",
          "type": "string",
          "format": "Indirizzo email valido",
          "required": false,
          "description": "Indirizzo email del funzionario referente"
        },
        {
          "name": "riferimentoPNRR.missione",
          "type": "string",
          "required": true,
          "description": "Missione PNRR di riferimento (es. M6-C2 1.3.2)"
        },
        {
          "name": "riferimentoPNRR.cup",
          "type": "string",
          "format": "Formato CUP standard: lettera+2cifre+lettera+2cifre+...",
          "required": true,
          "description": "Codice Unico di Progetto (CUP) associato all'intervento PNRR"
        },
        {
          "name": "riferimentoPNRR.cig",
          "type": "string",
          "format": "10 caratteri alfanumerici",
          "required": true,
          "description": "Codice Identificativo Gara (CIG) associato al contratto"
        },
        {
          "name": "riferimentoPNRR.periodoSAL",
          "type": "string",
          "required": true,
          "description": "Periodo di riferimento dello Stato Avanzamento Lavori (SAL) (es. novembre 2025)"
        },
        {
          "name": "contratto.descrizione",
          "type": "string",
          "required": false,
          "description": "Descrizione del contratto di riferimento (es. Contratto Sac Lotto 1)"
        },
        {
          "name": "contratto.lotto",
          "type": "string",
          "required": false,
          "description": "Numero o identificativo del lotto contrattuale"
        },
        {
          "name": "piattaformaGestione",
          "type": "string",
          "required": false,
          "description": "Nome della piattaforma informatica su cui sono state lavorate le fatture (es. INIT)"
        },
        {
          "name": "fornitore.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione del fornitore emittente le fatture (es. Rossi S.p.A.)"
        },
        {
          "name": "fatture",
          "type": "array",
          "required": true,
          "description": "Lista delle fatture oggetto del nulla osta"
        },
        {
          "name": "fatture[].numeroFattura",
          "type": "string",
          "required": true,
          "description": "Numero identificativo della fattura"
        },
        {
          "name": "fatture[].dataFattura",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di emissione della fattura"
        },
        {
          "name": "fatture[].fornitore",
          "type": "string",
          "required": true,
          "description": "Denominazione del fornitore emittente la singola fattura"
        },
        {
          "name": "fatture[].descrizioneContratto",
          "type": "string",
          "required": false,
          "description": "Descrizione del contratto a cui si riferisce la fattura"
        },
        {
          "name": "fatture[].cig",
          "type": "string",
          "format": "10 caratteri alfanumerici",
          "required": true,
          "description": "CIG associato alla singola fattura"
        },
        {
          "name": "fatture[].numeroRegistrazione",
          "type": "string",
          "required": true,
          "description": "Numero di registrazione della fattura sulla piattaforma (es. reg. n. 8500029441)"
        },
        {
          "name": "fatture[].dataRegistrazione",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di registrazione della fattura sulla piattaforma"
        },
        {
          "name": "fatture[].periodoSAL",
          "type": "string",
          "required": false,
          "description": "Periodo SAL di riferimento della singola fattura"
        },
        {
          "name": "numerototale Fatture",
          "type": "number",
          "required": false,
          "description": "Numero totale di fatture incluse nel nulla osta"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "numeroProtocollo",
        "message": "Il numero di protocollo del documento è obbligatorio",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "rup.nominativo",
        "message": "Il nominativo del RUP firmatario è obbligatorio",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "fatture",
        "message": "Deve essere presente almeno una fattura nel nulla osta",
        "severity": "error"
      },
      {
        "type": "range_check",
        "field": "fatture",
        "message": "L'array delle fatture deve contenere almeno un elemento",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "riferimentoPNRR.cig",
        "message": "Il CIG deve essere composto da 10 caratteri alfanumerici",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "riferimentoPNRR.cup",
        "message": "Il CUP deve rispettare il formato standard (15 caratteri alfanumerici)",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "fatture[].cig",
        "message": "Il CIG di ogni fattura deve corrispondere al CIG indicato nell'oggetto del documento",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "fatture[].dataFattura",
        "message": "La data di ogni fattura deve essere antecedente o uguale alla data di registrazione della stessa",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "riferimentoDetermina.data",
        "message": "La data della determina di riferimento deve essere antecedente alla data del documento di nulla osta",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "fatture[].fornitore",
        "message": "Il fornitore indicato in ogni fattura deve corrispondere al fornitore indicato nell'oggetto e nel corpo del documento",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "enteEmittente.pec",
        "message": "L'indirizzo PEC dell'ente emittente deve essere un indirizzo email valido",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "destinatario.pec",
        "message": "L'indirizzo PEC del destinatario deve essere un indirizzo email valido",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "fatture[].periodoSAL",
        "message": "Il periodo SAL di ogni fattura deve essere coerente con il periodo SAL indicato nell'oggetto del documento",
        "severity": "warning"
      }
    ],
    "promptTemplate": "Sei un esperto di documenti della Pubblica Amministrazione italiana. Analizza il seguente documento di nulla osta / autorizzazione al pagamento PNRR ed estrai in formato JSON strutturato tutti i campi indicati.\n\nCAMPI DA ESTRARRE:\n1. numeroProtocollo: numero di protocollo del documento\n2. dataDocumento: data di emissione del documento (formato YYYY-MM-DD)\n3. luogoEmissione: luogo di emissione\n4. oggetto: testo completo dell'oggetto\n5. tipoAtto: tipologia dell'atto (es. nulla-osta)\n6. enteEmittente: oggetto con denominazione, ufficio, indirizzo, pec, telefono\n7. destinatario: oggetto con denominazione, ufficio, referenteNominativo, indirizzo, pec\n8. modalitaTrasmissione: modalità di trasmissione (es. PEC)\n9. riferimentoDetermina: oggetto con descrizione, data (YYYY-MM-DD), autorità\n10. rup: oggetto con nominativo, titolo, firmaDigitale (true/false)\n11. funzionarioReferente: oggetto con nominativo, telefono, email\n12. riferimentoPNRR: oggetto con missione, cup, cig, periodoSAL\n13. contratto: oggetto con descrizione, lotto\n14. piattaformaGestione: nome della piattaforma informatica\n15. fornitore: oggetto con denominazione\n16. fatture: array di oggetti, ciascuno con i campi: numeroFattura, dataFattura (YYYY-MM-DD), fornitore, descrizioneContratto, cig, numeroRegistrazione, dataRegistrazione (YYYY-MM-DD), periodoSAL\n\nREGOLE:\n- Estrai tutte le fatture presenti come elementi separati nell'array 'fatture'\n- Per i campi data usa sempre il formato YYYY-MM-DD\n- Se un campo non è presente nel documento, imposta il valore a null\n- Non inventare dati non presenti nel testo\n- Il CIG deve essere estratto esattamente come appare nel documento\n- Il CUP deve essere estratto esattamente come appare nel documento\n\nDOCUMENTO:\n{{documentText}}\n\nRispondi ESCLUSIVAMENTE con un oggetto JSON valido.",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Certificato di Pagamento / SAL (Stato Avanzamento Lavori)",
    "category": "sal_certificato",
    "description": "Template per certificati di approvazione SAL e autorizzazione alla fatturazione emessi da enti PA nell'ambito di contratti esecutivi, accordi quadro e interventi PNRR",
    "extractionSchema": {
      "fields": [
        {
          "name": "registroClassifica",
          "type": "string",
          "format": "UFFICIO/CODICE/ANNO/NUMERO",
          "required": true,
          "description": "Numero di registro e classificazione del documento (es. UMPNRR/F.7.b.h/2025/11)"
        },
        {
          "name": "dataDocumento",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di emissione del certificato di pagamento/SAL"
        },
        {
          "name": "oggetto",
          "type": "string",
          "required": true,
          "description": "Oggetto completo del documento come riportato nell'intestazione"
        },
        {
          "name": "periodoRiferimento",
          "type": "string",
          "format": "MESE ANNO",
          "required": true,
          "description": "Periodo di riferimento delle attività SAL (es. novembre 2025)"
        },
        {
          "name": "modalitaTrasmissione",
          "type": "string",
          "required": false,
          "description": "Modalità di trasmissione del documento (es. PEC, email)"
        },
        {
          "name": "destinatario.ragioneSociale",
          "type": "string",
          "required": true,
          "description": "Denominazione del destinatario principale (RTI o singolo fornitore)"
        },
        {
          "name": "destinatario.tipo",
          "type": "string",
          "format": "RTI|IMPRESA|CONSORZIO",
          "required": false,
          "description": "Tipo di soggetto destinatario: RTI, singola impresa, consorzio"
        },
        {
          "name": "destinatario.componentiRTI",
          "type": "array",
          "required": false,
          "description": "Lista delle imprese componenti il Raggruppamento Temporaneo di Imprese (RTI)"
        },
        {
          "name": "destinatario.pecDestinatario",
          "type": "string",
          "format": "email PEC",
          "required": false,
          "description": "Indirizzo PEC del destinatario principale"
        },
        {
          "name": "conoscenza",
          "type": "array",
          "required": false,
          "description": "Lista dei destinatari in conoscenza con nome, ruolo e contatto"
        },
        {
          "name": "conoscenza.ruolo",
          "type": "string",
          "required": false,
          "description": "Ruolo istituzionale del destinatario in conoscenza (es. RUP, Responsabile Monitoraggio)"
        },
        {
          "name": "conoscenza.nominativo",
          "type": "string",
          "required": false,
          "description": "Nome e cognome del destinatario in conoscenza"
        },
        {
          "name": "conoscenza.email",
          "type": "string",
          "required": false,
          "description": "Indirizzo email o PEC del destinatario in conoscenza"
        },
        {
          "name": "contratto.descrizione",
          "type": "string",
          "required": true,
          "description": "Descrizione dell'accordo quadro o contratto esecutivo di riferimento"
        },
        {
          "name": "contratto.lotto",
          "type": "string",
          "required": false,
          "description": "Numero o identificativo del lotto contrattuale (es. LOTTO 1)"
        },
        {
          "name": "contratto.cig",
          "type": "string",
          "format": "10 caratteri alfanumerici",
          "required": true,
          "description": "Codice Identificativo Gara (CIG)"
        },
        {
          "name": "contratto.cup",
          "type": "string",
          "format": "15 caratteri alfanumerici",
          "required": true,
          "description": "Codice Unico di Progetto (CUP)"
        },
        {
          "name": "contratto.tipologia",
          "type": "string",
          "required": false,
          "description": "Tipologia contrattuale (es. Accordo Quadro, Contratto Esecutivo)"
        },
        {
          "name": "contratto.riferimentoPNRR",
          "type": "boolean",
          "required": false,
          "description": "Indica se il contratto è nell'ambito di interventi PNRR"
        },
        {
          "name": "salDocumentazione.dataTrasmissione",
          "type": "date",
          "format": "YYYY-MM-DD",
          "required": true,
          "description": "Data di trasmissione della documentazione SAL da parte del fornitore"
        },
        {
          "name": "salDocumentazione.protocolloRicezione",
          "type": "string",
          "format": "NUMERO-GG/MM/YYYY-UFFICIO-TIPO-FLUSSO",
          "required": true,
          "description": "Numero di protocollo con cui è stata registrata la documentazione SAL ricevuta"
        },
        {
          "name": "salDocumentazione.modalitaRicezione",
          "type": "string",
          "required": false,
          "description": "Modalità con cui è stata ricevuta la documentazione SAL (es. PEC)"
        },
        {
          "name": "esitoCertificazione.approvazione",
          "type": "boolean",
          "required": true,
          "description": "Indica se la documentazione SAL è approvata (true = approvata)"
        },
        {
          "name": "esitoCertificazione.coerenzaAttivita",
          "type": "boolean",
          "required": false,
          "description": "Esito della verifica di coerenza delle attività svolte rispetto all'oggetto del contratto"
        },
        {
          "name": "esitoCertificazione.congruitaGiornate",
          "type": "boolean",
          "required": false,
          "description": "Esito della verifica di congruità delle giornate erogate rispetto alla pianificazione PLO"
        },
        {
          "name": "esitoCertificazione.riferimentoPLO",
          "type": "boolean",
          "required": false,
          "description": "Indica se la verifica fa riferimento al Piano di Lavoro e Obiettivi (PLO)"
        },
        {
          "name": "autorizzazioneFattura.autorizzata",
          "type": "boolean",
          "required": true,
          "description": "Indica se è autorizzata l'emissione della fattura"
        },
        {
          "name": "autorizzazioneFattura.importoTotaleNetto",
          "type": "number",
          "required": true,
          "description": "Importo totale autorizzato alla fatturazione al netto di IVA, in EUR"
        },
        {
          "name": "autorizzazioneFattura.valuta",
          "type": "string",
          "format": "EUR",
          "required": false,
          "description": "Valuta dell'importo autorizzato"
        },
        {
          "name": "lineeAttivita",
          "type": "array",
          "required": true,
          "description": "Tabella riepilogativa delle linee di attività/filoni progettuali con relativi importi"
        },
        {
          "name": "lineeAttivita.nomeLinea",
          "type": "string",
          "required": true,
          "description": "Denominazione della linea di attività o filone progettuale"
        },
        {
          "name": "lineeAttivita.importoComplessivo",
          "type": "number",
          "required": false,
          "description": "Importo complessivo previsto per la linea di attività, in EUR"
        },
        {
          "name": "lineeAttivita.importoGiaAutorizzato",
          "type": "number",
          "required": false,
          "description": "Importo già autorizzato in precedenza per la linea di attività, in EUR"
        },
        {
          "name": "lineeAttivita.importoMaturatoPeriodo",
          "type": "number",
          "required": false,
          "description": "Importo maturato nel periodo di riferimento per la linea di attività, in EUR"
        },
        {
          "name": "lineeAttivita.importoResiduo",
          "type": "number",
          "required": false,
          "description": "Importo residuo sul PLO per la linea di attività, in EUR"
        },
        {
          "name": "lineeAttivita.dettaglioAutorizzazioneCorrente",
          "type": "object",
          "required": false,
          "description": "Dettaglio dell'autorizzazione corrente alla fatturazione per la linea (fino a 4 colonne)"
        },
        {
          "name": "enteEmittente.denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione dell'ente o dipartimento emittente il certificato"
        },
        {
          "name": "enteEmittente.dipartimento",
          "type": "string",
          "required": false,
          "description": "Dipartimento di appartenenza dell'ufficio emittente"
        },
        {
          "name": "enteEmittente.unitaMissione",
          "type": "string",
          "required": false,
          "description": "Unità di Missione di riferimento (es. UMPNRR)"
        },
        {
          "name": "enteEmittente.ufficio",
          "type": "string",
          "required": true,
          "description": "Ufficio specifico emittente (es. Ufficio 3 - Sistema informativo sanitario nazionale)"
        },
        {
          "name": "firmatario.ruolo",
          "type": "string",
          "required": true,
          "description": "Ruolo istituzionale del firmatario (es. Direttore dell'Ufficio 3 e DEC)"
        },
        {
          "name": "firmatario.nominativo",
          "type": "string",
          "required": true,
          "description": "Nome e cognome del firmatario del certificato"
        },
        {
          "name": "firmatario.qualifica",
          "type": "string",
          "required": false,
          "description": "Qualifica del firmatario (es. Dott., Dott.ssa)"
        },
        {
          "name": "rup.nominativo",
          "type": "string",
          "required": false,
          "description": "Nome e cognome del Responsabile Unico del Procedimento (RUP)"
        },
        {
          "name": "rup.ufficio",
          "type": "string",
          "required": false,
          "description": "Ufficio di appartenenza del RUP"
        },
        {
          "name": "dec.nominativo",
          "type": "string",
          "required": false,
          "description": "Nome e cognome del Direttore dell'Esecuzione del Contratto (DEC)"
        },
        {
          "name": "dec.coincideConFirmatario",
          "type": "boolean",
          "required": false,
          "description": "Indica se il DEC coincide con il firmatario del documento"
        },
        {
          "name": "riferimentiNormativi",
          "type": "array",
          "required": false,
          "description": "Lista di riferimenti normativi, programmatici o contrattuali citati nel documento"
        },
        {
          "name": "previsioneDiSpesa.verificata",
          "type": "boolean",
          "required": false,
          "description": "Indica se è stata verificata la previsione di spesa prima dell'autorizzazione"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "contratto.cig",
        "message": "Il Codice Identificativo Gara (CIG) è obbligatorio per ogni certificato SAL",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "contratto.cup",
        "message": "Il Codice Unico di Progetto (CUP) è obbligatorio per ogni certificato SAL",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "autorizzazioneFattura.importoTotaleNetto",
        "message": "L'importo totale autorizzato alla fatturazione è obbligatorio",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "contratto.cig",
        "format": "^[A-Z0-9]{10}$",
        "message": "Il CIG deve essere composto da 10 caratteri alfanumerici",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "contratto.cup",
        "format": "^[A-Z0-9]{15}$",
        "message": "Il CUP deve essere composto da 15 caratteri alfanumerici",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "registroClassifica",
        "message": "Il registro-classifica deve seguire il formato UFFICIO/CODICE/ANNO/NUMERO",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "autorizzazioneFattura.importoTotaleNetto",
        "message": "L'importo totale autorizzato deve essere uguale alla somma degli importi maturati nel periodo per tutte le linee di attività",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "lineeAttivita.importoResiduo",
        "message": "L'importo residuo per ciascuna linea deve essere uguale a importoComplessivo meno importoGiaAutorizzato meno importoMaturatoPeriodo",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "salDocumentazione.protocolloRicezione",
        "message": "La data nel protocollo di ricezione SAL deve essere successiva o uguale alla data di trasmissione SAL e precedente la data del documento",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "esitoCertificazione.approvazione",
        "message": "Se l'approvazione SAL è false, l'autorizzazione alla fattura non può essere true",
        "severity": "error"
      },
      {
        "type": "consistency",
        "field": "dec.coincideConFirmatario",
        "message": "Se il DEC coincide con il firmatario, il campo dec.nominativo deve corrispondere a firmatario.nominativo",
        "severity": "warning"
      },
      {
        "type": "range_check",
        "field": "autorizzazioneFattura.importoTotaleNetto",
        "message": "L'importo totale netto autorizzato deve essere maggiore di zero",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "contratto.riferimentoPNRR",
        "message": "Se riferimentoPNRR è true, deve essere presente almeno un CUP e un riferimento all'unità di missione PNRR",
        "severity": "warning"
      }
    ],
    "promptTemplate": "Sei un esperto di documenti della Pubblica Amministrazione italiana specializzato in contratti ICT e PNRR. Analizza il seguente Certificato di Pagamento / SAL (Stato Avanzamento Lavori) ed estrai in formato JSON strutturato tutti i campi indicati.\n\nCAMPI DA ESTRARRE:\n1. registroClassifica: numero registro e classificazione del documento\n2. dataDocumento: data di emissione del certificato\n3. oggetto: oggetto completo del documento\n4. periodoRiferimento: mese e anno di riferimento delle attività SAL\n5. modalitaTrasmissione: modalità di trasmissione (PEC, email, ecc.)\n6. destinatario.ragioneSociale: denominazione del destinatario (RTI o fornitore)\n7. destinatario.tipo: tipo soggetto (RTI, IMPRESA, CONSORZIO)\n8. destinatario.componentiRTI: lista imprese del RTI se applicabile\n9. destinatario.pecDestinatario: indirizzo PEC del destinatario\n10. conoscenza: lista destinatari in conoscenza con ruolo, nominativo ed email\n11. contratto.descrizione: descrizione dell'accordo quadro o contratto\n12. contratto.lotto: numero del lotto contrattuale\n13. contratto.cig: Codice Identificativo Gara (CIG)\n14. contratto.cup: Codice Unico di Progetto (CUP)\n15. contratto.tipologia: tipologia contrattuale\n16. contratto.riferimentoPNRR: true se contratto PNRR\n17. salDocumentazione.dataTrasmissione: data trasmissione documentazione SAL\n18. salDocumentazione.protocolloRicezione: numero protocollo ricezione SAL\n19. salDocumentazione.modalitaRicezione: modalità ricezione SAL\n20. esitoCertificazione.approvazione: true se SAL approvato\n21. esitoCertificazione.coerenzaAttivita: true se attività coerenti con contratto\n22. esitoCertificazione.congruitaGiornate: true se giornate congrue rispetto a PLO\n23. esitoCertificazione.riferimentoPLO: true se riferimento a Piano di Lavoro e Obiettivi\n24. autorizzazioneFattura.autorizzata: true se fattura autorizzata\n25. autorizzazioneFattura.importoTotaleNetto: importo totale netto autorizzato in EUR (numero)\n26. autorizzazioneFattura.valuta: valuta (default EUR)\n27. lineeAttivita: array con per ciascuna linea: nomeLinea, importoComplessivo, importoGiaAutorizzato, importoMaturatoPeriodo, importoResiduo, dettaglioAutorizzazioneCorrente\n28. enteEmittente.denominazione: denominazione ente emittente\n29. enteEmittente.dipartimento: dipartimento emittente\n30. enteEmittente.unitaMissione: unità di missione (es. UMPNRR)\n31. enteEmittente.ufficio: ufficio specifico emittente\n32. firmatario.ruolo: ruolo istituzionale del firmatario\n33. firmatario.nominativo: nome e cognome del firmatario\n34. firmatario.qualifica: qualifica del firmatario\n35. rup.nominativo: nome e cognome del RUP\n36. rup.ufficio: ufficio del RUP\n37. dec.nominativo: nome e cognome del DEC\n38. dec.coincideConFirmatario: true se DEC e firmatario coincidono\n39. riferimentiNormativi: array di riferimenti normativi citati\n40. previsioneDiSpesa.verificata: true se previsione di spesa verificata\n\nREGOLE DI ESTRAZIONE:\n- Estrai i valori numerici come numeri (non stringhe)\n- Le date devono essere nel formato YYYY-MM-DD\n- Se un campo non è presente nel documento, imposta il valore a null\n- Per le linee di attività, estrai tutte le righe della tabella riepilogativa\n- Il CIG e il CUP devono essere estratti esattamente come riportati nel documento\n- Identifica il DEC dal ruolo indicato in calce alla firma\n\nDOCUMENTO DA ANALIZZARE:\n{{documentText}}",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  },
  {
    "name": "Visura Camerale CCIAA",
    "category": "visura_camerale",
    "description": "Template per l'estrazione di dati da visure camerali emesse dal Registro delle Imprese / CCIAA",
    "extractionSchema": {
      "fields": [
        {
          "name": "dataEstrazione",
          "type": "date",
          "format": "DD/MM/YYYY HH:mm",
          "required": true,
          "description": "Data e ora di estrazione della visura dal sistema"
        },
        {
          "name": "codFonte",
          "type": "string",
          "required": true,
          "description": "Codice identificativo della fonte (es. RI per Registro Imprese)"
        },
        {
          "name": "fonte",
          "type": "string",
          "required": true,
          "description": "Descrizione estesa della fonte (es. Registro Imprese)"
        },
        {
          "name": "tipoSoggetto",
          "type": "string",
          "required": true,
          "description": "Codice tipo soggetto (es. I per sede dell'impresa)"
        },
        {
          "name": "descrizioneTipoSoggetto",
          "type": "string",
          "required": true,
          "description": "Descrizione estesa del tipo soggetto (es. Sede dell'impresa)"
        },
        {
          "name": "tipoImpresa",
          "type": "string",
          "required": true,
          "description": "Codice tipo impresa (es. SC per Società di Capitale)"
        },
        {
          "name": "descrizioneTipoImpresa",
          "type": "string",
          "required": true,
          "description": "Descrizione estesa del tipo impresa (es. Societa' di capitale)"
        },
        {
          "name": "statoImpresa",
          "type": "string",
          "required": false,
          "description": "Stato corrente dell'impresa (es. attiva, cessata, sospesa)"
        },
        {
          "name": "statoDitta",
          "type": "string",
          "required": false,
          "description": "Stato della ditta nel registro"
        },
        {
          "name": "dataIscrizioneRI",
          "type": "date",
          "format": "DD-MM-YYYY",
          "required": true,
          "description": "Data di iscrizione al Registro delle Imprese"
        },
        {
          "name": "dataIscrizioneREA",
          "type": "date",
          "format": "DD-MM-YYYY",
          "required": false,
          "description": "Data di iscrizione al Repertorio Economico Amministrativo"
        },
        {
          "name": "dataAttoCostituzionale",
          "type": "date",
          "format": "DD-MM-YYYY",
          "required": false,
          "description": "Data dell'atto costituzionale dell'impresa"
        },
        {
          "name": "dataCostituzionale",
          "type": "date",
          "format": "DD-MM-YYYY",
          "required": false,
          "description": "Data di costituzione effettiva dell'impresa"
        },
        {
          "name": "dataCancellazione",
          "type": "date",
          "format": "DD-MM-YYYY",
          "required": false,
          "description": "Data di cancellazione dal registro, se applicabile"
        },
        {
          "name": "dataCessazione",
          "type": "date",
          "format": "DD-MM-YYYY",
          "required": false,
          "description": "Data di cessazione dell'attività, se applicabile"
        },
        {
          "name": "codCausaleCessazione",
          "type": "string",
          "required": false,
          "description": "Codice causale della cessazione dell'impresa"
        },
        {
          "name": "causaleCessazione",
          "type": "string",
          "required": false,
          "description": "Descrizione della causale di cessazione"
        },
        {
          "name": "denominazione",
          "type": "string",
          "required": true,
          "description": "Denominazione completa e ufficiale dell'impresa inclusa eventuale abbreviazione"
        },
        {
          "name": "codiceFiscale",
          "type": "string",
          "format": "^[0-9]{11}$",
          "required": true,
          "description": "Codice fiscale dell'impresa (11 cifre per persone giuridiche)"
        },
        {
          "name": "partitaIva",
          "type": "string",
          "format": "^[0-9]{11}$",
          "required": true,
          "description": "Partita IVA dell'impresa (11 cifre)"
        },
        {
          "name": "codCciaa",
          "type": "string",
          "format": "^[A-Z]{2}$",
          "required": true,
          "description": "Codice della Camera di Commercio competente (sigla provincia)"
        },
        {
          "name": "numeroREA",
          "type": "string",
          "required": true,
          "description": "Numero REA (Repertorio Economico Amministrativo) assegnato dalla CCIAA"
        },
        {
          "name": "numeroRD",
          "type": "string",
          "required": false,
          "description": "Numero RD (Registro Ditte), se presente"
        },
        {
          "name": "indirizzoPostaCertificata",
          "type": "string",
          "format": "^[^@]+@[^@]+\\.[^@]+$",
          "required": false,
          "description": "Indirizzo PEC (Posta Elettronica Certificata) dell'impresa"
        },
        {
          "name": "procedureConcorsuali",
          "type": "array",
          "required": false,
          "description": "Lista delle procedure concorsuali attive o storiche a carico dell'impresa"
        },
        {
          "name": "tipoProceduraConcorsuale",
          "type": "string",
          "required": false,
          "description": "Tipo specifico di procedura concorsuale (es. fallimento, concordato)"
        },
        {
          "name": "formaGiuridica.codice",
          "type": "string",
          "required": true,
          "description": "Codice della forma giuridica dell'impresa (es. SP per Società per Azioni)"
        },
        {
          "name": "formaGiuridica.descrizione",
          "type": "string",
          "required": true,
          "description": "Descrizione estesa della forma giuridica (es. SOCIETA' PER AZIONI)"
        },
        {
          "name": "sede.codComune",
          "type": "string",
          "required": true,
          "description": "Codice ISTAT del comune della sede legale"
        },
        {
          "name": "sede.comune",
          "type": "string",
          "required": true,
          "description": "Nome del comune della sede legale"
        },
        {
          "name": "sede.provincia",
          "type": "string",
          "format": "^[A-Z]{2}$",
          "required": true,
          "description": "Sigla della provincia della sede legale"
        },
        {
          "name": "sede.codToponimo",
          "type": "string",
          "required": false,
          "description": "Codice del tipo di toponimo (es. VIA, PIAZZA, CORSO)"
        },
        {
          "name": "sede.toponimo",
          "type": "string",
          "required": false,
          "description": "Tipo di via (es. VIA, PIAZZA, VIALE)"
        },
        {
          "name": "sede.via",
          "type": "string",
          "required": true,
          "description": "Nome della via della sede legale"
        },
        {
          "name": "sede.numeroCivico",
          "type": "string",
          "required": true,
          "description": "Numero civico della sede legale"
        },
        {
          "name": "sede.cap",
          "type": "string",
          "format": "^[0-9]{5}$",
          "required": true,
          "description": "Codice di Avviamento Postale della sede legale"
        },
        {
          "name": "sede.codStato",
          "type": "string",
          "required": false,
          "description": "Codice dello stato estero (valorizzato solo per sedi estere)"
        },
        {
          "name": "sede.stato",
          "type": "string",
          "required": false,
          "description": "Nome dello stato estero (valorizzato solo per sedi estere)"
        },
        {
          "name": "sede.frazione",
          "type": "string",
          "required": false,
          "description": "Frazione o località della sede legale"
        },
        {
          "name": "sede.altreIndicazioni",
          "type": "string",
          "required": false,
          "description": "Ulteriori indicazioni sull'indirizzo della sede legale"
        },
        {
          "name": "sede.codStradario",
          "type": "string",
          "required": false,
          "description": "Codice stradario del comune per la via della sede"
        },
        {
          "name": "sede.codZona",
          "type": "string",
          "required": false,
          "description": "Codice zona urbanistica della sede legale"
        },
        {
          "name": "sede.sedePressoTerzi",
          "type": "boolean",
          "required": false,
          "description": "Flag che indica se la sede è presso terzi"
        }
      ]
    },
    "validationRules": [
      {
        "type": "required_field",
        "field": "denominazione",
        "message": "La denominazione dell'impresa è obbligatoria",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "codiceFiscale",
        "message": "Il codice fiscale dell'impresa è obbligatorio",
        "severity": "error"
      },
      {
        "type": "required_field",
        "field": "numeroREA",
        "message": "Il numero REA è obbligatorio per ogni visura camerale",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "codiceFiscale",
        "message": "Il codice fiscale deve essere composto da esattamente 11 cifre numeriche",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "partitaIva",
        "message": "La partita IVA deve essere composta da esattamente 11 cifre numeriche",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "codiceFiscale",
        "message": "Per le società di capitali il codice fiscale e la partita IVA devono coincidere",
        "severity": "warning"
      },
      {
        "type": "format_check",
        "field": "sede.cap",
        "message": "Il CAP deve essere composto da esattamente 5 cifre numeriche",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "sede.provincia",
        "message": "La provincia deve essere una sigla di 2 lettere maiuscole",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "sede.provincia",
        "message": "La provincia della sede deve essere coerente con il codice CCIAA (codCciaa)",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "dataCessazione",
        "message": "Se dataCessazione è valorizzata, deve essere presente anche causaleCessazione",
        "severity": "error"
      },
      {
        "type": "cross_reference",
        "field": "dataIscrizioneRI",
        "message": "La data di iscrizione al RI non può essere antecedente alla data dell'atto costituzionale",
        "severity": "error"
      },
      {
        "type": "range_check",
        "field": "dataIscrizioneRI",
        "message": "La data di iscrizione al RI non può essere successiva alla data di estrazione della visura",
        "severity": "error"
      },
      {
        "type": "format_check",
        "field": "indirizzoPostaCertificata",
        "message": "L'indirizzo PEC deve avere un formato email valido",
        "severity": "warning"
      },
      {
        "type": "consistency",
        "field": "dataCancellazione",
        "message": "Se dataCancellazione è valorizzata, lo statoImpresa dovrebbe indicare cessazione o cancellazione",
        "severity": "warning"
      },
      {
        "type": "cross_reference",
        "field": "formaGiuridica.codice",
        "message": "Il codice forma giuridica deve essere coerente con la descrizione tipo impresa (es. SC implica SP, SRL, ecc.)",
        "severity": "warning"
      }
    ],
    "promptTemplate": "Sei un esperto di documenti camerali italiani. Analizza la seguente visura camerale emessa dal Registro delle Imprese (CCIAA) ed estrai in modo preciso tutti i campi strutturati elencati di seguito.\n\nCAMPI DA ESTRARRE:\n- dataEstrazione: data e ora di estrazione della visura\n- codFonte: codice fonte (es. RI)\n- fonte: descrizione fonte\n- tipoSoggetto: codice tipo soggetto\n- descrizioneTipoSoggetto: descrizione tipo soggetto\n- tipoImpresa: codice tipo impresa\n- descrizioneTipoImpresa: descrizione tipo impresa\n- statoImpresa: stato corrente dell'impresa\n- statoDitta: stato della ditta\n- dataIscrizioneRI: data iscrizione Registro Imprese (formato DD-MM-YYYY)\n- dataIscrizioneREA: data iscrizione REA (formato DD-MM-YYYY)\n- dataAttoCostituzionale: data atto costituzionale (formato DD-MM-YYYY)\n- dataCostituzionale: data costituzione\n- dataCancellazione: data cancellazione\n- dataCessazione: data cessazione\n- codCausaleCessazione: codice causale cessazione\n- causaleCessazione: descrizione causale cessazione\n- denominazione: denominazione completa dell'impresa\n- codiceFiscale: codice fiscale (11 cifre)\n- partitaIva: partita IVA (11 cifre)\n- codCciaa: codice CCIAA (sigla provincia)\n- numeroREA: numero REA\n- numeroRD: numero RD\n- indirizzoPostaCertificata: indirizzo PEC\n- procedureConcorsuali: lista procedure concorsuali\n- tipoProceduraConcorsuale: tipo procedura concorsuale\n- formaGiuridica.codice: codice forma giuridica\n- formaGiuridica.descrizione: descrizione forma giuridica\n- sede.codComune: codice ISTAT comune\n- sede.comune: nome comune\n- sede.provincia: sigla provincia\n- sede.codToponimo: codice tipo via\n- sede.toponimo: tipo via\n- sede.via: nome via\n- sede.numeroCivico: numero civico\n- sede.cap: CAP (5 cifre)\n- sede.codStato: codice stato estero\n- sede.stato: nome stato estero\n- sede.frazione: frazione/località\n- sede.altreIndicazioni: altre indicazioni indirizzo\n- sede.codStradario: codice stradario\n- sede.codZona: codice zona\n- sede.sedePressoTerzi: sede presso terzi (true/false)\n\nISTRUZIONI:\n1. Restituisci i dati in formato JSON strutturato.\n2. Per i campi non presenti o non valorizzati nel documento, usa null.\n3. Le date devono essere nel formato ISO 8601 (YYYY-MM-DD).\n4. I valori booleani devono essere true o false.\n5. Non inventare dati non presenti nel documento.\n\nDOCUMENTO DA ANALIZZARE:\n{{documentText}}",
    "businessRules": null,
    "isAutoGenerated": true,
    "isActive": true,
    "extractionStrategy": "AUTO"
  }
];
