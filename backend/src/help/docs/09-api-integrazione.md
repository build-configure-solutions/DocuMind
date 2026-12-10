---
id: api-integrazione
title: API per integrazioni esterne
section: Architettura
order: 9
keywords: API, integrazione, enterprise, API key, M2M, machine-to-machine, estrazione, bulk, JSON, SAS, ERP, header, autenticazione, endpoint, REST, documenti, extracted-data
---

# API per integrazioni esterne

DocuMind AI espone un set di endpoint REST dedicati alle integrazioni **machine-to-machine** (M2M), pensato per sistemi esterni come ERP, SAS Viya, software di contabilità, portali documentali o qualsiasi applicazione che abbia bisogno di consumare i dati estratti automaticamente.

Questi endpoint sono distinti dall'interfaccia utente e usano un meccanismo di autenticazione separato basato su **API Key**.

---

## Autenticazione tramite API Key

### Creazione della chiave

Solo gli utenti con ruolo **ADMIN** possono creare chiavi API dalla sezione **Impostazioni → API Keys**:

1. Clicca **Genera nuova API Key**
2. Assegna un nome descrittivo (es. "Integrazione SAS Viya Prod")
3. Copia e salva la chiave mostrata — **viene visualizzata una sola volta**

La chiave ha il formato:
```
dm_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

Il sistema salva solo l'**hash SHA-256** della chiave, non il valore in chiaro. Se la chiave viene smarrita, va rigenerata.

### Utilizzo negli header HTTP

Ogni chiamata all'API enterprise deve includere due header:

```http
x-api-key: dm_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
x-tenant-slug: comune-milano
```

- **`x-api-key`** — la chiave API generata in Impostazioni
- **`x-tenant-slug`** — il nome del tenant (lo stesso presente nell'URL dell'applicazione)

> Le chiamate senza `x-api-key` ricevono `401 Unauthorized`.
> Le chiavi revocate o scadute ricevono `401 Unauthorized` con messaggio esplicativo.

### Sicurezza

- Tutte le chiamate con API Key vengono registrate nel **log di audit** con action `API_KEY_QUERY` o `API_KEY_BULK_EXTRACT`
- La proprietà `lastUsedAt` della chiave viene aggiornata ad ogni utilizzo
- Le chiavi possono avere una **data di scadenza** opzionale, configurabile al momento della creazione

---

## Base URL

```
https://<hostname>/api/v1/enterprise
```

In sviluppo locale:
```
http://localhost:3001/api/v1/enterprise
```

---

## Endpoint disponibili

### GET /documents — Lista documenti elaborati

Restituisce la lista dei documenti con i metadati principali (senza i campi estratti).

**Query parameters:**

| Parametro | Tipo | Default | Descrizione |
|---|---|---|---|
| `status` | string | `APPROVED` | Filtra per stato di revisione: `APPROVED`, `REJECTED`, `UNDER_REVIEW`, `UNDER_EVALUATION` |
| `dateFrom` | ISO 8601 | — | Data di creazione minima (es. `2024-01-01T00:00:00Z`) |
| `dateTo` | ISO 8601 | — | Data di creazione massima |
| `templateId` | UUID | — | Filtra per template specifico |
| `limit` | number | `100` | Numero massimo di risultati (max consigliato: 500) |
| `offset` | number | `0` | Offset per la paginazione |
| `includeDeleted` | boolean | `false` | Se `true`, include i documenti in soft delete |

**Esempio richiesta:**
```http
GET /api/v1/enterprise/documents?status=APPROVED&dateFrom=2024-01-01T00:00:00Z&limit=50
x-api-key: dm_live_xxx
x-tenant-slug: comune-milano
```

**Esempio risposta:**
```json
{
  "count": 2,
  "limit": 50,
  "offset": 0,
  "items": [
    {
      "id": "a1b2c3d4-...",
      "originalName": "fattura_acme_001.pdf",
      "status": "COMPLETED",
      "reviewStatus": "APPROVED",
      "reviewedAt": "2024-03-15T10:22:00Z",
      "templateId": "t1t2t3t4-...",
      "template": { "name": "Template Fattura" },
      "createdAt": "2024-03-14T09:00:00Z",
      "updatedAt": "2024-03-15T10:22:00Z",
      "deletedAt": null
    }
  ]
}
```

---

### GET /documents/:id/extracted-data — Campi estratti di un documento

Restituisce il payload JSON completo dei campi estratti per un singolo documento.

**Path parameter:** `id` — UUID del documento

**Query parameters:**

| Parametro | Tipo | Default | Descrizione |
|---|---|---|---|
| `includeDeleted` | boolean | `false` | Se `true`, restituisce i dati anche se il documento è eliminato |

**Esempio richiesta:**
```http
GET /api/v1/enterprise/documents/a1b2c3d4-.../extracted-data
x-api-key: dm_live_xxx
x-tenant-slug: comune-milano
```

**Esempio risposta (fattura):**
```json
{
  "_documentId": "a1b2c3d4-...",
  "_filename": "fattura_acme_001.pdf",
  "_templateName": "Template Fattura",
  "_updatedAt": "2024-03-15T10:22:00Z",
  "_deletedAt": null,
  "numero_fattura": "FT-2024-0042",
  "data_emissione": "2024-03-10",
  "fornitore_ragione_sociale": "Acme S.r.l.",
  "fornitore_piva": "01234567890",
  "importo_imponibile": 1025.00,
  "importo_iva": 225.50,
  "importo_totale": 1250.50,
  "cig": "ABC1234567",
  "oggetto_fornitura": "Servizi di manutenzione software"
}
```

> I campi con prefisso `_` sono metadati interni di DocuMind. I campi restanti variano in base al tipo di documento e al template applicato.

**Codici di errore:**
- `404 Not Found` — documento non trovato o eliminato (se `includeDeleted=false`)

---

### POST /documents/bulk-extract — Estrazione massiva

Recupera i campi estratti per un insieme di documenti con una singola chiamata.

**Limite:** massimo **500 ID** per richiesta.

**Body:**
```json
{
  "ids": [
    "a1b2c3d4-...",
    "e5f6g7h8-...",
    "i9j0k1l2-..."
  ],
  "includeDeleted": false
}
```

**Esempio risposta:**
```json
[
  {
    "_documentId": "a1b2c3d4-...",
    "_filename": "fattura_acme_001.pdf",
    "_templateId": "t1t2t3t4-...",
    "_templateName": "Template Fattura",
    "_updatedAt": "2024-03-15T10:22:00Z",
    "_deletedAt": null,
    "numero_fattura": "FT-2024-0042",
    "importo_totale": 1250.50
  },
  {
    "_documentId": "e5f6g7h8-...",
    "_filename": "contratto_servizi.pdf",
    "_templateName": "Template Contratto",
    "_updatedAt": "2024-02-20T14:10:00Z",
    "_deletedAt": null,
    "oggetto": "Contratto di servizio annuale",
    "valore_contratto": 50000.00,
    "cig": "XYZ9876543"
  }
]
```

**Codici di errore:**
- `400 Bad Request` — array `ids` mancante, vuoto o con più di 500 elementi

---

## Flusso di integrazione tipico

Un sistema esterno che vuole sincronizzare i dati estratti da DocuMind segue tipicamente questo pattern:

```
1. GET /documents?status=APPROVED&dateFrom=<ultima-sincronizzazione>&limit=100
   → ottengo la lista di nuovi documenti approvati

