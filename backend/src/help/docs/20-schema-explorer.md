---
id: schema-explorer
title: Schema Explorer
section: Analisi
order: 20
keywords: schema explorer, campi, template, JSON, struttura, export, CSV, multi-template, multi template, progetto, fascicolo, union, join, array, anteprima, analytics, aggregazione, SUM, AVG, COUNT, flat, headers, visualizzazione, estrazione, mappa campi, ambito, dipartimento, area, open space, tipologia, categoria, selezione, esporta selezione, esporta ambito, esporta dati, ambiti salvati, salva ambito, spazio aperto, scope
---

# Schema Explorer

Lo **Schema Explorer** è uno strumento di analisi che permette di navigare la struttura dei dati estratti per ogni template, visualizzare i campi disponibili e costruire aggregazioni analitiche sul corpus documentale.

Accessibile da **Schema Explorer** nel menu laterale → sezione Analisi (ruoli ADMIN e REVIEWER).

---

## A cosa serve

Quando il sistema elabora documenti, l'estrazione LLM produce JSON con struttura variabile. Lo Schema Explorer risponde alle domande:

- *"Quali campi ha estratto il sistema per le fatture?"*
- *"Il campo `importo_totale` è sempre presente o solo in alcuni documenti?"*
- *"Qual è la somma totale degli importi di tutte le fatture approvate del trimestre?"*
- *"Come si chiama esattamente il campo CIG nel JSON?"*

---

## Navigazione per template

La pagina principale mostra la lista dei template attivi. Selezionando un template si apre la vista con:

### Schema dei campi

