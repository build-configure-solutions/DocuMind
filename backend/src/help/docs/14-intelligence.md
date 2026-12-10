---
id: intelligence
title: Intelligence — Ricerca semantica e AI Assistant
section: Intelligence
order: 14
keywords: ricerca, semantica, full-text, ibrida, embedding, vettori, similarity, AI assistant, chat, RAG, sessioni, tool, contesto, domande, documenti, assistant, ricerca globale, hybrid search
---

# Intelligence — Ricerca semantica e AI Assistant

La sezione **Intelligence** offre due strumenti per interrogare l'archivio documentale in linguaggio naturale: la **Ricerca** globale e l'**AI Assistant**.

---

## Ricerca semantica globale

Accessibile da **Ricerca** nel menu → sezione Intelligence.

### Cos'è la ricerca ibrida

DocuMind AI usa una strategia di ricerca **ibrida** che combina due approcci complementari:

**Ricerca full-text** — trova documenti che contengono esattamente le parole cercate. Veloce, precisa su termini tecnici (es. numero CIG, partita IVA, codice fornitore).

**Ricerca semantica vettoriale** — trova documenti il cui *significato* è simile alla query, anche se non usano le stesse parole. Esempio: cercare "rifiuti solidi urbani" trova anche documenti che parlano di "raccolta differenziata" o "smaltimento RSU".

I due punteggi vengono combinati con un peso configurato internamente (`hybrid`) per ottenere una classifica finale per rilevanza.

### Come funziona tecnicamente

Ogni documento, dopo l'elaborazione, viene suddiviso in chunk semantici (~512 token). Per ogni chunk viene calcolato un **vettore di embedding** (rappresentazione numerica del significato, 1536 dimensioni) e salvato in PostgreSQL con l'estensione **pgvector**.

Al momento della ricerca:
1. La query dell'utente viene convertita in vettore con lo stesso modello di embedding
2. Viene eseguita una ricerca per **similarità coseno** sui chunk del database (soglia minima: 0.4)
3. I chunk vengono raggruppati per documento sorgente
4. I risultati vengono ordinati per punteggio di similarità decrescente

### Filtri disponibili

- **Categoria documentale** — restringe la ricerca a un tipo di documento
- **Dipartimento** — cerca solo tra i documenti di un dipartimento
- **Progetto** — cerca solo tra i documenti di un progetto
- **Data** — intervallo di caricamento

### Risultati

Ogni risultato mostra:
- Nome file, categoria, data caricamento
- **Punteggio di similarità** (percentuale)
- Il **chunk di testo più rilevante** trovato nel documento (con evidenziazione)
- Link diretto alla pagina di elaborazione del documento

### Limitazioni

- I documenti con status `UPLOADED` o `PROCESSING` (pipeline non ancora completata) **non sono ricercabili** — i loro chunk non sono ancora stati calcolati
- Documenti eliminati (soft delete) non compaiono nei risultati

---

## AI Assistant

Accessibile da **AI Assistant** nel menu → sezione Intelligence.

### Architettura RAG con tool use

L'AI Assistant usa la tecnologia **RAG** (Retrieval-Augmented Generation) con supporto a **tool use**: l'LLM può chiamare attivamente strumenti per recuperare dati specifici dal database prima di rispondere.

### Come costruisce il contesto

Per ogni domanda, il sistema costruisce automaticamente un contesto a tre livelli:

**Livello 1 — Documento pinned** (opzionale)  
Se la sessione è aperta da una pagina documento specifica, quel documento viene incluso per primo nel contesto.

**Livello 2 — Ricerca semantica ibrida**  
Vengono cercati i 10 chunk più rilevanti nel corpus, con soglia di similarità ≥ 0.4. I chunk trovati vengono inclusi nel contesto con indicazione di nome file, categoria e percentuale di similarità.

