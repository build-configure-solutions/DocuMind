---
id: faq
title: Domande frequenti (FAQ)
section: Supporto
order: 7
keywords: FAQ, domande, problemi, errori, anteprima, preview, 404, OCR, lento, blob, storage, batch, duplicato
---

# Domande frequenti (FAQ)

## Upload e documenti

**Il documento caricato non compare nella lista**
Aggiorna la pagina (F5). Se il problema persiste, controlla che il file non sia stato rilevato come duplicato (vedrai un avviso durante l'upload).

**Ricevo errore "File type not allowed"**
Solo questi formati sono accettati: PDF, JPG, PNG, TIFF, BMP, WebP, DOC, DOCX. Converti il file in uno di questi formati.

**Il documento supera il limite di dimensione**
Il limite è 50 MB per file. Per documenti più grandi, considera di dividerli o comprimerli prima dell'upload.

## Elaborazione

**La pipeline è ferma su "PROCESSING" da molto tempo**
Possibili cause: (1) coda BullMQ sovraccarica — attendi che i job precedenti completino; (2) timeout dell'LLM — il provider potrebbe essere lento o irraggiungibile. Controlla lo stato dei provider in **Impostazioni → Provider LLM**.

**L'OCR ha estratto testo errato o incompleto**
Prova a cambiare il motore OCR. Per documenti con tabelle o layout complessi, usa **Azure Document Intelligence** invece di Tesseract. Per qualità molto bassa (scansioni storiche) il risultato potrebbe essere limitato.

**Posso elaborare documenti in rumeno o in spagnolo?**
Sì. Per un ente romeno o spagnolo l'amministratore di sistema installa il *pack di paese* (categorie, OCR e controlli di validazione del paese): vedi **Elaborazione e Revisione → Documenti in altre lingue**. Per documenti esteri occasionali in un ente italiano basta abilitare le lingue OCR aggiuntive; la classificazione funziona anche su testi in altre lingue.

**I campi estratti sono in rumeno/spagnolo e non in italiano: è un errore?**
No: nomi, indirizzi e descrizioni sono riportati come scritti nel documento, per non alterare i dati originali. Motivazioni e anomalie sono invece in italiano.

**L'LLM ha classificato erroneamente il documento**
Vai in **Revisione**, seleziona il documento e correggi manualmente la **Categoria corretta** dal menu a tendina. Tutte le categorie documentali sono disponibili.

## Anteprima documento

**Non vedo l'anteprima PDF nel visualizzatore**
Se lo storage è configurato su Azure Blob, il sistema usa le credenziali SDK per scaricare il file. Verifica che la connessione Azure sia attiva in **Impostazioni → Storage Documenti → Testa Connessione**. Se lo storage è locale, verifica che il volume Docker `/app/uploads` sia montato correttamente.

**L'anteprima mostra un errore 404**
Il file potrebbe essere stato spostato o il percorso salvato nel database non corrisponde. In ambiente Docker, assicurati che il volume `uploads` sia persistente (è definito nel file compose) e che lo stack venga avviato sempre con lo stesso project name (`-p`).

## Batch

**Il batch non processa i file nella cartella**
Verifica che: (1) il job sia in stato ACTIVE (non PAUSED); (2) il percorso della cartella esista nel container Docker; (3) i file abbiano un formato supportato.

**Con Azure Blob, i file in `input/` non vengono prelevati**
Il polling avviene ogni 10 secondi. Se dopo 30 secondi non succede nulla: verifica la connessione Azure in Impostazioni, controlla che il batch sia ACTIVE, e verifica che i file siano nella cartella corretta (`input/`, non nella root del container).

**I file JSON non vengono scritti nella cartella output**
Per batch locali: verifica che il percorso `outputFolder` esista e sia scrivibile dal container Docker. Per batch Azure Blob: l'output viene scritto automaticamente in `output/export_OK/` o `output/export_KO/` — non è necessario configurare nulla.

## AI Assistant

**L'assistant risponde con informazioni errate o inventate**
L'assistant risponde basandosi sui documenti presenti nell'archivio. Se un documento non è stato ancora elaborato completamente (status ≠ COMPLETED), il suo contenuto potrebbe non essere indicizzato. Attendi il completamento dell'elaborazione.

**"Descrivimi l'ultimo documento" restituisce il documento sbagliato**
Il sistema usa sempre i documenti più recenti come contesto prioritario. Se il problema persiste, prova a specificare il nome del documento nella domanda.

## Impostazioni

**Il provider LLM mostra "Offline"**
Verifica la chiave API nelle variabili d'ambiente del backend. Per Ollama locale, verifica che il container sia avviato e l'URL sia corretto. Usa il pulsante di refresh nella card del provider.

**Non riesco a salvare le impostazioni**
Solo gli utenti con ruolo ADMIN possono modificare le impostazioni. Verifica il tuo ruolo in alto a destra nell'intestazione.