2. POST /documents/bulk-extract  { "ids": [ ... lista degli ID ... ] }
   → ottengo i campi estratti in blocco

3. Per ogni documento: import nel sistema esterno
   → es. creazione fattura in ERP, aggiornamento contratto in gestionale

4. Salvo il timestamp di sincronizzazione per la prossima esecuzione
```

Per grandi volumi, usa la **paginazione** con `offset` e ripeti il ciclo finché `count < limit`.

---

## Note sull'uso avanzato

### Documentazione Swagger interattiva

L'intera API è documentata con Swagger OpenAPI, accessibile a:
```
http://localhost:3001/api-docs
```
Puoi esplorare e testare tutti gli endpoint direttamente dal browser.

### Struttura dei campi estratti

I campi restituiti dipendono dal template applicato al documento. Per conoscere in anticipo i campi disponibili per un template, usa l'endpoint autenticato (non enterprise):
```http
GET /api/schemas/template/:templateId/fields
Authorization: Bearer <jwt-token>
```
Restituisce la lista flat dei campi dello schema con nome, tipo e flag required.

### Consistenza dei dati

- I dati restituiti riflettono **l'ultima estrazione completata**. Se il documento è stato rielaborato, i campi sono quelli dell'estrazione più recente.
- Il campo `_updatedAt` indica quando i campi estratti sono stati aggiornati l'ultima volta — usalo come discriminante per la sincronizzazione incrementale.
- Documenti in stato `PROCESSING` o `FAILED` non compaiono nei risultati enterprise (sono filtrati per `reviewStatus`, non per `status`).
