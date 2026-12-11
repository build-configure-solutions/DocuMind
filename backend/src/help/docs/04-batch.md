---
id: batch
title: Elaborazione Batch
section: Funzionalità
order: 4
keywords: batch, cartella, monitorata, watch, automatico, blob, azure, output, json, polling, input, export, fascicoli, sottocartelle, struttura
---

# Elaborazione Batch

## Cos'è un batch job

Un **batch job** monitora automaticamente una sorgente (cartella locale o container Azure Blob) e processa ogni nuovo file che vi appare, senza intervento manuale. È ideale per flussi documentali ricorrenti (es. fatture mensili, DURC periodici).

## Dove si trova

Da DocuMind 4.0 l'**Elaborazione batch** è una voce di primo livello del menu laterale (sezione *Principale*, accanto a Workspaces). Richiede ruolo ADMIN o REVIEWER.

## Creare un nuovo batch job

Da **Elaborazione batch** clicca **Nuovo Batch** e imposta la catalogazione di destinazione (Dipartimento/Progetto) per i documenti che verranno elaborati.

> **Formati elaborati:** PDF, immagini (JPG, PNG, TIFF, BMP, WebP) e **fogli Excel .xlsx/.xlsm** (letti dalle celle, senza OCR). Vale sia per le cartelle locali sia per Azure Blob.

### Campi principali

- **Nome** — identificativo del batch (es. "Fatture Fornitori Q1")
- **Sorgente** — scegli tra Filesystem Locale o Azure Blob Storage
- **Struttura della cartella** (solo Filesystem Locale) — *Cartella di documenti* (tutti i file insieme) oppure *Cartella di fascicoli* (ogni sottocartella diventa un fascicolo del progetto — vedi sotto)
- **Provider LLM** — motore AI per la classificazione ed estrazione
- **Engine OCR** — motore per documenti scansionati (Automatico consigliato)
- **Template da utilizzare** — Automatico (l'LLM analizza il file e sceglie il template migliore) o un template specifico (forza l'uso di un template predefinito). **In modalità "Cartella di fascicoli" è sempre Automatico** (un fascicolo può contenere tipologie miste, quindi ogni documento viene classificato singolarmente): il campo viene disabilitato. Il template forzato resta utile solo per cartelle mono-tipologia (es. soli certificati APE).
- **Catalogazione** — Dipartimento/Progetto a cui assegnare i documenti elaborati. La modalità "Cartella di fascicoli" **richiede un Progetto**.

### Intelligent Routing e Ottimizzazione Costi
Se si lascia l'opzione **"Automatico"** nel campo Engine OCR e Method, la piattaforma applicherà un algoritmo di ottimizzazione e smistamento (Routing) per ogni singolo documento caricato in batch. 
Ad esempio, caricando una cartella con 100 file misti:
- **Ai PDF digitali** verrà applicata istantaneamente l'estrazione nativa del testo (Costo Zero, massima velocità).
- **Alle scansioni nitide** verrà applicato l'OCR di Tesseract (Costo Zero).
- **Solo ai documenti molto sfocati, frammentati o con tabelle complesse** (Qualità Sorgente < 60%) verrà applicato **Azure Document Intelligence**, ottimizzando così i costi cloud solo dove strettamente necessario.

## Sorgente: Filesystem Locale

Specifica il percorso della **cartella monitorata** nel container Docker (default: `/app/watch`). La cartella dell'host da montare si indica nel file `.env` (`WATCH_FOLDER_20` con lo stack `docker-compose.2.0.yml`).

Struttura delle sottocartelle create automaticamente:
```
/app/watch/
├── documento.pdf        ← file da elaborare
├── .processed/          ← file elaborati con successo
└── .failed/             ← file con errori
```

Configura la **Cartella Output JSON** per salvare i risultati (opzionale):
```
/app/output/
├── export_OK/           ← documenti approvati
│   ├── fattura_ocr.json
│   └── fattura_output.json
└── export_KO/           ← documenti con anomalie
```

### Modalità "Cartella di fascicoli"

Scegliendo **Cartella di fascicoli** come struttura, punti il batch alla cartella di un **progetto** organizzata in **sottocartelle, una per fascicolo**:

```
/app/watch/<progetto>/
├── Liquidazione SAL 3/      ← diventa il fascicolo "Liquidazione SAL 3"
│   ├── durc.pdf
│   ├── fattura.pdf
│   └── decreto.pdf
└── Certificati APE/         ← diventa il fascicolo "Certificati APE"
    ├── ape1.pdf
    └── ape2.pdf
```

- Ogni **sottocartella** (un livello) viene mappata a un **fascicolo del progetto**, **creato automaticamente** col nome della cartella se non esiste.
- I documenti al suo interno vengono **assegnati a quel fascicolo** (con progetto e dipartimento dedotti).
- L'**output JSON** viene a sua volta **suddiviso per fascicolo**: `<output>/<fascicolo>/export_OK|KO/...`.

## Sorgente: Azure Blob Storage

Richiede che Azure Blob Storage sia configurato in **Impostazioni → Storage Documenti**.

Il sistema fa **polling ogni 10 secondi** sulla cartella `input/` del container. Struttura automatica:

```
container: documind
├── input/               ← carica qui i file da elaborare
│   └── documento.pdf   ← rimosso dopo il download
└── output/
    ├── export_OK/       ← JSON dei documenti elaborati correttamente
    └── export_KO/       ← JSON dei documenti con anomalie
```

> I file vengono **eliminati da `input/`** dopo il download, per evitare riprocessamenti.

## Monitoraggio e controllo

- **Barra di progresso** — mostra elaborati, falliti, in attesa
- **Log di esecuzione** — espandibile per vedere lo stato di ogni documento in tempo reale
- **Pausa/Riprendi** — sospende temporaneamente il monitoraggio
- **Modifica** — aggiorna nome, output folder e opzioni di elaborazione

## File JSON di output

Per ogni documento elaborato vengono generati due file:

**`nomefile_ocr.json`** — testo grezzo estratto dall'OCR:
```json
{ "filename": "fattura.pdf", "ocr_result": "..." }
```

**`nomefile_output.json`** — campi strutturati + stato revisione:
```json
{
  "filename": "fattura.pdf",
  "extracted_fields": { "importo": "1.250,00", "fornitore": "Acme Srl" },
  "review_status": "APPROVED"
}
```

> In modalità **Cartella di fascicoli** questi file vengono raggruppati per fascicolo: `<output>/<fascicolo>/export_OK|KO/...` (sia su filesystem locale sia su Blob).
