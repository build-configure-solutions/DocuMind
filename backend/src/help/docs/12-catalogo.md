---
id: catalogo
title: Definizione ambito — Dipartimenti, Progetti, Fascicoli, Aree, Tipologie
section: Funzionalità
order: 12
keywords: definizione ambito, catalogo, dipartimento, progetto, fascicolo, area, open space, tipologia, categoria, tipi attesi, assegnazione, albero, struttura, organizzazione, bulk, classificazione, filtro, KO, anomalia, visura, codice
---

# Definizione ambito

La pagina **Definizione ambito** (menu laterale → *Principale*) raccoglie la creazione e la gestione di tutti gli **ambiti** con cui organizzi i documenti. È organizzata in tre schede:

- **Open Space** — le *aree* informali dello spazio libero (vedi più sotto);
- **Dipartimenti e progetti** — il catalogo formale **Dipartimento → Progetto → Fascicolo**;
- **Tipologie** — le tipologie documentali (categorie).

Un documento può essere assegnato al catalogo formale (dipartimento/progetto/fascicolo) **oppure** a un'area dell'Open Space; in parallelo ha sempre una **Tipologia** (categoria, es. *Fattura*, *Contratto*). Tutti gli ambiti sono facoltativi e retrocompatibili (i documenti esistenti restano dove sono).

> Gli ambiti definiti qui compaiono nel **navigatore di Workspaces** — le quattro sezioni *Tutti i documenti · Open Space · Per dipartimento e progetto · Per tipologia* — dove filtrano il banco ed ereditano la catalogazione durante il caricamento.

---

## Aree dell'Open Space

L'**Open Space** è lo spazio libero per i documenti non inquadrati nel catalogo formale. Al suo interno puoi creare **aree** (e sotto-aree annidate) per un'organizzazione leggera, **senza dipartimento** e senza codici.

Dalla scheda **Open Space** di *Definizione ambito* (ADMIN/REVIEWER):
- **Aggiungi** un'area digitando il nome;
- il **＋** su una riga crea una **sotto-area** annidata;
- **Rinomina** o **Elimina** un'area (eliminandola, le eventuali sotto-aree salgono di un livello e i documenti vengono scollegati — restano comunque nell'Open Space).

Le aree compaiono nel navigatore sotto **Open Space**: selezionandone una filtri il banco su quell'area, e i documenti caricati mentre è attiva vi vengono assegnati. Puoi anche **riassegnare** un documento a un'area dall'Inspector (campo *Oppure Area (Open Space)*) o in blocco (Assegna → scheda *Area Open Space*). Area e catalogo formale sono **alternativi**: assegnare un'area azzera dipartimento/progetto, e viceversa.

---

## Struttura gerarchica

```
Tenant (es. Comune di Milano)
├── Dipartimento: Lavori Pubblici (LP)
│   ├── Progetto: Restauro Palazzo Municipale (LP-2024-01)
│   │   ├── Fascicolo: Liquidazione SAL 3 (FASC-01)   → DURC, Fatture, Decreto
│   │   └── Fascicolo: Certificati APE (FASC-02)       → solo APE
│   └── Progetto: Manutenzione Strade (LP-2024-02)
├── Dipartimento: Ragioneria (RAG)
│   └── Progetto: Bilancio 2024 (RAG-2024-01)
└── Dipartimento: Risorse Umane (RU)
```

I documenti senza assegnazione sono raggruppati come **"Non assegnati"** nella visualizzazione ad albero.

---

## Gestione Dipartimenti

Menu laterale → **Definizione ambito** → scheda **Dipartimenti e progetti**.

### Creare un dipartimento
Richiede ruolo **ADMIN** o **REVIEWER**.

1. Clicca **Nuovo Dipartimento**
2. Inserisci:
   - **Nome** — denominazione estesa (obbligatorio)
   - **Codice** — identificativo breve (es. `LP`, `RAG`), **opzionale**: se lo lasci vuoto viene **generato automaticamente** dal nome. Non è più necessario digitare un codice a mano.

Il codice è univoco nel tenant: tentare di crearne uno duplicato restituisce errore `409 Conflict`.

### Modificare un dipartimento
Puoi aggiornare il nome e il codice di un dipartimento esistente.

### Eliminare un dipartimento
Un dipartimento può essere eliminato **solo se non contiene documenti né progetti**. Il sistema blocca l'operazione con errore esplicito se ci sono dati associati.

---

## Gestione Progetti

### Creare un progetto
Richiede ruolo **ADMIN** o **REVIEWER**.

1. Seleziona un Dipartimento
2. Clicca **Nuovo Progetto**
3. Inserisci:
   - **Nome** (obbligatorio)
   - **Codice** — univoco nel tenant, **opzionale** (auto-generato dal nome se lasciato vuoto)
   - **Descrizione** (opzionale)
   - **Stato** — `ATTIVO`, `COMPLETATO`, `SOSPESO` (opzionale)
   - **Dipartimento** di appartenenza

### Eliminare un progetto
Come per i dipartimenti: non è possibile eliminare un progetto che contiene documenti.

---

## Gestione Fascicoli

Il **Fascicolo** è il livello più granulare: raggruppa i documenti che fanno parte della stessa pratica all'interno di un progetto. Un fascicolo può contenere **una sola tipologia** di documento (es. soli certificati APE) oppure **tipologie diverse** (es. DURC + Fatture + Decreto di liquidazione): il contenuto è libero.

