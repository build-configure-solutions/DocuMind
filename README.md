# DocuMind

**Analisi documentale intelligente per la Pubblica Amministrazione**: OCR, classificazione,
estrazione dei dati, validazione, ricerca semantica e analisi forense dei documenti, in
un'unica piattaforma multi-ente che si installa nella propria infrastruttura.

> *English summary — DocuMind is an open-source document intelligence platform for public
> administrations: OCR, AI classification and field extraction, rule-based validation,
> semantic search (RAG), document forensics and digital signatures, multi-tenant and
> self-hosted. Built for Italian public-sector documents, with country packs for Romania
> and Spain. Licensed under Apache-2.0.*

---

## Cosa fa

DocuMind riceve documenti (PDF digitali, scansioni, immagini, fogli Excel), li legge, capisce
di che documento si tratta, ne estrae i dati e li controlla, lasciando all'operatore la
revisione dei casi dubbi.

| Fase | Cosa succede |
|---|---|
| **Analisi qualità** | Valuta la leggibilità del file e sceglie il percorso più economico (testo digitale, OCR locale o OCR cloud) |
| **OCR** | Tesseract in locale (gratuito, anche offline) o Azure Document Intelligence per tabelle e layout complessi |
| **Classificazione** | 73 tipologie della PA italiana (fatture, determine, DURC, contratti, DGUE, SAL, visure, policy NIS2…) |
| **Estrazione** | Campi strutturati per tipologia (soggetti, P.IVA/CF, CIG/CUP, importi, date…) con *skill* modificabili |
| **Validazione** | Regole deterministiche configurabili + validazione AI, con esito e motivazione |
| **Revisione** | Coda di revisione con approvazione/rifiuto e storico, per i documenti dubbi o anomali |
| **Ricerca e assistente** | Ricerca ibrida (semantica + parole chiave) e assistente che risponde citando i documenti |

E inoltre:

- **Batch da cartelle o storage cloud**: una cartella osservata elabora automaticamente i file che arrivano.
- **Analisi forense**: integrità dei PDF, firme digitali PAdES/CAdES con verifica eIDAS, metadati, analisi delle immagini.
- **Firma digitale** dei documenti elaborati.
- **Compliance NIS2** e registro dei rischi.
- **Costi sotto controllo**: costo per operazione, per ente e per ambito, scelta del modello per fase, simulatore di costi e preventivi.
- **Multi-ente**: ogni ente ha il proprio schema di database, utenti, ruoli e quote; una console SuperAdmin li governa.
- **Pack di paese**: Italia (default), Romania e Spagna — categorie, OCR e regole di validazione per paese.
- **Modelli a scelta**: Anthropic Claude, OpenAI, Azure OpenAI / AI Foundry, o modelli locali con Ollama.

## Architettura

```
                ┌──────────────┐
   Browser ───▶ │  frontend    │  React + Vite
                └──────┬───────┘
                       ▼
                ┌──────────────┐      ┌──────────────────────┐
                │  api         │─────▶│ PostgreSQL + pgvector │ (via PgBouncer, read-replica opzionale)
                └──────┬───────┘      └──────────────────────┘
                       │ code BullMQ        ▲
                       ▼                    │
   ┌──────────┐  ┌──────────┐  ┌───────────┴┐   ┌───────────────────┐
   │ watcher  │  │ worker×N │  │ scheduler  │   │ signature-verifier │ Python (pyHanko)
   └──────────┘  └──────────┘  └────────────┘   └───────────────────┘
        │              │
        ▼              ▼
   cartelle /      Redis · storage documenti (locale, S3/MinIO, Azure Blob) · LLM · OCR
   storage cloud
```

- **Backend**: Node.js 20, Express, Prisma (uno schema di sistema + uno schema per ente), BullMQ/Redis.
- **Ruoli separati**: `api`, `worker` (scalabile orizzontalmente), `watcher`, `scheduler`.
- **Frontend**: React 18, Vite, TanStack Query.
- **Ricerca**: pgvector con indice HNSW, ricerca ibrida con Reciprocal Rank Fusion.

## Avvio rapido

Requisiti: Docker con Docker Compose v2, circa 8 GB di RAM, una chiave API di un provider LLM
(oppure Ollama in locale).

```bash
git clone https://github.com/build-configure-solutions/DocuMind.git
cd DocuMind
cp .env.example .env
```

Nel file `.env` imposta almeno `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_SECRET` e la chiave
del provider LLM (es. `ANTHROPIC_API_KEY`). Poi:

