---
id: documenti
title: Document Analyzer
section: Funzionalità
order: 2
keywords: document analyzer, banco, workspace, upload, caricamento, carica documenti, trascina, documenti, lista, filtro, filtri, esito, elaborazione, collocazione, tipologia, fascicolo, stato, elimina, duplicati, anteprima, pdf, menu a icone
---

# Document Analyzer (banco del Workspace)

> Da DocuMind 4.0 il **Document Analyzer** è il **banco di lavoro** all'interno di **Workspaces**: è il punto in cui carichi, gestisci, filtri e analizzi i documenti dell'ambito selezionato nel navigatore a sinistra (Tutti / Open Space / un Progetto / una Tipologia).

## Caricamento documenti

Apri **Workspaces** nel menu laterale e scegli l'ambito nel navigatore. Poi clicca **Carica documenti** (in alto a destra), oppure **trascina i file in qualsiasi punto del banco**: compare il riquadro *«Rilascia i file per caricarli in …»* con il nome dell'ambito di destinazione.

> **L'ambito attivo viene ereditato.** Se nel navigatore hai selezionato un Dipartimento, un Progetto o un Fascicolo, i documenti caricati vengono **assegnati automaticamente a quell'ambito**. Se sei su *Open Space* restano non catalogati; puoi assegnarli in seguito.

**Formati supportati:**
- PDF (anche scansionati)
- Immagini: JPG, PNG, TIFF, BMP, WebP
- Microsoft Word: .doc, .docx
- **Excel: .xlsx, .xlsm** — il testo viene letto direttamente dalle celle, **senza OCR** (vedi *Fogli Excel* più sotto)

**Dimensione massima:** 50 MB per file (i file più grandi vengono scartati con un avviso). Puoi selezionare o trascinare **un numero qualsiasi di file**: non c'è più il limite di 10 per caricamento. Le selezioni grandi vengono caricate **a lotti in sequenza** (di default 25 file per lotto), con indicatore di avanzamento "lotto X/Y" e un riepilogo finale (caricati / duplicati / eventuali errori per-lotto). Il tetto per singola richiesta è configurabile lato server (`MAX_UPLOAD_FILES`, default 50).

### Fogli Excel (.xlsx/.xlsm)

I fogli di calcolo vengono trattati come documenti **digitali**: il contenuto delle celle è letto direttamente (un blocco di testo per foglio), quindi la fase di **OCR viene saltata** — a costo zero e senza latenza. Le fasi successive (classificazione, generazione template, estrazione campi e validazione) proseguono normalmente. Il vecchio formato binario **.xls** (Excel 97-2003) non è supportato: salva il file come **.xlsx** e ricaricalo.

### Dove vengono salvati i file

Dipende dalla configurazione dello storage (impostabile in **Impostazioni → Storage Documenti**):
- **Filesystem locale** — salvati nel volume Docker `/app/uploads`
- **Azure Blob Storage** — caricati nella cartella `input/` del container configurato

### Rilevamento duplicati

