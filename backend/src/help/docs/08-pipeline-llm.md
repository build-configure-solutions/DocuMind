---
id: pipeline-llm
title: Pipeline di elaborazione e logica LLM
section: Architettura
order: 8
keywords: pipeline, LLM, OCR, classificazione, estrazione, map-reduce, RAG, chunking, embedding, validazione, qualità, strategia, template, automatico, chunk, token
---

# Pipeline di elaborazione e logica LLM

Questa sezione descrive come DocuMind AI elabora un documento dall'upload fino all'estrazione finale dei campi strutturati. Utile per capire i risultati, diagnosticare anomalie e scegliere le configurazioni ottimali.

## Panoramica della pipeline

Ogni documento attraversa 7 fasi sequenziali gestite dal `pipelineOrchestrator`:

```
Upload
  │
  ▼
1. Analisi qualità          ← Esamina il file fisicamente
  │
  ▼
2. Routing / Estrazione testo ← PDF digitale o OCR
  │
  ▼
3. Classificazione LLM      ← Categoria documentale + confidenza
  │
  ├── bassa confidenza → stop → REVIEWING (attende revisione manuale)
  │
  ▼
4. Template generation      ← Genera/recupera lo schema di estrazione
  │
  ▼
5. Chunking + Embedding     ← Spezza il testo e calcola vettori semantici
  │
  ▼
6. Estrazione campi (LLM)   ← STANDARD / MAP-REDUCE / RAG
  │
  ▼
7. Validazione LLM          ← Verifica coerenza + punteggio qualità
  │
  ▼
Compliance checks           ← Controlli deterministici (non bloccanti)
```

---

## Fase 1 — Analisi qualità

Il `QualityAnalyzer` esamina il file prima di qualsiasi elaborazione:

- **Documenti digitali** (PDF con testo selezionabile): viene calcolata la **qualità reale del testo estratto** (densità, pulizia, parole significative). Se buona → elaborazione diretta via LLM senza OCR; se scadente (layer di testo parziale/sporco, sotto ~50%) → si raccomanda l'OCR (Azure DI).
- **Immagini / PDF scansionati**: analisi di DPI, rumore, contrasto, presenza probabile di tabelle, possibile scrittura a mano

L'analisi è **gratuita** (locale) e viene eseguita già all'upload: qualità % e rotta consigliata compaiono nella lista documenti **prima** dell'elaborazione. Il risultato produce un **punteggio** e una **raccomandazione** su quale motore usare.

| Caso | Raccomandazione automatica |
|---|---|
| Digitale, testo di buona qualità | Estrazione diretta (nessun OCR) |
| Digitale, testo di bassa qualità | Azure Document Intelligence (OCR) |
| Bassa (immagine pulita) | Tesseract — gratuito, sufficiente |
| Media | Tesseract con pre-processing |
| Alta (tabelle, layout complesso) | Azure Document Intelligence |
| Alta (scrittura a mano) | Azure Document Intelligence |

> Puoi sovrascrivere la raccomandazione nel batch o in fase di rielaborazione scegliendo manualmente il motore OCR.

### Modelli per fase (model tiering)

Le fasi LLM (classificazione, generazione template, estrazione, validazione) possono usare **modelli diversi** per ottimizzare i costi: un modello economico per le fasi semplici e quello più capace solo per l'estrazione. I modelli provengono dal **Catalogo Modelli** del SuperAdmin; l'assegnazione è in *Impostazioni → Modelli per fase* (o come default globale). Vedi *Monitoraggio costi → Ridurre i costi*.

---

## Fase 2 — Routing e estrazione testo

Il `DocumentRouter` instrada il documento verso il percorso corretto:

- **Route LLM** — PDF digitali: il testo viene estratto direttamente dal PDF (no OCR), con lunghezza e struttura preservate
- **Route OCR Tesseract** — immagini standard: esecuzione locale nel container, zero costo
- **Route OCR Azure DI** — documenti complessi: chiamata all'API Azure Document Intelligence, restituisce testo + struttura tabelle

