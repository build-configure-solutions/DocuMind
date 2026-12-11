# DocuMind AI - Enterprise API Integration Manual

Benvenuto nel manuale di integrazione delle API Enterprise di DocuMind AI. Questo documento è rivolto a sviluppatori e data engineer che necessitano di integrare DocuMind AI con applicazioni di terze parti (es. SAS Viya, sistemi di BI, ERP) per estrarre e consumare i dati strutturati (JSON) elaborati dalla piattaforma.

## Panoramica

Le Enterprise API espongono un'interfaccia **Read-Only** progettata per l'estrazione sicura e massiva dei dati dei documenti. Le chiamate alle API Enterprise sono protette tramite **API Key** legate a Service Account (utenti virtuali) e sono assoggettate al tracciamento negli **Audit Logs** del sistema.

- **Base URL**: `https://<il-tuo-dominio-documind>/api/v1/enterprise` (es. `http://localhost:3011/api/v1/enterprise`)
- **Rate Limit**: Massimo 100 richieste per minuto per ogni singola API Key (o indirizzo IP).
- **Formato Risposte**: Le risposte sono restituite in formato `application/json`.
- **Swagger UI**: la documentazione interattiva è su `https://<il-tuo-dominio-documind>/api/docs`. In produzione (`NODE_ENV=production`) è riservata agli utenti con ruolo ADMIN; le chiamate alle Enterprise API da Swagger richiedono comunque la API Key.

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
     http://localhost:3011/api/v1/enterprise/documents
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
| `includeDeleted` | Boolean | `false` | Se `true`, include anche i documenti eliminati (soft delete), restituendo i campi `updatedAt` e `deletedAt`. |

#### Esempio di Risposta
```json
{
  "count": 2,
  "limit": 100,
  "offset": 0,
  "items": [
    {
      "id": "e4414c54-4a41-45bd-8ffc-18a8b1abf83c",
      "originalName": "Fattura_001.pdf",
      "status": "COMPLETED",
      "reviewStatus": "APPROVED",
      "reviewedAt": "2024-05-02T10:15:00.000Z",
      "templateId": "t1-template-fatture",
      "template": { "name": "Fatture Elettroniche" },
      "createdAt": "2024-05-01T08:00:00.000Z",
      "updatedAt": "2024-05-02T10:15:00.000Z",
      "deletedAt": null
    },
    {
      "id": "a1414c54-4a41-45bd-8ffc-18a8b1abf99a",
      "originalName": "Contratto_A.pdf",
      "status": "COMPLETED",
      "reviewStatus": "APPROVED",
      "reviewedAt": "2024-05-03T09:20:00.000Z",
      "templateId": "t2-template-contratti",
      "template": { "name": "Contratti di Locazione" },
      "createdAt": "2024-05-02T11:00:00.000Z",
      "updatedAt": "2024-05-03T09:20:00.000Z",
      "deletedAt": null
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

#### Query Parameters Supportati
| Parametro | Tipo | Default | Descrizione |
|-----------|------|---------|-------------|
| `includeDeleted` | Boolean | `false` | Se `true`, restituisce i dati anche se il documento è stato eliminato. |

#### Esempio di Risposta
La risposta è un oggetto JSON che estende il payload estratto con i metadati del documento.
```json
{
  "_documentId": "e4414c54-4a41-45bd-8ffc-18a8b1abf83c",
  "_filename": "Fattura_001.pdf",
  "_templateName": "Fatture Elettroniche",
  "_updatedAt": "2024-05-02T10:15:00.000Z",
  "_deletedAt": null,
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
  ],
  "includeDeleted": false
}
```

#### Esempio di Risposta
Per agevolare le operazioni di Unnesting o correlazione (JOIN) sui sistemi di Analytics, il backend inietta all'interno di ogni risultato JSON i campi di sistema: `_documentId`, `_filename`, `_templateId`, `_templateName`, `_updatedAt` e `_deletedAt`.

```json
[
  {
    "_documentId": "e4414c54-4a41-45bd-8ffc-18a8b1abf83c",
    "_filename": "Fattura_001.pdf",
    "_templateId": "t1-template-fatture",
    "_templateName": "Fatture Elettroniche",
    "_updatedAt": "2024-05-02T10:15:00.000Z",
    "_deletedAt": null,
    "RagioneSociale": "Acme Corp SpA",
    "PartitaIVA": "IT12345678901",
    "TotaleFattura": 1500.50
  },
  {
    "_documentId": "a1414c54-4a41-45bd-8ffc-18a8b1abf99a",
    "_filename": "Contratto_A.pdf",
    "_templateId": "t2-template-contratti",
    "_templateName": "Contratti di Locazione",
    "_updatedAt": "2024-05-03T09:20:00.000Z",
    "_deletedAt": null,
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

---

## Esempi cURL Pronti all'Uso

Di seguito alcuni comandi `curl` pronti per testare l'integrazione dal tuo terminale. Sostituisci `dm_live_xyz...` con la tua vera API Key e `mase` con il tenant di riferimento. Se l'app non è su `localhost`, modifica il base URL di conseguenza.

### 1. Ricerca Documenti (GET)
Ottieni gli ultimi 100 documenti approvati:

```bash
curl -X GET "http://localhost:3011/api/v1/enterprise/documents?status=APPROVED&limit=100" \
     -H "x-api-key: dm_live_xyz..." \
     -H "x-tenant-slug: mase"
```

Ottieni i documenti validati a partire da una certa data:

```bash
curl -X GET "http://localhost:3011/api/v1/enterprise/documents?status=APPROVED&dateFrom=2024-05-01T00:00:00Z" \
     -H "x-api-key: dm_live_xyz..." \
     -H "x-tenant-slug: mase"
```

### 2. Estrazione Singola (GET)
Sostituisci `{document_id}` con l'ID restituito dallo step precedente.

```bash
curl -X GET "http://localhost:3011/api/v1/enterprise/documents/{document_id}/extracted-data" \
     -H "x-api-key: dm_live_xyz..." \
     -H "x-tenant-slug: mase"
```

### 3. Estrazione Massiva (POST)
Testa la route bulk per recuperare i campi estratti di più documenti assieme.

```bash
curl -X POST "http://localhost:3011/api/v1/enterprise/documents/bulk-extract" \
     -H "x-api-key: dm_live_xyz..." \
     -H "x-tenant-slug: miur" \
     -H "Content-Type: application/json" \
     -d "@data.json"
	 
Creazione del file "Data.json" 
{
  "ids": [
    "7d22a8a3-7b4c-42e1-98b9-eb666c2f6474",
    "20696ef7-d1bb-48dd-b8a4-4e2907a9a42f"
  ]
}
```
