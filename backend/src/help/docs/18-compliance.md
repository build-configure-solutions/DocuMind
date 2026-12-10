---
id: compliance
title: Compliance e controlli di conformità
section: Sistema
order: 18
keywords: compliance, controllo, conformità, policy, retention, tag, regola, operatore, campo, severità, not_null, regex, equals, gt, batch_anomaly, risultati, riesegui, field-path, deterministico
---

# Compliance e controlli di conformità

La sezione **Compliance** permette di definire e applicare controlli automatici di conformità documentale. I controlli vengono eseguiti deterministicamente — senza LLM — dopo ogni elaborazione.

---

## Concetti chiave

**Controllo di compliance** (`ComplianceControl`): una regola che verifica un campo specifico del documento estratto. Esempio: "il campo `cig` non deve essere vuoto nelle fatture".

**Risultato** (`ComplianceResult`): l'esito dell'applicazione di un controllo a un documento specifico. Ogni coppia documento+controllo ha un risultato unico (upsert).

I controlli sono **deterministici**: a parità di dati estratti, producono sempre lo stesso esito. Non consumano token LLM.

---

## Pagina Compliance

Accessibile da **Compliance** nel menu → sezione Governance (ADMIN e AUDITOR in lettura; ADMIN in modifica).

### Scheda Statistiche
KPI del tenant:
- **Controlli attivi** — numero di regole abilitate
- **Documenti conformi** — almeno un controllo eseguito, nessuno fallito
- **Documenti non conformi** — almeno un controllo fallito
- **Tabella per controllo** — per ogni regola: quanti documenti controllati, quanti falliti

### Scheda Documenti
Lista documenti filtrata per stato di compliance:
- Default: documenti con almeno un controllo fallito
- Toggle **Solo conformi**: documenti che hanno superato tutti i controlli
- Filtri aggiuntivi: categoria, singolo controllo

Per ogni documento sono elencati tutti i risultati dei controlli con messaggio esplicativo.

### Schede delle regole (per ambito)
Le regole (solo ADMIN) sono **sempre scopate per tipologia**, ma organizzate in tre viste per non avere un elenco piatto di decine di regole:

- **Per tipologia** — le regole raggruppate in un accordion per categoria: apri la tipologia e vedi le sue regole. Le regole *globali* (senza tipologia, valide per tutte) sono nel gruppo in cima.
- **Per dipartimento e progetto** — navighi l'albero del catalogo; sotto ogni progetto compaiono **le tipologie effettivamente presenti** tra i suoi documenti, e sotto ognuna le relative regole.
- **Open space** — come sopra, ma sull'albero delle aree.

> La stessa regola compare ovunque compaia la sua tipologia: è una **vista**, non una duplicazione (la regola resta una sola, scopata alla tipologia). Ogni gruppo ha **Riesegui**, **Modifica**, **Elimina** e il pulsante **Nuova regola** (che pre-compila la tipologia del gruppo).

---

## Creare un controllo

Clicca **Nuova regola** — dall'intestazione (regola globale) oppure sul gruppo di una tipologia (pre-compila quella tipologia).

### Campi obbligatori

**Nome** — etichetta leggibile della regola (es. "CIG obbligatorio nelle fatture")

**Field Path** — percorso dot-notation al campo da verificare nell'oggetto JSON estratto. Esempi:
- `cig` — campo di primo livello
- `fornitore.piva` — campo annidato in un oggetto
- Il sistema usa una logica di ricerca fuzzy: `cig` trova anche `codice_identificativo_gara_cig`

> **Suggerimento**: usa il pulsante **Esplora campi** per vedere tutti i percorsi disponibili estratti da documenti reali di quella categoria.

**Operatore** — tipo di verifica da effettuare:

| Operatore | Verifica |
|---|---|
| `not_null` | Il campo deve essere presente e non vuoto (né `null`, `""`, `"N/D"`, `"—"`) |
| `is_null` | Il campo deve essere assente o vuoto |
| `equals` | Il valore deve essere uguale al valore configurato |
| `not_equals` | Il valore deve essere diverso dal valore configurato |
| `gt` / `gte` | Il valore numerico deve essere maggiore (o uguale) a una soglia |
| `lt` / `lte` | Il valore numerico deve essere minore (o uguale) a una soglia |
| `contains` | Il valore deve contenere la stringa configurata (case-insensitive) |
| `regex` | Il valore deve corrispondere all'espressione regolare configurata |

### Campi opzionali