**Livello 3 — Documenti recenti**  
Sempre inclusi: i 3 ultimi documenti caricati dall'utente (o dal dipartimento/progetto se filtrati), per rispondere correttamente a domande tipo "descrivimi l'ultimo documento caricato". Questo previene allucinazioni su domande di recency che la ricerca semantica non riesce a gestire.

### Tool use (strumenti LLM)

L'LLM può richiedere al backend di eseguire queste funzioni durante la risposta (max 3 chiamate a catena):

| Strumento | Quando viene usato |
|---|---|
| `get_recent_documents` | "Cosa ho caricato oggi?", "Ultimo documento" |
| `search_documents` | Ricerca per parola chiave o concetto nel corpus |
| `get_document_status` | "Stato di elaborazione del documento X" |
| `get_pending_reviews` | "Quali documenti attendono revisione?" |
| `get_compliance_summary` | "Riepilogo conformità fatture" |

Il flusso è:
1. LLM riceve la domanda + contesto RAG precaricato
2. Se serve più informazione, chiama uno strumento
3. Il backend esegue la query, restituisce JSON
4. L'LLM integra il risultato nella risposta finale
5. Ciclo ripetuto fino a 3 volte se necessario

### Filtri di contesto

Dalla barra superiore dell'AI Assistant è possibile filtrare il contesto per:
- **Dipartimento** — limita la ricerca semantica e i documenti recenti a quel dipartimento
- **Progetto** — limita ulteriormente a un progetto specifico

Utile per chi gestisce più dipartimenti e vuole risposte circoscritte.

### Esempi di domande

**Ricerca documentale:**
- *"Mostrami le fatture di Acme Srl degli ultimi 3 mesi"*
- *"Ci sono contratti con CIG che inizia per ABC?"*
- *"Quali documenti riguardano il progetto Restauro Palazzo?"*

**Analisi e confronto:**
- *"Il DURC allegato al mandato 42/2024 è ancora valido?"*
- *"L'importo della fattura FT-0042 corrisponde al contratto?"*
- *"Ci sono anomalie nei documenti del mese scorso?"*

**Stato e meta-informazioni:**
- *"Quante fatture sono state approvate questo mese?"*
- *"Quali documenti sono ancora in attesa di revisione?"*
- *"Descrivimi l'ultimo documento che ho caricato"*

### Sessioni

Ogni conversazione è salvata come **sessione** identificata da un UUID. Le sessioni sono persistenti: puoi chiudere il browser e riprendere da dove avevi lasciato.

Dal selettore in alto puoi:
- **Creare una nuova sessione** (conversazione vuota)
- **Selezionare una sessione precedente** (mostra il titolo basato sul primo messaggio)
- **Eliminare una sessione** — rimuove tutti i messaggi associati

La sessione mantiene uno **storico conversazione** degli ultimi 6 messaggi che viene incluso nel contesto ad ogni nuova domanda, permettendo domande di follow-up coerenti.

### Provider LLM

Il provider usato per l'assistant è selezionabile dalla barra superiore (tra quelli configurati e attivi in Impostazioni). Cambiarlo a sessione in corso è possibile; i messaggi successivi useranno il nuovo provider.

### Risposta in streaming

L'AI Assistant mostra la risposta in **streaming** carattere per carattere, senza aspettare il completamento dell'elaborazione. Questo riduce la latenza percepita, specialmente per risposte lunghe.

### Limitazioni

- L'assistant risponde **solo** basandosi sui documenti nell'archivio e sui dati del database. Non inventa informazioni.
- Se l'informazione cercata non è disponibile o il documento non è ancora stato elaborato, l'assistant lo dichiara esplicitamente.
- La qualità delle risposte dipende dalla qualità dell'OCR e dell'estrazione. Documenti con OCR errato producono contesti imprecisi.
- Per documenti molto tecnici o con vocabolario specialistico, usa il provider con il modello più potente disponibile (Claude o GPT-4 class).