### Creare un fascicolo
Richiede ruolo **ADMIN** o **REVIEWER**.

1. Nella pagina **Catalogo**, espandi un Progetto con il chevron e clicca il pulsante **+** sulla riga del progetto
2. Inserisci:
   - **Nome** (obbligatorio)
   - **Codice** — univoco nel progetto, **opzionale** (auto-generato dal nome se lasciato vuoto)
   - **Descrizione** (opzionale)
   - **Tipi di documento attesi** (opzionale) — una **multi-selezione** dei template che ti aspetti nel fascicolo. È solo un **metadato organizzativo**: non vincola la classificazione, che resta libera.

### Eliminare un fascicolo
Come per progetti e dipartimenti: non è possibile eliminare un fascicolo che contiene documenti.

---

## Tipologie documentali (categorie)

Oltre alla gerarchia Dipartimento/Progetto/Fascicolo, il catalogo gestisce le **Tipologie documentali** (categorie), cioè il *tipo* di ciascun documento (es. *Fattura*, *Contratto*, *Verbale*). Le tipologie alimentano la sezione **Per tipologia** del navigatore e i filtri di compliance.

Nella pagina di gestione catalogo trovi il riquadro **Tipologie documentali** con due gruppi:

- **Create manualmente** — tipologie aggiunte a mano (ADMIN/REVIEWER): scrivi il nome e clicca **Aggiungi**. Restano disponibili **anche se non esiste ancora alcun documento** di quel tipo, e si possono rimuovere con la **×**.
- **Automatiche** — tipologie che compaiono da sole in base ai documenti elaborati e ai template esistenti; sono in sola lettura (non si rimuovono da qui).

> Creare una tipologia in anticipo è utile per predisporre l'ambito **Per tipologia** e i controlli di compliance prima ancora di caricare i documenti.

---

## Assegnazione documenti

### Singolo documento
Nell'**Inspector** (dettaglio documento) il selettore a cascata **Dipartimento → Progetto → Fascicolo** è editabile; scegliendo un **Fascicolo**, progetto e dipartimento vengono dedotti automaticamente. In alternativa, il campo **Oppure Area (Open Space)** assegna il documento a un'area: catalogo formale e area sono **alternativi** (scegliere l'uno azzera l'altro). Qualsiasi utente autenticato può assegnare o riassegnare un documento.

### Assegnazione bulk
Nel banco, seleziona più documenti con le checkbox e usa **Assegna** per applicare in un colpo lo stesso ambito a tutti: scheda **Ambito esistente** (Dipartimento/Progetto/Fascicolo), **Nuovo progetto** (creato al volo) o **Area Open Space**.

### Assegnazione automatica da batch
Quando si crea un batch job, è possibile specificare il Dipartimento e il Progetto di default: tutti i documenti elaborati da quel batch vengono assegnati automaticamente a quella voce di catalogo. In modalità **"cartella di fascicoli"** (vedi guida Batch) ogni sottocartella diventa un fascicolo del progetto, creato automaticamente, e i documenti al suo interno vi vengono assegnati.

### Assegnazione automatica da utente
Gli utenti USER e REVIEWER hanno un Dipartimento (e opzionalmente un Progetto) di default nel loro profilo. I documenti che caricano vengono pre-assegnati automaticamente al loro dipartimento/progetto, ma l'assegnazione può essere modificata successivamente.

---

## Vista ad albero

La pagina Catalogo mostra l'albero gerarchico con i contatori in tempo reale:

- **Numero documenti** per ogni Dipartimento, Progetto e Fascicolo
- **OK count** — documenti senza anomalie
- **KO count** — documenti con `reviewStatus = BATCH_ANOMALY`

Ogni **Progetto** è espandibile (chevron) per mostrare i suoi **Fascicoli** con i rispettivi contatori. Cliccando l'icona documenti su un Dipartimento, Progetto o Fascicolo si apre il **banco del Workspace** filtrato per quella voce.

### Albero nel navigatore
Il navigatore di **Workspaces** include l'albero nella sezione **Per dipartimento e progetto**, espandibile con il chevron. Permette di impostare rapidamente l'ambito su un dipartimento o un progetto (e quindi filtrare il banco ed ereditare la catalogazione in upload) senza aprire la pagina *Definizione ambito*.

---

## Filtri per catalogo nella lista documenti

Il **Document Analyzer** include filtri per:
- **Dipartimento** — mostra solo i documenti di quel dipartimento
- **Progetto** — mostra solo i documenti di quel progetto
- **Fascicolo** — mostra solo i documenti di quel fascicolo
- **Non assegnati** — mostra documenti privi di dipartimento

Questi filtri si combinano con tutti gli altri filtri (stato, categoria, data, ricerca testuale).

---

## Visibilità e sicurezza

- Gli utenti **USER** senza `canViewAllDocuments` vedono solo i propri documenti — il filtro per catalogo si applica comunque, ma restringe ulteriormente
- Gli utenti **REVIEWER** e **ADMIN** vedono tutti i documenti del tenant in tutti i dipartimenti
- L'assegnazione a un Dipartimento **non limita** la visibilità di per sé — la visibilità è governata dal ruolo, non dall'appartenenza al dipartimento dell'utente
