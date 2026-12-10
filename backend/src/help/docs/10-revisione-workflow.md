---
id: revisione-workflow
title: Revisione documenti e workflow di disposizione
section: Funzionalità
order: 10
keywords: revisione, review, approvazione, rifiuto, disposizione, workflow, stato, alert, validazione, feedback, annotazione, correggi, anomalia, under_review, approved, rejected, batch_anomaly
---

# Revisione documenti e workflow di disposizione

La revisione è il processo attraverso cui un operatore umano valida, corregge e dispone definitivamente un documento elaborato dall'AI.

---

## Stati del ciclo di vita

Un documento può trovarsi in due dimensioni di stato distinte:

### Stato elaborazione (`status`)

| Stato | Significato |
|---|---|
| `UPLOADED` | File ricevuto, pipeline non ancora avviata |
| `PROCESSING` | Pipeline OCR/classificazione in corso |
| `ROUTING` | Instradamento verso OCR o LLM |
| `CLASSIFIED` | Classificazione completata, pronto per estrazione |
| `REVIEWING` | Classificazione con bassa confidenza — attende revisione |
| `TEMPLATE_GENERATION` | Il sistema sta generando lo schema di estrazione |
| `EXTRACTING` | Estrazione campi in corso |
| `VALIDATING` | Validazione LLM in corso |
| `COMPLETED` | Pipeline terminata con successo |
| `FAILED` | Errore non recuperabile nella pipeline |

### Stato revisione (`reviewStatus`)

| Stato | Significato |
|---|---|
| `UNDER_EVALUATION` | Non ancora revisionato (default post-elaborazione) |
| `UNDER_REVIEW` | Inviato esplicitamente al revisore |
| `APPROVED` | Approvato dal revisore |
| `REJECTED` | Rifiutato dal revisore |
| `BATCH_ANOMALY` | Documento con anomalie rilevate in batch automatico |

---

## Workflow standard

```
Documento COMPLETED
        │
        ▼
  UNDER_EVALUATION ──── Nessun problema rilevato ──→ APPROVED (fast-track)
        │
        ▼
   UNDER_REVIEW  ──── Revisore esamina ──→ APPROVED o REJECTED
        │
        ▼ (riapertura)
  UNDER_EVALUATION
```

### Fast-track approval
Se il documento è completato con punteggio di qualità alto e nessun alert di validazione, il REVIEWER o ADMIN può approvarlo direttamente da `UNDER_EVALUATION` senza passare per `UNDER_REVIEW`.

### Flusso con revisione formale
1. L'ADMIN o il REVIEWER clicca **Invia in revisione** → stato diventa `UNDER_REVIEW`
2. Il badge rosso nella voce **Revisione** del menu mostra il numero di documenti in attesa
3. Il revisore apre la pagina di revisione, esamina documento e campi estratti
4. Sceglie **Approva** o **Rifiuta** (con nota opzionale)
5. Il documento passa rispettivamente in `APPROVED` o `REJECTED`
6. Se necessario, il revisore può **Riaprire** un documento approvato/rifiutato → torna in `UNDER_EVALUATION`

---

## Pagina di revisione singola

Cliccando su un documento dalla lista si apre la pagina a tre zone:

### Zona sinistra — Visualizzatore PDF
Mostra il documento originale. Se lo storage è locale, viene servito direttamente dal backend. Se è Azure Blob, viene scaricato tramite SDK autenticato (non è necessario che il container sia pubblico).

### Zona destra — Dati e azioni

**Card Informazioni documento**
- Nome file, dimensione, tipo, hash
- Motore OCR usato, provider LLM, punteggio qualità
- Categoria rilevata (auto + finale), confidenza classificazione

**Card Campi estratti**
Tutti i campi JSON prodotti dall'estrazione. Ogni campo è modificabile inline. Le modifiche vengono salvate e — se il documento viene rielaborato — iniettate come feedback nel prompt LLM.

**Card Validazione**
Mostra la lista di **alert** prodotti dalla validazione LLM:

| Tipo | Colore | Significato |
|---|---|---|
| `error` | Rosso | Problema bloccante (es. totale non quadra) |
| `warning` | Giallo | Anomalia non bloccante (es. data futura) |

Per ogni alert il revisore può scegliere una **disposizione**:
- **Modifica** — corregge il valore del campo e marca l'alert come risolto con `disposition: modified`
- **Conferma** — accetta il valore attuale (l'alert era un falso positivo) → `disposition: confirmed`
- **Ignora** — scarta l'alert senza modificare il campo → `disposition: rejected`

Dopo le disposizioni, il sistema ricalcola `validationStatus`:
- Nessun errore irrisolto → `PASSED`
- Errori irrisolti → `FAILED`
- Solo warning irrisolti → `WARNINGS`

**Card Azioni**

| Azione | Ruoli | Effetto |
|---|---|---|
| **Approva** | REVIEWER, ADMIN | `reviewStatus → APPROVED`, salva `reviewedAt` |
| **Rifiuta** | REVIEWER, ADMIN | `reviewStatus → REJECTED`, salva `reviewedAt` |
| **Invia in revisione** | REVIEWER, ADMIN | `reviewStatus → UNDER_REVIEW` |
| **Riapri** | REVIEWER, ADMIN | `reviewStatus → UNDER_EVALUATION` |
| **Rielabora** | ADMIN | Riavvia la pipeline da uno step specifico |

---

## Pagina Revisione (coda globale)

Accessibile da **Revisione** nel menu (ruoli ADMIN e REVIEWER).

Mostra tutti i documenti con `reviewStatus = UNDER_REVIEW` o `UNDER_EVALUATION`, ordinati per data. Per ogni documento è possibile:

- Vedere **categoria suggerita** e **confidenza** LLM
- **Correggere la categoria** se l'LLM ha classificato erroneamente — la selezione manuale sovrascrive `finalCategory`
- Modificare i **campi estratti** direttamente nella riga
- Assegnare una **disposizione finale** (Approvato/Rifiutato) con tasto rapido
- Aggiungere **note di revisione** salvate insieme all'esito
- Assegnare il documento a un **Dipartimento** e un **Progetto** (catalogazione)

### Filtri disponibili
- Stato revisione
- Categoria documentale
- Data caricamento (range)
- Dipartimento / Progetto
- Solo anomalie batch

---

## Anomalie batch (`BATCH_ANOMALY`)

Quando un batch job elabora un documento con confidenza di classificazione molto bassa, o con errori di validazione gravi, il sistema imposta automaticamente `reviewStatus = BATCH_ANOMALY`. Questi documenti compaiono in coda di revisione con badge arancione distinto dagli altri.

Il numero di anomalie è visibile nell'albero del Catalogo accanto al Dipartimento/Progetto di riferimento (colonna `koCount`).
