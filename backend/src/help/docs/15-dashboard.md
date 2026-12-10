---
id: dashboard
title: Dashboard
section: Funzionalità
order: 15
keywords: dashboard, KPI, statistiche, grafici, documenti recenti, coda, revisione, quota, token, compliance, confidenza, timeline, attività, ambito, dipartimento, progetto, area, tipologia
---

# Dashboard

La Dashboard è la schermata principale di DocuMind AI. Mostra una panoramica in tempo reale dello stato dell'archivio documentale, calibrata sul ruolo dell'utente connesso.

---

## Scope per ruolo

I dati mostrati dipendono dal ruolo:

| Ruolo | Documenti inclusi nei contatori |
|---|---|
| **ADMIN** | Tutti i documenti del tenant |
| **REVIEWER** | Documenti del proprio Dipartimento |
| **USER** | Solo i propri documenti (o del proprio Dipartimento se assegnato) |

---

## Widget KPI

La riga superiore contiene i contatori principali aggiornati ad ogni caricamento pagina:

| Widget | Cosa mostra |
|---|---|
| **Totale documenti** | Numero totale di documenti nel proprio scope |
| **Completati** | Documenti con `status = COMPLETED` |
| **In revisione** | Documenti con `status = REVIEWING` (classificazione a bassa confidenza, attende intervento) |
| **Falliti** | Documenti con `status = FAILED` |
| **Costo totale** | Spesa LLM/OCR accumulata (ADMIN: tutto il tenant; altri utenti: solo propria spesa) |
| **Confidenza media** | Media dei punteggi di confidenza della classificazione automatica (percentuale) |

---

## Coda di revisione

Il pannello centrale mostra la distribuzione per `reviewStatus`:

| Stato | Descrizione |
|---|---|
| **In valutazione** | `UNDER_EVALUATION` — elaborati, non ancora revisionati |
| **In revisione** | `UNDER_REVIEW` — inviati formalmente al revisore |
| **Anomalie batch** | `BATCH_ANOMALY` — segnalati automaticamente dal batch |
| **Approvati** | `APPROVED` |
| **Rifiutati** | `REJECTED` |

Cliccando su uno dei contatori si viene reindirizzati alla lista documenti con il filtro già applicato.

---

## Validazione — distribuzione stati

Grafico a barre che mostra quanti documenti sono in ciascuno stato di validazione LLM:

- `PENDING` — validazione non ancora eseguita
- `PASSED` — tutti gli alert risolti, nessun errore
- `WARNINGS` — alert di tipo warning irrisolti, nessun errore bloccante
- `FAILED` — almeno un errore di validazione irrisolto

---

## Distribuzione categorie

Grafico a torta o a barre orizzontali che mostra quanti documenti sono stati classificati per ciascuna categoria documentale (fattura, contratto, DURC, SAL, ecc.). Utile per vedere rapidamente la composizione dell'archivio.

---

## Documenti per ambito

Quattro card riassumono la distribuzione dei documenti per ciascun **ambito** del workspace:

- **Dipartimenti** e **Progetti** — il catalogo formale;
- **Aree (Open Space)** — le aree dello spazio libero;
- **Tipologie** — le categorie documentali.

Ogni card elenca le voci con più documenti (fino a 8); cliccando una voce si apre il banco filtrato per quell'ambito. I conteggi rispettano lo scope del ruolo (come i KPI). La sezione compare solo se c'è almeno un documento catalogato.

---

## Timeline attività recente

Elenco degli ultimi 50 eventi di elaborazione negli ultimi N giorni (default: 7 giorni), con:
- Nome documento
- Step della pipeline eseguito (OCR, classificazione, estrazione…)
- Stato dello step (completed, failed, skipped)
- Timestamp

Il parametro `days` può essere modificato per allargare o restringere la finestra temporale.

---

## Ultimi documenti caricati

Tabella con i 10 documenti più recenti nel proprio scope, con:
- Nome file
- Stato elaborazione
- Stato revisione
- Utente che ha caricato
- Data caricamento

Cliccando su una riga si accede alla pagina di elaborazione del documento.

---

## Quota mensile

Pannello visibile nella Dashboard (e nelle Impostazioni) se il tenant ha quote configurate dal SuperAdmin. Mostra:

- **Token LLM**: usati nel mese / quota totale (con barra di avanzamento)
- **Pagine OCR**: pagate nel mese / quota totale
- **Giorni al reset**: countdown alla fine del mese di quota
- **Stima esaurimento**: proiezione lineare basata sul consumo medio giornaliero
- **Alert soglia**: se il consumo supera la soglia configurata (default 80%), la barra diventa arancione/rossa

Se la quota è illimitata (`null`), i contatori mostrano solo il consumo senza limite.

---

## Compliance

Due contatori in fondo alla Dashboard:
- **OK**: documenti con almeno un controllo di compliance eseguito e nessun controllo fallito
- **KO**: documenti con almeno un controllo di compliance fallito

Cliccando su **KO** si accede alla pagina Compliance filtrata per documenti non conformi.

---

## Aggiornamento dati

La Dashboard si aggiorna automaticamente quando altri utenti elaborano documenti, grazie al canale Socket.IO (`global-document-update`). L'aggiornamento è throttled a 2 secondi per evitare sovraccarico durante elaborazioni massive in batch.