**Categoria** — se specificata, il controllo si applica **solo** ai documenti di quella categoria. Se vuoto, si applica a tutti i documenti.

**Valore** — usato dagli operatori `equals`, `not_equals`, `gt/lt`, `contains`, `regex`. Non richiesto per `not_null` e `is_null`.

**Severità** — impatto del fallimento:
- `warning` — segnalazione informativa, non blocca l'approvazione
- `error` — anomalia rilevante, visibile in Dashboard come KO
- `anomaly` — deviazione grave, equivale a `BATCH_ANOMALY` nel workflow

**Abilitato** — toggle per attivare/disattivare il controllo senza eliminarlo.

---

## Esempi di regole pratiche

```
"CIG obbligatorio nelle fatture"
  fieldPath: cig
  operator:  not_null
  category:  fattura
  severity:  error

"Importo totale deve essere positivo"
  fieldPath: importo_totale
  operator:  gt
  value:     0
  severity:  error

"Data scadenza DURC nel formato corretto"
  fieldPath: data_scadenza
  operator:  regex
  value:     ^\d{2}/\d{2}/\d{4}$
  category:  durc
  severity:  warning

"Tipo contratto deve essere valorizzato"
  fieldPath: tipo_contratto
  operator:  not_null
  category:  contratto
  severity:  warning
```

---

## Quando vengono eseguiti i controlli

I controlli di compliance vengono eseguiti automaticamente **all'interno del processo di validazione**, subito dopo l'estrazione.
Hanno una **priorità assoluta (Auto-Approvazione)** rispetto alle regole di validazione semantiche (Business Rules dell'LLM):

1. **Auto-Approvazione**: Se per un documento sono applicabili una o più regole di Compliance e vengono **tutte superate**, il documento ottiene immediatamente lo stato `APPROVED`. Eventuali "anomalie" segnalate dall'intelligenza artificiale (Business Rules) vengono registrate nei log ma ignorate ai fini dell'approvazione, poiché le regole deterministiche hanno sempre ragione.
2. **Revisione in caso di Anomalia**: Se anche **solo una** singola regola di Compliance fallisce, il documento viene messo nello stato `BATCH_ANOMALY` (o un altro stato di revisione) e richiede approvazione manuale, a prescindere dal parere dell'LLM.
3. **Nessuna regola**: Se non ci sono regole di Compliance per quella categoria di documenti, il sistema ricade sulla valutazione semantica dell'LLM.

**Applicazione automatica.** Ogni volta che **crei, modifichi o elimini** una regola, il sistema la applica **subito** ai documenti idonei già elaborati (stessa tipologia, `COMPLETED`) e **ricalcola il loro stato di revisione** — senza rilanciare l'intera pipeline:
- tutti i controlli applicabili passano → `APPROVED`;
- almeno uno fallisce → `BATCH_ANOMALY`.

Il ricalcolo tocca **solo** i documenti in stato "macchina" (`UNDER_EVALUATION`/`BATCH_ANOMALY`): non sovrascrive le decisioni manuali (approvati/rifiutati) né i documenti in revisione. Puoi comunque forzare il ricalcolo con il pulsante **Riesegui** su un controllo (utile dopo un import massivo o per riallineare l'archivio).

> Questo risolve il caso in cui un controllo veniva creato **dopo** l'elaborazione di un documento: ora il documento passa in `APPROVED` da solo, senza attese.

---

## Gestione dei documenti eliminati

Le statistiche di Compliance (il numero di controlli falliti/superati visibile nelle schede della pagina) vengono **filtrate in tempo reale** per escludere i documenti che sono stati eliminati o spostati nel cestino (Soft Delete).
Se analizzi un batch e poi decidi di cancellare un documento dalla pagina "Documenti", le statistiche di Compliance si riaggiorneranno automaticamente al ribasso, senza che tu debba eseguire alcun reset manuale.

---

## Come leggere i risultati

Ogni risultato ha:
- **passed**: `true` o `false`
- **actualValue**: il valore trovato nel documento (o `null` se assente)
- **message**: spiegazione leggibile dell'esito (es. `"Campo 'cig' è assente — valore obbligatorio mancante"`)

---

## Esplora percorsi campo

Il pulsante **Esplora campi** (o l'endpoint `/api/compliance/field-paths?category=fattura`) analizza gli ultimi 10 documenti completati di quella categoria e restituisce tutti i percorsi JSON disponibili con un valore campione e il tipo. Questo semplifica la scrittura del `fieldPath` senza dover aprire manualmente il JSON di ogni documento.