Il testo grezzo risultante viene salvato nel campo `rawText` del documento.

---

## Fase 3 — Classificazione LLM

Il `ClassifierService` invia i **primi 3.000 caratteri** del testo all'LLM con il prompt dello skill `classify/classify`.

L'LLM risponde con:
```json
{
  "category": "fattura",
  "confidence": 0.92,
  "reasoning": "Presenza di partita IVA, importo totale, riferimento ordine",
  "keyIndicators": ["Partita IVA", "Totale fattura", "Nr. fattura"]
}
```

**Soglia di confidenza**: se il valore è sotto la soglia configurata (default ~0.6), il documento entra in stato `REVIEWING` e la pipeline si ferma in attesa di intervento manuale. Il revisore può confermare o correggere la categoria, dopodiché la pipeline riparte dalla fase successiva.

**Categorie riconosciute** (45+): fattura, nota_credito, f24_quietanza, mandato_pagamento, contratto, determina, delibera, durc, gara_appalto, visura_camerale, sal_certificato, verbale_collaudo, documento_identita, e molte altre tipiche della Pubblica Amministrazione italiana.

---

## Fase 4 — Template generation

Il `TemplateAgent` cerca un template preesistente per la categoria rilevata:

- **Template esistente e attivo** → viene riusato direttamente (zero chiamate LLM aggiuntive)
- **Nessun template** → l'LLM genera un nuovo template dal documento campione:
  - **Schema di estrazione**: lista di campi con nome, tipo, flag `required`, descrizione
  - **Regole di validazione**: controlli di formato, range, coerenza tra campi
  - **Prompt personalizzato**: istruzione specializzata per quel tipo di documento

Il template viene salvato nel database e riusato per tutti i documenti successivi della stessa categoria, **migliorando progressivamente** nel tempo man mano che viene raffinato manualmente.

**Strategia FORCED**: se nel batch o nella rielaborazione viene specificato un template fisso, il sistema lo assegna direttamente saltando la generazione automatica.

---

## Fase 5 — Chunking e Embedding

Prima dell'estrazione, il testo viene suddiviso in **chunk semantici** per consentire la ricerca vettoriale (usata dall'AI Assistant e dalla strategia RAG):

- **Target**: ~2.048 caratteri per chunk (~512 token)
- **Overlap**: 200 caratteri tra chunk consecutivi per non perdere contesto ai bordi
- **Rispetto dei blocchi**: paragrafi e tabelle vengono mantenuti interi — non vengono spezzati a metà
- **Rilevamento tabelle**: blocchi con separatori `|`, tab multipli o linee `---` vengono marcati come `hasTable: true`

Per ogni chunk viene calcolato un **vettore di embedding** (rappresentazione numerica del significato semantico) e salvato nel database. Questi vettori alimentano:
- La ricerca semantica nella pagina **Ricerca**
- Il retrieval dell'**AI Assistant**
- La strategia di estrazione **RAG** per documenti lunghi

---

## Fase 6 — Estrazione campi (LLM)

Questa è la fase centrale. L'`ExtractorService` sceglie automaticamente la **strategia di estrazione** in base alla lunghezza del testo:

### Strategia STANDARD
*Documenti brevi: rawText ≤ 25.000 caratteri*

Il testo completo viene inviato in un'unica chiamata LLM con il prompt dello skill specifico per categoria (es. `extract/fattura`, `extract/contratto`). L'LLM risponde con un JSON strutturato contenente tutti i campi estratti.

### Strategia MAP-REDUCE
*Documenti lunghi: rawText > 25.000 caratteri, strategia = MAP_REDUCE*

Il testo viene diviso in blocchi da 25.000 caratteri. Per ogni blocco viene eseguita una chiamata LLM indipendente (**fase MAP**). I JSON parziali risultanti vengono poi fusi in un'unica chiamata di **riduzione** (**fase REDUCE**), dove l'LLM unisce i risultati complementari (es. righe di fattura distribuite su più pagine) in un JSON finale coerente.