Il sistema calcola automaticamente un hash del file. Se carichi un documento già presente, ricevi un avviso con il link al documento originale. Il file duplicato **non viene salvato**. 
*(Novità: Il rilevamento duplicati è stato ottimizzato per gestire caricamenti massivi in parallelo, analizzando l'intero blocco di file simultaneamente per garantire le massime prestazioni).*

## Stati del documento

| Stato | Significato |
|-------|------------|
| **UPLOADED** | File ricevuto, in attesa di elaborazione |
| **PROCESSING** | Pipeline in corso (OCR, classificazione, estrazione) |
| **COMPLETED** | Elaborazione completata con successo |
| **FAILED** | Errore durante l'elaborazione |
| **UNDER_REVIEW** | Inviato al revisore per approvazione |
| **APPROVED** | Approvato dal revisore |
| **REJECTED** | Rifiutato dal revisore |

## Il banco

In alto trovi il **percorso** e il **nome dell'ambito** (es. *Dipartimenti e progetti › Gare e Contratti* → **Lotto 2 – Strade**) con il numero di documenti, e a destra **Salva ambito**, **Esporta ambito** e **Carica documenti**.

Sotto, su una sola riga:
- gli **esiti** con i conteggi: *Tutti, In valutazione, In revisione, Anomalie, Approvati, Rifiutati*;
- la **ricerca** per nome o contenuto;
- il pulsante **Filtri**, con lo stato di **elaborazione**, l'intervallo di **date di caricamento** e l'opzione *Solo controlli compliance non superati*. Il numero tra parentesi indica i filtri attivi; *Azzera filtri* li rimuove.

Dipartimento, progetto, fascicolo, area e tipologia **non sono filtri del banco**: si scelgono nel **navigatore a sinistra** (che ha anche una casella *Cerca ambito…*).

### Colonne della tabella

| Colonna | Contenuto |
|---|---|
| **Documento** | Nome del file e, sotto, tipo (*Digitale*, *Scansione*, *Excel*) e data di caricamento. Se c'è un'anomalia forense compare qui il badge; se la pre-analisi consiglia l'OCR compare *«consiglia OCR»*. |
| **Tipologia** | La categoria assegnata, con un nome leggibile (es. *Certificazione ISO*). |
| **Collocazione** | *Dipartimento › Progetto* (oppure *Open Space* / *Non assegnato*). Non compare quando stai già guardando un progetto o un fascicolo, perché sarebbe uguale su ogni riga. |
| **Esito** | L'esito della revisione: In valutazione, In revisione, Anomalia, Approvato, Rifiutato. |
| **Elaborazione** | *Da elaborare, In corso…, In attesa di revisione, Completato, Errore, Interrotto* oppure **Bloccato** se il documento è fermo per il controllo forense. |
| **Elaborato il** | Data in cui la pipeline ha terminato l'ultima elaborazione (completata o in errore); passando il mouse si vede anche l'ora. Vuota se il documento non è ancora stato elaborato. |

Cliccando una riga si apre il dettaglio (**Inspector**). In fondo alla riga: **›** apre il dettaglio, ⏹ interrompe un'elaborazione in corso, 📄 scarica il PDF firmato (se presente). Le colonne con l'intestazione cliccabile (Documento, Tipologia, Elaborazione, Elaborato il) si ordinano con un clic.

### Azioni sulla selezione

Selezionando uno o più documenti con le caselle a sinistra compare una barra con:
- **Esito ▾** — Approva, Invia in revisione, Rifiuta, Riapri;
- **Assegna** — a un progetto/fascicolo, a un nuovo progetto o a un'area Open Space;
- **Firma** — firma PAdES dei PDF (ADMIN/REVIEWER, se il certificato è configurato: altrimenti il pulsante è disattivato e il motivo compare passandoci sopra);
- **Esporta ▾** — *Dati estratti (CSV)* o *Archivio JSON (ZIP)*;
- **⋯** — *Riesegui pipeline* (per esempio con un altro motore OCR o un template forzato);
- 🗑 a destra — sposta i selezionati nel **Cestino**.

*«Seleziona tutti i N»* estende la selezione a tutti i documenti dell'ambito e dei filtri correnti, non solo alla pagina.

### Menu laterale

Il menu principale è **a icone** per lasciare spazio al banco: passando sopra un'icona ne vedi il nome. Il pulsante in basso (**Riduci/Espandi menu**) lo apre o lo richiude; la scelta viene ricordata.

## Eliminazione e ripristino

L'eliminazione è un **soft delete**: i dati rimangono nel sistema per il periodo di retention configurato (default 90 giorni) prima della cancellazione definitiva. Solo l'ADMIN può vedere e ripristinare i documenti eliminati usando il filtro **Mostra eliminati**.
