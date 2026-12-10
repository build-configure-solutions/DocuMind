# DocuMind AI - Enterprise API Integration Manual

Benvenuto nel manuale di integrazione delle API Enterprise di DocuMind AI. Questo documento è rivolto a sviluppatori e data engineer che necessitano di integrare DocuMind AI con applicazioni di terze parti (es. SAS Viya, sistemi di BI, ERP) per estrarre e consumare i dati strutturati (JSON) elaborati dalla piattaforma.

## Panoramica

Le Enterprise API espongono un'interfaccia **Read-Only** progettata per l'estrazione sicura e massiva dei dati dei documenti. Le chiamate alle API Enterprise sono protette tramite **API Key** legate a Service Account (utenti virtuali) e sono assoggettate al tracciamento negli **Audit Logs** del sistema.

- **Base URL**: `https://<il-tuo-dominio-documind>/api/v1/enterprise` (es. `http://localhost:3001/api/v1/enterprise`)
- **Rate Limit**: Massimo 100 richieste per minuto per ogni singola API Key (o indirizzo IP).
- **Formato Risposte**: Le risposte sono restituite in formato `application/json`.

---

## 1. Autenticazione e Accesso

L'accesso alle Enterprise API richiede l'uso di una API Key valida e l'indicazione del tenant a cui si sta accedendo, poiché DocuMind AI adotta un'architettura Multi-Tenant.

### Generazione di una API Key
Le API Key devono essere generate da un Amministratore (ruolo `ADMIN`) attraverso la Web UI di DocuMind:
1. Accedi a DocuMind AI.
2. Naviga in **Impostazioni**.
3. Scorri fino alla sezione **API Keys & Service Accounts**.
4. Clicca su **Nuova API Key**, inserisci un nome descrittivo (es. "Integrazione SAS Viya") e conferma.
5. Copia e conserva in modo sicuro la stringa `dm_live_...` mostrata a schermo. **Non sarà più possibile visualizzarla in seguito.**

### Intestazioni (Headers) Richieste
Tutte le richieste agli endpoint `/api/v1/enterprise/*` devono includere i seguenti HTTP headers:

| Header | Descrizione | Obbligatorio |
|--------|-------------|--------------|
| `x-api-key` | La API Key generata (es. `dm_live_xyz...`) | **Sì** |
| `x-tenant-slug` | L'identificativo del Tenant di riferimento (es. `mase`, `mds`, ecc.) | **Sì** |

Esempio in cURL:
```bash
curl -H "x-api-key: dm_live_example12345" \
     -H "x-tenant-slug: mase" \
     http://localhost:3001/api/v1/enterprise/documents
```

---

## 2. Endpoint Disponibili

### 2.1 Ricerca e Filtraggio Documenti
Ritorna la lista dei documenti presenti a sistema, permettendo di ottenere gli identificativi necessari per l'estrazione dati successiva.

- **Endpoint**: `GET /documents`
- **Descrizione**: Interroga il catalogo per estrarre la lista dei documenti disponibili. Di default, restituisce solo i documenti con stato `APPROVED`.

#### Query Parameters Supportati
| Parametro | Tipo | Default | Descrizione |
|-----------|------|---------|-------------|
| `status` | String | `APPROVED` | Filtra per stato del documento (es. `APPROVED`, `REVIEW`, `EVALUATION`). |
| `dateFrom` | Date | - | Limite inferiore di data creazione (es. `2024-01-01T00:00:00Z`). |
| `dateTo` | Date | - | Limite superiore di data creazione (es. `2024-12-31T23:59:59Z`). |
| `templateId` | String | - | Filtra i documenti processati usando uno specifico Template (UUID). |
| `limit` | Integer | `100` | Numero massimo di risultati restituiti. |
| `offset` | Integer | `0` | Offset per la paginazione. |

#### Esempio di Risposta
```json
{
  "count": 2,
  "limit": 100,
  "offset": 0,
  "items": [
    {
      "id": "e4414c54-4a41-45bd-8ffc-18a8b1abf83c",
      "filename": "Fattura_001.pdf",
      "status": "APPROVED",
      "reviewedAt": "2024-05-02T10:15:00.000Z",
      "templateId": "t1-template-fatture",
      "createdAt": "2024-05-01T08:00:00.000Z"
    },
    {
      "id": "a1414c54-4a41-45bd-8ffc-18a8b1abf99a",
      "filename": "Contratto_A.pdf",
      "status": "APPROVED",
      "reviewedAt": "2024-05-03T09:20:00.000Z",
      "templateId": "t2-template-contratti",
      "createdAt": "2024-05-02T11:00:00.000Z"
    }
  ]
}
```