Lista piatta (`flat`) di tutti i campi definiti nel template, con per ciascuno:
- **Nome** (identificatore nel JSON estratto)
- **Tipo** (`string`, `number`, `date`, `boolean`, `array`, `object`)
- **Descrizione** (dall'autore del template o dall'LLM che l'ha generato)
- **Obbligatorio** o opzionale

I campi di tipo `object` vengono espansi ricorsivamente (es. `fornitore` diventa `fornitore_ragione_sociale`, `fornitore_piva`, ecc.). I campi `array` mantengono una singola colonna nel flat schema (il contenuto sarà JSON serializzato nell'export CSV).

### Documenti collegati

Tabella con i documenti che usano questo template (ultimi 50), con anteprima dei campi estratti e link alla pagina di elaborazione.

---

## Esplora campi reali

Il pulsante **Analisi campi reali** (o l'endpoint `/api/compliance/field-paths?category=fattura`) raccoglie i percorsi JSON effettivamente presenti negli ultimi 10 documenti elaborati di quella categoria, indipendentemente dallo schema del template.

Restituisce per ogni percorso:
- **path** — dot-notation (es. `fornitore.piva`, `voci_fattura`)
- **sample** — valore campione estratto da un documento reale
- **type** — tipo inferito (`string`, `number`, `null`, `array`)

Utile per:
- Verificare che l'LLM estragga davvero i campi definiti nel template
- Scoprire campi aggiuntivi estratti ma non inclusi nello schema
- Costruire percorsi per i controlli di compliance

---

## Aggregazioni analitiche

Lo Schema Explorer include un pannello per eseguire aggregazioni SQL sui campi estratti senza uscire dall'interfaccia.

### Come funziona

Seleziona:
1. **Template** — il tipo di documento su cui aggregare
2. **Campo** — il nome del campo JSON da aggregare (es. `importo_totale`)
3. **Operazione**:
   - `SUM` — somma dei valori numerici
   - `AVG` — media dei valori numerici
   - `COUNT` — numero di documenti con quel campo valorizzato
4. **Intervallo date** — opzionale, filtra per data di caricamento

Il sistema esegue una query SQL diretta sulla colonna `extractedFields` (JSONB) usando `jsonb_extract_path_text` e cast a `numeric`. I documenti con il campo non valorizzato o non numerico vengono esclusi automaticamente dall'aggregazione.

### Esempio d'uso

*"Qual è la somma di tutte le fatture approvate caricate nel primo trimestre?"*

```
Template:   Template Fattura
Campo:      importo_totale
Operazione: SUM
Date:       01/01/2024 — 31/03/2024
```

Risultato: `€ 127.450,00`

---

## Export CSV del template

Dal dettaglio di un template è disponibile il pulsante **Esporta CSV** che genera un file con una colonna per ogni campo dello schema e una riga per ogni documento collegato.

I campi array vengono serializzati come stringa JSON nella cella corrispondente (per mantenere la struttura tabulare del CSV).

L'endpoint `/api/schemas/template/:id/fields` restituisce la lista flat degli header, usata anche dalle integrazioni esterne per conoscere in anticipo la struttura del CSV prima di scaricarlo.

---

## Export Multi-Template

Lo Schema Explorer include un secondo tab, **Export Multi-Template**, per costruire un **CSV unico** combinando i campi di più tipi di documento — pensato per alimentare applicazioni di controllo esterne.

### Flusso
1. **Definisci l'ambito** dei documenti da esportare con il selettore **Ambito da esportare**: scegli il **tipo** — **Progetto** (con eventuale Fascicolo), **Dipartimento**, **Area** (Open Space), **Tipologia** o **Spazio aperto** — e il relativo valore. Se arrivi dal banco con un ambito attivo, il selettore è già impostato di conseguenza; una **selezione** puntuale di documenti dal banco resta comunque prioritaria. L'export considera solo i documenti **approvati** (`reviewStatus = APPROVED`) rientranti nello scope.
2. **Scegli i campi** dai tipi di documento presenti: i campi provengono dallo **schema** del template **uniti a quelli realmente presenti nei documenti** (questi ultimi marcati con un badge **`auto`**). Così anche i template senza schema definito mostrano comunque i campi estratti dai documenti.
3. **Anteprima dati**: una tabella mostra i valori reali dei primi documenti con le sole colonne selezionate.
4. **Scarica CSV**.

### Modalità di aggregazione (righe)
- **Una riga per progetto** — un'unica riga che consolida i campi di tutti i tipi del progetto; per ogni tipo prende il documento più recente, riempiendo i campi vuoti con i precedenti.
- **Una riga per fascicolo** — come sopra, ma una riga per ciascun fascicolo (più una riga "(senza fascicolo)").
- **Una riga per documento** (Union) — elenco completo: ogni documento approvato è una riga; le colonne degli altri tipi restano vuote.
- **Accorpa per campo** (Join, avanzato) — unisce i documenti di tipi diversi che condividono lo stesso valore in un **campo chiave** (scelto da un menu; es. il CUP/codice fiscale). Opzioni: *accorpa i documenti senza valore chiave* e *ometti le colonne completamente vuote*.

### Array di oggetti
I campi che sono **array di oggetti** (es. le righe di una fattura) si possono **esplodere** nei loro sotto-campi:
- **Largo** — i sotto-campi diventano colonne ripetute per elemento (`linea_1_importo`, `linea_2_importo`, …) fino a un massimo configurabile; resta una riga per documento.
- **Lungo** — ogni elemento dell'array genera una riga a sé (i campi del documento si ripetono); disponibile solo con "una riga per documento".

### Da dove parte l'export (scope ereditato dal banco)
Nel banco di **Workspaces** l'export si avvia già con lo scope corretto:
- **Esporta ambito** (barra dell'ambito) — apre questo tab ereditando le facce correnti (dipartimento/progetto/fascicolo/**area Open Space**/tipologia/spazio aperto).
- **Esporta dati** (compare quando selezioni dei documenti) — esporta esattamente i documenti selezionati (scope per **selezione**).

Il selettore **Ambito da esportare** si imposta automaticamente sull'ambito ereditato; se hai selezionato dei documenti puntuali, un riquadro **"Selezione dal banco"** lo segnala e l'export resta limitato a quelli.

> Le modalità consolidate **"una riga per progetto"** e **"una riga per fascicolo"** richiedono comunque un **progetto** selezionato (raggruppano su quell'asse). Le altre modalità (una riga per documento, accorpa per campo) funzionano con qualsiasi scope.

### Ambiti salvati
Un ambito (le sue facce) si può **salvare** dal banco con **Salva ambito** e ritrovare nel navigatore sotto **Ambiti salvati**: un clic riapplica lo scope, da cui rilanciare l'export. Gli ambiti sono personali; ADMIN/REVIEWER possono renderli condivisi a tutto il tenant.

---

## Differenza con la pagina Templates

| Schema Explorer | Templates |
|---|---|
| Analisi dei dati estratti | Gestione della struttura di estrazione |
| Aggregazioni su corpus | Modifica schema campi e prompt |
| Visualizzazione campi reali | Configurazione regole validazione |
| Export CSV bulk | Versioning e storico modifiche |

Le due pagine sono complementari: Templates definisce **come estrarre**, Schema Explorer analizza **cosa è stato estratto**.
