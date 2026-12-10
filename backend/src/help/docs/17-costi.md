---
id: costi
title: Monitoraggio costi
section: Sistema
order: 17
keywords: costi, simulazione, simulatore, preventivo, schede, spesa, token, LLM, OCR, provider, operazione, dipartimento, progetto, area, tipologia, ambito, grafico, periodo, export, quota, stima, tesseract, azure, ollama, claude, openai
---

# Monitoraggio costi

La pagina **Costi** (accessibile da menu → sezione Analisi, solo ADMIN) mostra la spesa LLM e OCR accumulata dal tenant, con breakdown per provider, operazione e per **ambito** (dipartimento, progetto, area, tipologia).

La pagina è divisa in **schede** (la scheda aperta resta nell'indirizzo, es. `…/costs?tab=simulazione`):

| Scheda | Contenuto |
|---|---|
| **Panoramica** | KPI (costo totale, token, operazioni), costi giornalieri, costi per provider |
| **Per ambito** | costi per dipartimento, progetto, area e tipologia |
| **Storico operazioni** | dettaglio delle singole operazioni con filtri |
| **Listino prezzi** | tariffe LLM (per 1M token) e OCR (per pagina) |
| **Simulazione costi OCR/LLM** | stima dei costi per un numero di documenti a scelta |

Il selettore del periodo compare solo nelle schede *Panoramica* e *Per ambito*.

---

## Come vengono calcolati i costi

Ogni operazione LLM o OCR registra un `CostRecord` con:
- **Token in input** e **token in output** usati
- **Provider** e **modello** utilizzati
- **Operazione** (classification, extraction, validation, assistant, template_generation)
- **Documento**, **Utente**, **Progetto**, **Dipartimento** di riferimento

Il costo viene calcolato applicando il listino prezzi di ogni modello (`LLM_PRICING` e *Catalogo Modelli* del SuperAdmin) al numero di token. I listini dei fornitori sono in **dollari USA** e in dollari è registrato il costo; la pagina mostra gli importi in **euro** al cambio impostato dal SuperAdmin (*Configurazione → Valuta dei costi*), indicato sotto il titolo della pagina. I prezzi Tesseract OCR sono zero (locale); Azure Document Intelligence ha un costo per pagina.

---

## Periodi disponibili

Il selettore in alto permette di scegliere la finestra temporale:

| Periodo | Finestra |
|---|---|
| 7 giorni | Ultima settimana |
| 30 giorni | Ultimo mese (default) |
| 90 giorni | Ultimo trimestre |
| 365 giorni | Ultimo anno |

---

## KPI principali

La riga di riepilogo mostra per il periodo selezionato:
- **Costo totale** (€ con 4 decimali)
- **Token totali** consumati (input + output)
- **Numero di operazioni** registrate

---

## Breakdown per provider

Grafico a barre che mostra la distribuzione della spesa tra i provider attivi:

| Provider | Note |
|---|---|
| `claude` | Azure AI Foundry — fatturato a token |
| `openai` | Azure OpenAI — fatturato a token |
| `ollama` | Locale — costo zero (modello self-hosted) |
| `azure_di` | Azure Document Intelligence — fatturato a pagina |
| `tesseract` | OCR locale — costo zero |

---

## Breakdown per operazione

Grafico a barre che mostra quanto si spende per ciascuna fase della pipeline:

| Operazione | Descrizione |
|---|---|
| `classification` | Classificazione documentale (LLM) |
| `extraction` | Estrazione campi strutturati (LLM) |
| `validation` | Validazione coerenza (LLM) |
| `template_generation` | Generazione template automatica (LLM) |
| `assistant` | Sessioni AI Assistant (LLM) |
| `embedding` | Calcolo embedding per RAG (LLM o API embedding) |

---

## Breakdown per ambito

Tabelle (con barra di ripartizione) che mostrano la spesa attribuita a ciascun **ambito**, ordinate per costo decrescente:

- **Dipartimento** e **Progetto** — il catalogo formale;
- **Area (Open Space)** — le aree dello spazio libero;
- **Tipologia** — la categoria documentale.

La spesa per Dipartimento/Progetto è quella registrata sul documento al momento dell'elaborazione; **Area** e **Tipologia** sono calcolate in base all'assegnazione e alla categoria **correnti** del documento (quindi riflettono anche eventuali riassegnazioni successive).

---

## Andamento giornaliero

Grafico a linee con la spesa giornaliera nel periodo selezionato. Permette di identificare:
- Picchi di costo corrispondenti a elaborazioni batch massive
- Trend di crescita del consumo nel tempo
- Giorni senza attività

---

## Storico transazioni

Scheda con la tabella paginata (20 record per pagina) con il dettaglio di ogni `CostRecord`.
Dispone di filtri istantanei per data, operazione, provider e modello, oltre allo scroll verticale per facilitarne la consultazione.
Campi mostrati:
- Data e ora
- Operazione e provider/modello
- Token in input / output
- Costo unitario in Euro

---

## Listino Prezzi di Riferimento

Scheda che riepiloga le tariffe applicate per l'utilizzo dei modelli LLM e dei motori OCR. Le tariffe sono espresse in Euro per Milione di token (LLM) o per singola pagina elaborata (OCR) e vengono lette in tempo reale dalle configurazioni di sistema, compresi i modelli aggiunti dal SuperAdmin nel *Catalogo Modelli*.

---

## Simulazione costi OCR/LLM

La scheda **Simulazione costi OCR/LLM** stima quanto costerebbe elaborare un certo numero di documenti, ad esempio prima di un caricamento massivo o per preparare un preventivo.

1. **OCR**: indica quanti documenti vanno letti con OCR (le scansioni; i PDF digitali non ne hanno bisogno), le **pagine medie per documento** e il **motore** (Tesseract gratuito, Azure Document Intelligence *lettura* o *modelli prebuilt*).
2. **LLM**: indica quanti documenti vanno analizzati e il **modello**.
3. I risultati (costo OCR, costo LLM, totale e costo medio per documento) si aggiornano mentre scrivi.

La tabella **Consumi LLM per documento** mostra, per ogni fase (classificazione, estrazione, validazione AI, generazione template, lettura con LLM), la **% di documenti** in cui viene eseguita e i **token medi per documento**. I valori partono dai documenti elaborati dall'ente negli **ultimi 90 giorni** (colonna *Fonte* = "storico"); per le fasi senza storico si usano valori tipici. Puoi modificarli o escludere una fase; **Valori dallo storico** li ripristina.

> La stima usa lo stesso listino dei costi reali. Non include gli embedding per la ricerca semantica. Con la validazione AI in modalità "auto" la fase gira solo per le tipologie con regole: la sua % documenti è quindi inferiore al 100%.

---

## Stima preventiva

Prima di avviare l'elaborazione di un documento, il sistema calcola una **stima del costo** per tutte le combinazioni OCR + LLM disponibili. La stima è visibile nella pagina di elaborazione prima di confermare il processing:

```
Tesseract + Claude-3.5    → ~€ 0.0012  (accuracy stimata: 87%)
Azure DI + Claude-3.5     → ~€ 0.0089  (accuracy stimata: 95%)
Tesseract + Ollama        → €  0.0000  (accuracy stimata: 70%)
```

La stima usa il peso del file come proxy per stimare i token, applicando il listino prezzi configurato.

---

## Ridurre i costi (ottimizzazione)

Diverse leve permettono di abbassare la spesa LLM. Sono tutte **opt-in**: di default il comportamento resta invariato finché non le configuri.

- **Modelli per fase (model tiering)** — assegna un modello economico (es. Haiku, gpt-4o-mini) alle fasi semplici (classificazione, validazione, generazione template) e tieni il modello più capace solo per l'**estrazione**. I modelli disponibili sono curati dal SuperAdmin nel **Catalogo Modelli** (con provider e prezzo); l'assegnazione si fa in *Impostazioni → Modelli per fase*, oppure come default globale dal pannello SuperAdmin. Risparmio tipico ~50% sul costo LLM.
- **Validazione LLM condizionale** — la validazione AI può essere impostata su `Auto` (eseguita solo se il template ha *business rules*) o `Mai` (solo regole template + compliance). Elimina fino a 1 chiamata LLM su 3.
- **Cap testo in estrazione** — limita i caratteri inviati all'LLM in estrazione sui documenti lunghi.
- **Prompt caching** (Claude) — riusa la parte fissa dei prompt tra documenti dello stesso tipo nelle elaborazioni batch; si attiva dal pannello SuperAdmin (Provider LLM).
- **Pre-analisi OCR vs PDFParse** — per i PDF digitali il sistema usa l'OCR a pagamento solo quando il testo gratuito è di bassa qualità, evitando spesa Azure DI inutile.

> Il risparmio percentuale è sul **costo LLM**; l'OCR (Azure DI) è una voce separata. Su workload con molti documenti scansionati il peso di Azure DI riduce la percentuale sul totale.

---

## Quota mensile e alert

Se il SuperAdmin ha configurato una quota mensile di token o pagine per il tenant, la Dashboard mostra:
- Percentuale di utilizzo rispetto alla quota
- Stima di quanti giorni mancano all'esaurimento (proiezione lineare sul consumo giornaliero medio)
- **Alert visivo** quando si supera la soglia configurata (default 80%)

Quando la quota viene superata, il sistema può bloccare nuove elaborazioni — il messaggio di errore indica esplicitamente che la quota è esaurita.