---

### 2.2 Estrazione Dati - Singolo Documento
Restituisce il payload JSON elaborato dall'Intelligenza Artificiale (campi estratti e strutturati) per uno specifico documento.

- **Endpoint**: `GET /documents/:id/extracted-data`
- **Descrizione**: Utilizza questo endpoint per ottenere i dati strutturati di un singolo documento. Genera un evento `EXPORT_DATA` nell'Audit Log.

#### Path Parameters
| Parametro | Tipo | Descrizione |
|-----------|------|-------------|
| `id` | String | L'UUID del documento (ottenuto dall'endpoint di Ricerca). |

#### Esempio di Risposta
La risposta è un oggetto JSON in formato libero dipendente dal template utilizzato (Dynamic Schema).
```json
{
  "RagioneSociale": "Acme Corp SpA",
  "PartitaIVA": "IT12345678901",
  "TotaleFattura": 1500.50,
  "DataEmissione": "2024-05-01"
}
```

---

### 2.3 Estrazione Dati Massiva (Bulk Extract)
Endpoint ottimizzato per processi di Ingestion o Data Warehousing (come SAS Viya). Permette di recuperare i dati estratti di molteplici documenti con una sola chiamata di rete, evitando colli di bottiglia e latenze applicative.

- **Endpoint**: `POST /documents/bulk-extract`
- **Descrizione**: Interroga simultaneamente i dati estratti di una lista di documenti forniti. Limite massimo 500 ID per richiesta. Genera un log di tipo `EXPORT_DATA` massivo.

#### Body della Richiesta (JSON)
Devi inviare un array con gli identificativi dei documenti da interrogare all'interno del campo `ids`.
```json
{
  "ids": [
    "e4414c54-4a41-45bd-8ffc-18a8b1abf83c",
    "a1414c54-4a41-45bd-8ffc-18a8b1abf99a"
  ]
}
```

#### Esempio di Risposta
Per agevolare le operazioni di Unnesting o correlazione (JOIN) sui sistemi di Analytics, il backend inietta all'interno di ogni risultato JSON due campi di sistema: `_documentId` e `_templateId`.

```json
[
  {
    "_documentId": "e4414c54-4a41-45bd-8ffc-18a8b1abf83c",
    "_templateId": "t1-template-fatture",
    "RagioneSociale": "Acme Corp SpA",
    "PartitaIVA": "IT12345678901",
    "TotaleFattura": 1500.50
  },
  {
    "_documentId": "a1414c54-4a41-45bd-8ffc-18a8b1abf99a",
    "_templateId": "t2-template-contratti",
    "TipoContratto": "Locazione",
    "DurataMesi": 24
  }
]
```

---

## Esempio Pratico: Integrazione SAS Viya

In uno scenario in cui si intende interrogare regolarmente i nuovi dati all'interno di SAS Viya:

1. **Schedulazione / Cronjob**: SAS Viya esegue periodicamente un task (es. giornaliero).
2. **Ricerca Nuovi Documenti**: Esegue una `GET` su `/documents?status=APPROVED&dateFrom={ieri}` per ottenere gli identificativi dei documenti processati e validati nelle ultime 24 ore.
3. **Ingestion dei Dati (Bulk)**: Raccoglie l'array di ID ricevuti e chiama la `POST` su `/documents/bulk-extract`.
4. **Parsing e Storage**: I JSON restituiti in formato array vengono ingeriti e analizzati usando librerie come SAS JSON Engine, inserendo i dati finali nelle tabelle strutturate. Tutte le informazioni possono essere raggruppate grazie al campo `_templateId`.

## Gestione Errori

L'API restituirà un codice di stato HTTP per indicare l'esito:
- **`200 OK`**: Richiesta completata con successo.
- **`400 Bad Request`**: Parametri di input non validi (es. troppi ID forniti alla route bulk).
- **`401 Unauthorized`**: `x-api-key` mancante, errata, scaduta o revocata.
- **`404 Not Found`**: Il documento cercato non esiste (o si trova nel cestino / è eliminato definitivamente).
- **`429 Too Many Requests`**: Rate-limiting superato (attendi 1 minuto e riprova).
- **`500 Internal Server Error`**: Errore del server. Segnalalo all'amministratore e controlla i log del backend.
