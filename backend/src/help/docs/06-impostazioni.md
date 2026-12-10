---
id: impostazioni
title: Impostazioni
section: Sistema
order: 6
keywords: impostazioni, provider, LLM, OCR, motore, storage, utenti, API key, ollama, azure, blob, s3, minio, configurazione, schede, tab, generale, security, copilot, forense
---

# Impostazioni

Accesso: menu laterale → **Impostazioni** (richiede ruolo ADMIN).

Da DocuMind 4.0 le impostazioni sono organizzate in **schede**, selezionabili dal menu in alto, invece di un'unica pagina a scorrimento:

| Scheda | Contenuto |
|--------|-----------|
| **Generale** | Aspetto (tema) · Storage Documenti · Informazioni sistema |
| **LLM Providers** | Provider LLM · Copilot Guida · Parametri LLM · Modelli per fase |
| **OCR Providers** | Motori OCR |
| **Analisi Forense** | Configurazione del modulo forense e della firma digitale |
| **Security** | Documenti (permessi e Cestino) · API Key & Service Account · Gestione Utenti & Ruoli |

---

# Generale

## Aspetto (tema)

Scegli il tema dell'interfaccia: **Chiaro**, **Scuro** o **Predefinito** (segue il tema impostato dall'amministratore). La preferenza vale per questo dispositivo (browser). Il SuperAdmin imposta il tema di default globale dal pannello **Branding**.

## Storage Documenti

Configura dove vengono salvati i file caricati:

### Filesystem Locale
I file vengono salvati nel volume Docker `/app/uploads`. Adatto per ambienti on-premise o sviluppo locale.

### Azure Blob Storage
I file vengono caricati nella cartella `input/` del container Azure. Richiede la configurazione in `.env`:
```
AZURE_STORAGE_CONNECTION_STRING=DefaultEndpointsProtocol=https;AccountName=...
AZURE_STORAGE_CONTAINER_NAME=documind
```
Usa il pulsante **Testa Connessione** per verificare che Azure sia raggiungibile.

### Object Storage S3 / MinIO
Per installazioni con **più nodi di elaborazione** (worker distribuiti su macchine diverse), i file possono essere salvati su un object storage S3-compatibile — **MinIO** self-hosted (incluso nel pacchetto on-premise) o **AWS S3**. Lo storage condiviso consente a tutti i worker di accedere ai documenti indipendentemente dal nodo su cui girano. Configurazione in `.env`:
```
STORAGE_BACKEND=s3
S3_ENDPOINT=http://minio:9000
S3_BUCKET=documind
S3_ACCESS_KEY=...
S3_SECRET_KEY=...
```
Nel pacchetto on-premise si attiva con il profilo `with-minio` (console web di MinIO sulla porta 9001). Per ambienti a singolo nodo il Filesystem Locale resta la scelta più semplice.

> La scelta del backend si applica ai nuovi upload. I documenti già caricati rimangono dov'erano.

## Informazioni sistema

Mostra la **versione buildata** dell'applicazione (derivata dal ref Git in fase di build) e lo stato di salute dei servizi (endpoint `/api/health`). Utile per verificare che front-end e back-end siano allineati dopo un aggiornamento.

---

# LLM Providers

## Provider LLM

Mostra tutti i provider linguistici disponibili con il loro stato (Online/Offline) e la latenza. Per ogni provider puoi:
- **Abilitare/Disabilitare** — escludi un provider per questo tenant senza rimuoverlo dal sistema
- **Configurare URL Ollama** — se usi Ollama, imposta l'URL di connessione:
  - `http://localhost:11434` — Ollama sul tuo PC in locale
  - `http://ollama:11434` — Ollama nel container Docker interno
  - `http://host.docker.internal:11434` — Ollama sul PC host, accesso da Docker

Nella card di Ollama puoi anche **scaricare** un modello indicandone il nome (es. `phi3:mini`, `llama3:8b`), seguirne l'avanzamento e **rimuoverlo** per liberare risorse.

## Copilot Guida

Configura l'assistente della **Guida** (il Copilot che risponde alle domande nella sezione Guida):
- **Provider** — quale motore usare (di default Ollama, per un funzionamento 100% locale).
- **Modello** — quando il provider è **Ollama**, il campo è una **tendina con i modelli effettivamente installati** (niente più nomi da digitare a mano, così si evitano errori come `phi3mini` al posto di `phi3:mini`). Se il modello configurato non è installato, viene segnalato.