```
Blocco 1 (25k char) → LLM → JSON parziale 1 ─┐
Blocco 2 (25k char) → LLM → JSON parziale 2 ─┤─→ LLM REDUCE → JSON finale
Blocco 3 (25k char) → LLM → JSON parziale 3 ─┘
```

### Strategia RAG
*Documenti lunghi, strategia = RAG (o AUTO su documenti > 25k)*

Invece di inviare il testo completo, il sistema:
1. Costruisce una query di ricerca basata sui campi del template e sulla categoria
2. Recupera i **15 chunk più semanticamente rilevanti** tramite ricerca vettoriale (similarità coseno ≥ 0.2)
3. Concatena i chunk rilevanti separati da `[...]`
4. Invia solo questo testo condensato all'LLM

Questa strategia riduce il consumo di token ed è efficace quando i campi cercati si trovano in parti specifiche del documento (es. sezione "Importi" di un contratto lungo 100 pagine).

### Selezione automatica della strategia

| Impostazione | Documento breve (≤ 25k) | Documento lungo (> 25k) |
|---|---|---|
| AUTO | STANDARD | RAG |
| MAP_REDUCE | STANDARD | MAP_REDUCE |
| RAG | STANDARD | RAG |
| FORCED (template) | Segue il template | Segue il template |

### Feedback dalle correzioni utente

Se il documento era già stato estratto e l'utente ha corretto manualmente alcuni campi, quelle correzioni vengono iniettate nel prompt come **hint** alla rielaborazione:
```
CORREZIONI DALL'UTENTE (da una precedente estrazione validata):
- Campo "importo_totale": l'utente ha corretto il valore in "1.250,00".
Usa queste correzioni come riferimento per migliorare l'estrazione attuale.
```

---

## Fase 7 — Validazione LLM

Il `ValidationAgent` invia i campi estratti e una porzione di testo (configurabile in **Impostazioni → Parametri Validazione**, default 3.000 caratteri) all'LLM per verificare:

- **Coerenza interna**: l'importo totale corrisponde alla somma delle righe?
- **Formati**: date nel formato corretto, CIG/CUP con la lunghezza giusta?
- **Completezza**: i campi obbligatori del template sono presenti?
- **Cross-reference**: il DURC ha una data di scadenza futura rispetto al mandato?

Il risultato è un oggetto `validationResults` con liste di `errors` (bloccanti) e `warnings` (informativi), più un **punteggio qualità** globale (0–1).

> **Parametro validazione**: valori alti (es. 20.000 caratteri) aumentano la precisione per documenti dove le informazioni sono distribuite su molte pagine. Valori bassi (es. 1.000 caratteri) accelerano l'elaborazione ma possono perdere contesto su documenti lunghi.

---

## Compliance checks

Dopo la validazione, vengono eseguiti controlli deterministici (non basati su LLM, quindi gratuiti e veloci):
- Verifica scadenza DURC
- Presenza CIG/CUP su documenti di gara
- Corrispondenza importi tra fattura e contratto collegato
- Applicazione delle policy di retention configurate

Questi controlli non bloccano il flusso — producono tag di compliance visibili nella pagina **Compliance**.

---

## Rielaborazione parziale

La pipeline supporta il **riavvio da un punto specifico** senza rielaborare tutto:

| Da quale fase ripartire | Cosa viene azzerato e ricalcolato |
|---|---|
| `quality_analysis` | Tutto (ripartenza completa) |
| `text_extraction` | Testo grezzo, categoria, campi, validazione |
| `classification` | Categoria, template, campi, validazione |
| `template` | Template, campi, validazione |
| `embedding` | Vettori, campi, validazione |
| `extraction` | Solo i campi estratti e la validazione |
| `validation` | Solo la validazione |

Questa granularità permette di risparmiare costi: se la classificazione è corretta ma l'estrazione è sbagliata, basta ripartire da `extraction` senza pagare nuovamente OCR e classificazione.