```bash
# solo la prima volta: migrazioni, utente SuperAdmin e libreria dei template starter
docker compose -f docker-compose.2.0.yml -p documind --env-file .env --profile init run --rm init

# avvio
docker compose -f docker-compose.2.0.yml -p documind --env-file .env up -d --build
```

- Interfaccia: <http://localhost:3010>
- Console SuperAdmin: <http://localhost:3010/superadmin/login> — utente `admin`, password
  `admin123` (cambio obbligatorio al primo accesso). Da qui si crea il primo ente.
- Stato dell'API: <http://localhost:3011/api/health>

Per provarlo su un PC **senza compilare** (utile anche dietro un antivirus o un proxy che
ispeziona l'HTTPS, dove la build può fallire) usa le immagini pronte della sezione seguente con
`DOMAIN=localhost`: vedi
[*Prova in locale*](documentation/INSTALLAZIONE_PRODUZIONE.md#prova-in-locale).

### Installazione in produzione

Per un server raggiungibile da Internet ci sono **immagini pronte** su GitHub Container
Registry e un compose di produzione con **HTTPS automatico** (Caddy + Let's Encrypt), che
espone solo le porte 80/443:

```bash
cp .env.example .env && cat deploy/env.prod.example >> .env   # poi imposta DOMAIN, password, chiavi
docker compose -f docker-compose.2.0.yml -f docker-compose.prod.yml -p documind --env-file .env pull
docker compose -f docker-compose.2.0.yml -f docker-compose.prod.yml -p documind --env-file .env --profile init run --rm init
docker compose -f docker-compose.2.0.yml -f docker-compose.prod.yml -p documind --env-file .env up -d --no-build
```

Tutti i passaggi (requisiti, backup, aggiornamenti, sicurezza) sono in
[`documentation/INSTALLAZIONE_PRODUZIONE.md`](documentation/INSTALLAZIONE_PRODUZIONE.md).

### Avvio dai sorgenti

Opzioni, cartelle dei batch, prestazioni e scaling, read-replica, firma digitale, pack di
paese e problemi comuni sono in
[`documentation/AVVIO_DA_SORGENTI.md`](documentation/AVVIO_DA_SORGENTI.md).

## Documentazione

| Documento | Contenuto |
|---|---|
| [`documentation/INSTALLAZIONE_PRODUZIONE.md`](documentation/INSTALLAZIONE_PRODUZIONE.md) | Installazione con le immagini pronte e HTTPS: aggiornamenti, backup, problemi comuni |
| [`documentation/AVVIO_DA_SORGENTI.md`](documentation/AVVIO_DA_SORGENTI.md) | Build dai sorgenti, opzioni, prestazioni, firma digitale, pack di paese |
| [`documentation/RUNBOOK_SCALING.md`](documentation/RUNBOOK_SCALING.md) | Più worker e read-replica |
| [`documentation/DOCUMENTAZIONE_TECNICA.md`](documentation/DOCUMENTAZIONE_TECNICA.md) | Architettura, modello dati, API, pipeline, variabili d'ambiente |
| [`documentation/enterprise_api_manual.md`](documentation/enterprise_api_manual.md) | API Enterprise per integrare DocuMind con altri sistemi |
| [`CHANGELOG.md`](CHANGELOG.md) | Novità e note di rilascio |
| [`backend/src/help/docs/`](backend/src/help/docs/) | Guida utente (la stessa mostrata nell'app) |

## Stato del progetto

DocuMind è stato principalmente ideato per un utilizzo in contesti reali della Pubblica
Amministrazione italiana. Le interfacce e la documentazione sono in italiano. I pack per
Romania e Spagna sono nuovi e vanno validati su documenti reali di quei paesi.

## Servizi professionali

Il software è libero e gratuito. Per **installazione, configurazione, personalizzazione**
(tipologie documentali, regole di validazione, integrazioni con i sistemi dell'ente),
**formazione** e **supporto**: **Build & Configure Solutions Srl** — <becsolutions@outlook.it>.

## Contribuire

Segnalazioni e proposte sono benvenute: leggi [`CONTRIBUTING.md`](CONTRIBUTING.md). Per le
vulnerabilità di sicurezza segui invece [`SECURITY.md`](SECURITY.md).

## Licenza

Copyright © Build & Configure Solutions Srl. Distribuito con licenza
[Apache License 2.0](LICENSE). Vedi anche [`NOTICE`](NOTICE).