> Il primo utilizzo dopo l'avvio può richiedere più tempo: il modello viene caricato in memoria "a freddo". Il timeout è configurabile (`COPILOT_TIMEOUT_MS`).

## Parametri LLM (input, output, creatività)

Regolano quanta parte del documento viene inviata all'LLM e come vengono controllate le risposte:

- **Parametri Validazione** — quanti caratteri del testo OCR vengono inviati all'LLM durante la **validazione**. Range 500–50.000 (default 3.000). Valori alti → più precisione, più costo/latenza; valori bassi → più veloce, possibile perdita di contesto.
- **Cap testo in estrazione** — limita i caratteri inviati all'LLM in fase di **estrazione** (strategia STANDARD). **0 = nessun limite** (testo completo). Utile per contenere il costo sui documenti lunghi.
- **Modalità Validazione LLM** — decide quando eseguire la chiamata di validazione:
  - **Sempre** (default) — esegue sempre la validazione AI.
  - **Auto** — esegue l'LLM solo se il template ha *business rules*; altrimenti restano regole template + controlli di compliance.
  - **Mai** — massimo risparmio, nessun controllo anti-allucinazione AI.

## Modelli per fase (ottimizzazione costi)

Assegna un modello LLM diverso a ciascuna fase della pipeline — **classificazione**, **generazione template**, **estrazione**, **validazione** — per ridurre i costi: un modello economico per le fasi semplici e quello più capace solo per l'estrazione. I modelli selezionabili provengono dal **Catalogo Modelli** definito dal SuperAdmin (con provider e prezzo). «Default» usa il modello globale. Il SuperAdmin può impostare anche un default globale per fase, valido per tutti i tenant (poi sovrascrivibile qui). Vedi *Monitoraggio costi → Ridurre i costi*.

---

# OCR Providers

## Motori OCR

Mostra i motori OCR disponibili:
- **Tesseract** — gratuito, locale, già incluso nel container. Ottimo per documenti standard.
- **Azure Document Intelligence** — a pagamento, eccellente per tabelle, fatture e layout complessi. Richiede `AZURE_DI_ENDPOINT` e `AZURE_DI_KEY` nel file `.env`.
  - È possibile configurare in un'apposita tendina il **Modello Azure DI** da utilizzare per il tenant corrente (es. `prebuilt-read`, `prebuilt-layout`, `prebuilt-invoice`). Il modello `prebuilt-layout` è ideale per mantenere l'integrità strutturale di documenti complessi.

Puoi abilitare/disabilitare ogni motore. Il sistema sceglie automaticamente il migliore se la modalità è "Automatica".

> **Nota:** i fogli **Excel** non passano dall'OCR — il testo è letto direttamente dalle celle.

---

# Analisi Forense

La scheda **Analisi Forense** raccoglie la configurazione del modulo forense (verifica di integrità e metadati all'upload, gate opt-in) e della **firma digitale PAdES**. Per il dettaglio delle funzioni vedi le guide *Analisi Forense* e *Firma digitale*.

---

# Security

## Documenti — permessi e Cestino

Regola cosa un utente **USER** può fare sui documenti che ha caricato lui, e la retention del Cestino:
- **Gestione dei propri documenti** — abilita gli USER a gestire i documenti caricati da loro.
- **Eliminazione dei propri documenti** — l'USER può eliminare i propri documenti (soft-delete → Cestino). L'eliminazione **definitiva** resta all'ADMIN.
- **Svuotamento automatico del Cestino** — dopo quanti giorni i documenti nel Cestino vengono cancellati definitivamente.

## API Key & Service Account

Genera chiavi API per integrazioni server-to-server (es. SAS Viya, sistemi documentali esterni). La chiave viene mostrata **una sola volta** al momento della creazione.

Usa la chiave nell'header HTTP: `Authorization: Bearer <chiave>` oppure `x-api-key: <chiave>`.

## Gestione Utenti & Ruoli

Crea, modifica ed elimina gli utenti del tenant:
- **Nuovo Utente** — imposta username, ruolo, dipartimento e progetto
- **Modifica** — aggiorna nome, ruolo e visibilità
- **Reset Password** — reimposta la password dell'utente
- **Forza scadenza password** — l'utente dovrà cambiarla al prossimo accesso
- **Export GDPR** — scarica tutti i dati dell'utente in formato JSON
- **Elimina** — soft delete reversibile

### Visibilità globale
Gli utenti con ruolo USER vedono **solo i propri documenti**. Abilita **"Consenti visibilità globale"** per permettere a un utente specifico di vedere tutti i documenti del tenant.
