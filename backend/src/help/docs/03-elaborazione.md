---
id: elaborazione
title: Elaborazione e Revisione
section: Funzionalità
order: 3
keywords: elaborazione, pipeline, OCR, classificazione, estrazione, validazione, revisione, approvazione, rifiuto, qualità, campi, interrompi, stop, annulla, cancella, ferma, interrotto, lingua, rumeno, spagnolo, Romania, Spagna, paese, pack
---

# Elaborazione e Revisione

## La pipeline di elaborazione

Dopo il caricamento, ogni documento attraversa automaticamente 4 fasi:

### 1. OCR — Riconoscimento testo
Il sistema rileva se il documento è **digitale** (PDF con testo selezionabile) o **scansionato** (immagine). Per i documenti scansionati viene avviato il motore OCR configurato:
- **Tesseract** — gratuito, funziona in locale, buono per testi standard nella lingua dei documenti dell'installazione (italiano; rumeno o spagnolo con il pack di paese)
- **Azure Document Intelligence** — a pagamento, eccellente per tabelle e layout complessi

> I documenti **digitali** (PDF con testo) e i **fogli Excel** saltano l'OCR: il testo viene preso direttamente (dal layer testo del PDF o dalle celle del foglio), a costo zero. Le fasi 2-4 proseguono comunque.

### 2. Classificazione
Il testo estratto viene inviato all'LLM che assegna la categoria documentale (fattura, contratto, determina, DURC, SAL, ecc.) con un punteggio di confidenza. Se la confidenza è bassa il documento viene contrassegnato come **anomalia batch**.

### 3. Estrazione campi
In base alla categoria rilevata, il sistema applica il template di estrazione corrispondente e recupera i campi strutturati (importi, date, CIG/CUP, soggetti, ecc.).

### 4. Validazione
L'LLM verifica la coerenza dei campi estratti e produce un punteggio di qualità. Documenti con qualità sotto soglia vengono segnalati per revisione manuale.

## Documenti in altre lingue (Romania, Spagna)

DocuMind può essere installato per la pubblica amministrazione **romena** o **spagnola**. Il paese è scelto
dall'amministratore di sistema quando installa o aggiorna lo stack (*pack di paese*) e vale per tutti gli enti
dell'installazione. Dal paese dipendono:

- le **categorie documentali**: per esempio *Factură*, *Hotărâre*, *Certificat constatator ONRC* per la Romania;
  *Factura*, *Resolución*, *Certificado AEAT* per la Spagna;
- le **lingue dell'OCR** (Tesseract riconosce i diacritici rumeni ă, ș, ț e le lettere spagnole ñ, á);
- i **controlli della validazione**: identificativi fiscali (CUI/CIF e CNP; NIF e DNI/NIE), valuta (lei o euro),
  aliquote IVA/TVA, formati delle date.

L'interfaccia, le motivazioni della classificazione e le anomalie restano **in italiano**; i valori estratti
(nomi, indirizzi, oggetti) restano **nella lingua del documento**, senza traduzione. Date e importi sono sempre
normalizzati (AAAA-MM-GG, numeri decimali).

> Un ente italiano che riceve occasionalmente documenti in rumeno o spagnolo può chiedere all'amministratore
> di sistema di abilitare più lingue OCR (es. italiano + rumeno + spagnolo): le categorie restano quelle italiane.

## Interrompere l'analisi (stop pipeline)

Puoi **fermare l'elaborazione** di un documento ancora in lavorazione: nella lista documenti, sui documenti non ancora terminati (cioè non *Completato*, *Fallito* o *Interrotto*) è disponibile il pulsante **Interrompi** (icona ⏹). Chi può: ADMIN e REVIEWER (un utente può fermare i propri documenti).

- La cancellazione è **cooperativa**: il documento passa subito a stato **INTERROTTO** e la pipeline si ferma **al primo confine di step** utile. Una chiamata OCR o LLM già in corso non viene uccisa a metà: l'arresto avviene appena quello step termina.
- Un documento interrotto **non viene rielaborato** né conta come errore di sistema; nei batch è conteggiato come "non completato" così il batch può chiudersi.
- Per riprendere, usa **Rielabora**: il flag di stop viene azzerato e l'analisi riparte (dallo step scelto).
- Lo stop è tracciato nell'**Audit Log** (`CANCEL_PROCESSING`).

## Qualità Sorgente e Raccomandazioni AI
Appena un file viene caricato viene sottoposto a un'**analisi qualitativa preliminare gratuita** (locale, nessun costo LLM/OCR). Il risultato — qualità % e rotta consigliata — è mostrato **nella lista documenti già prima dell'elaborazione**, così puoi scegliere consapevolmente.

- Per i **PDF digitali** viene calcolata la **qualità reale del testo estratto** (densità caratteri/pagina, pulizia, parole significative), non più un valore fisso. Se il testo è buono → elaborazione diretta via LLM (PDFParse, gratis); se è di **bassa qualità** (layer di testo parziale o sporco, sotto ~50%) il sistema **consiglia l'OCR (Azure DI)** per un'estrazione affidabile, evitando di lavorare su testo scadente.
- Per le **scansioni o immagini** viene valutata la **Qualità Sorgente (Leggibilità)** su Risoluzione (DPI), Contrasto e Rumore visivo.

Sulla base del punteggio, **l'Intelligenza Artificiale raccomanda automaticamente il motore migliore**:
- **Scansione, punteggio > 60%**: Tesseract OCR locale (veloce e gratuito).
- **Scansione, punteggio < 60%**: Azure Document Intelligence (avanzato, consigliato per documenti poco leggibili a un costo minimo).
- **PDF digitale a bassa qualità**: Azure DI consigliato al posto del testo di PDFParse.
- Se il documento conta molte pagine o è ricco di tabelle, il sistema consiglia automaticamente la strategia di estrazione *Map-Reduce* o un LLM cloud più capace (come *Claude* o *OpenAI*).

## Pagina di elaborazione

Cliccando su un documento in elaborazione si apre la pagina con:
- **Visualizzatore PDF** — anteprima del documento originale a sinistra
- **Informazioni documento** — categoria, campi estratti, punteggio qualità a destra
- **Log della pipeline** — step-by-step in tempo reale
- **Card Azioni** — sotto il visualizzatore

### Azioni disponibili

| Azione | Chi può | Risultato |
|--------|---------|-----------|
| **Approva** | REVIEWER, ADMIN | reviewStatus → APPROVED |
| **Rifiuta** | REVIEWER, ADMIN | reviewStatus → REJECTED |
| **Invia in revisione** | REVIEWER, ADMIN | reviewStatus → UNDER_REVIEW |
| **Riapri** | REVIEWER, ADMIN | reviewStatus → UNDER_EVALUATION |

## Pagina di revisione

La pagina **Revisione** (menu laterale) raccoglie tutti i documenti da revisionare. Per ogni documento puoi:
- Correggere la **categoria** se l'LLM ha classificato erroneamente
- Modificare i **campi estratti** manualmente
- Impostare la **disposizione finale** (Approvato/Rifiutato)
- Aggiungere **note** per giustificare la decisione

### Assegnazione catalogo
Ogni documento può essere associato a un **Dipartimento** e un **Progetto** per facilitare la ricerca e il reporting.
