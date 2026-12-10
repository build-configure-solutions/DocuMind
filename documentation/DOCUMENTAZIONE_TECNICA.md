# DocuMind AI — Documentazione Tecnica di Dettaglio

> Versione: 2.0 / 4.x · Data: 2026-11-30 · Autore: generato da Claude Code
>
> La **2.0** è la reingegnerizzazione della piattaforma e la **4.x** ne è la linea corrente: questo documento vale
> per entrambe. Ultime aggiunte: pack di paese Romania/Spagna con OCR e validazione per paese (§6.2, §6.4, §8).
>
> **Novità della linea 2.0** — split dei ruoli (api/worker/watcher/scheduler), PgBouncer,
> storage documenti astratto (local/Azure/S3-MinIO), pipeline-as-flow, read-replica, scaling
> orizzontale del worker e installer on-prem v2: documentate in modo organico nell'**Appendice
> B (§13)**. Le sezioni 1-12 descrivono il nucleo applicativo, **invariato** per l'operatore.

---

## Indice

1. [Introduzione e obiettivi](#1-introduzione-e-obiettivi)
2. [Architettura di sistema](#2-architettura-di-sistema)
   - 2.1 [Vista d'insieme](#21-vista-dinsieme)
   - 2.2 [Stack tecnologico](#22-stack-tecnologico)
   - 2.3 [Deployment e infrastruttura](#23-deployment-e-infrastruttura)
3. [Backend — Node.js / Express](#3-backend--nodejs--express)
   - 3.1 [Struttura dei moduli](#31-struttura-dei-moduli)
   - 3.2 [Configurazione e avvio](#32-configurazione-e-avvio)
   - 3.3 [Middleware](#33-middleware)
   - 3.4 [Multi-tenancy](#34-multi-tenancy)
   - 3.5 [Pipeline di elaborazione documenti](#35-pipeline-di-elaborazione-documenti)
   - 3.6 [Servizi AI/ML](#36-servizi-aiml)
   - 3.7 [Gestione code (BullMQ/Redis)](#37-gestione-code-bullmqredis)
   - 3.8 [API REST — Riferimento completo](#38-api-rest--riferimento-completo)
4. [Frontend — React 18 / Vite](#4-frontend--react-18--vite)
   - 4.1 [Struttura delle pagine](#41-struttura-delle-pagine)
   - 4.2 [State management](#42-state-management)
   - 4.3 [Comunicazione real-time](#43-comunicazione-real-time)
5. [Modello dati](#5-modello-dati)
   - 5.1 [Database di sistema (System DB)](#51-database-di-sistema-system-db)
   - 5.2 [Database tenant (Tenant DB)](#52-database-tenant-tenant-db)
   - 5.3 [Schema relazionale tenant](#53-schema-relazionale-tenant)
6. [Integrazione AI](#6-integrazione-ai)
   - 6.1 [Provider LLM](#61-provider-llm)
   - 6.2 [OCR](#62-ocr)
   - 6.3 [Embedding e ricerca semantica (RAG)](#63-embedding-e-ricerca-semantica-rag)
   - 6.4 [Strategia di prompting](#64-strategia-di-prompting)
7. [Sicurezza e autenticazione](#7-sicurezza-e-autenticazione)
8. [Configurazione — Variabili d'ambiente](#8-configurazione--variabili-dambiente)
9. [Manuale di utilizzo](#9-manuale-di-utilizzo)
   - 9.1 [Ruoli e permessi](#91-ruoli-e-permessi)
   - 9.2 [Dashboard](#92-dashboard)
   - 9.3 [Caricamento e processing documenti](#93-caricamento-e-processing-documenti)
   - 9.4 [Review e approvazione](#94-review-e-approvazione)
   - 9.5 [Template di estrazione](#95-template-di-estrazione)
   - 9.6 [Assistente AI (RAG Chat)](#96-assistente-ai-rag-chat)
   - 9.7 [Batch processing](#97-batch-processing)
   - 9.8 [Compliance e regole](#98-compliance-e-regole)
   - 9.9 [Gestione costi](#99-gestione-costi)
   - 9.10 [Amministrazione tenant](#910-amministrazione-tenant)
10. [Installazione e avvio](#10-installazione-e-avvio)
11. [Glossario](#11-glossario)
12. [Appendice A: Ottimizzazioni ed Efficienza](#12-appendice-a-ottimizzazioni-ed-efficienza-aggiornamento-performance)
13. [Appendice B: Linea 2.0 — Architettura scalabile](#13-appendice-b-linea-20--architettura-scalabile)

---

## 1. Introduzione e obiettivi

**DocuMind AI** è una piattaforma intelligente per la gestione e l'analisi automatica di documenti amministrativi della Pubblica Amministrazione italiana. Combina OCR avanzato, modelli linguistici di grandi dimensioni (LLM) e ricerca semantica vettoriale per automatizzare il ciclo di vita completo di un documento: dall'acquisizione all'estrazione strutturata dei dati, dalla validazione alla ricerca full-text basata sul significato.

### Obiettivi principali

| Obiettivo | Descrizione |
|---|---|
| **Automatizzazione** | Ridurre il lavoro manuale di indicizzazione, classificazione e data-entry dei documenti |
| **Accuratezza** | Estrarre campi chiave (importi, date, soggetti, codici CIG/CUP, ecc.) con LLM specializzati |
| **Compliance** | Verificare in modo deterministico la conformità dei documenti a regole di business configurabili |
| **Ricerca semantica** | Rispondere a domande in linguaggio naturale su corpus di documenti tramite RAG |
| **Multi-tenancy** | Supportare enti distinti (Comuni, Aziende Sanitarie, ecc.) con completo isolamento dei dati |
| **Tracciabilità costi** | Monitorare e ottimizzare i costi AI (token LLM, OCR cloud) |

### Categorie documentali supportate

La piattaforma riconosce e gestisce 19 tipologie di documenti PA:

> Fattura · Contratto · Atto amministrativo · Determina · Delibera · Ordinanza · Verbale · Lettera/Comunicazione · Relazione tecnica · Certificato · Permesso/Autorizzazione · Modulo/Domanda · Attestato di prestazione energetica (APE) · Progetto · Capitolato · Bando di gara · Ricevuta · Documento identità · Altro

---

## 2. Architettura di sistema

### 2.1 Vista d'insieme

```
┌──────────────────────────────────────────────────────────────────────┐
│                          CLIENT (Browser)                            │
│                  React 18 SPA · Vite · Zustand · React Query          │
└───────────────────────────┬──────────────────────────────────────────┘
                            │ HTTPS / WebSocket
┌───────────────────────────▼──────────────────────────────────────────┐
│                    BACKEND (Node.js / Express)                        │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────────────────┐ │
│  │  REST API   │  │  Socket.io   │  │      BullMQ Worker           │ │
│  │  (15 router)│  │  (real-time) │  │   (processing queue)         │ │
│  └──────┬──────┘  └──────┬───────┘  └──────────────┬───────────────┘ │
│         │                │                          │                 │
│  ┌──────▼──────────────────────────────────────────▼───────────────┐ │
│  │                     Services Layer                               │ │
│  │  Pipeline · Classifier · Extractor · Validator · Assistant      │ │
│  │  EmbeddingService · CostManager · ComplianceService             │ │
│  └──────────────┬──────────────────────────────────────────────────┘ │
│                 │                                                     │
│  ┌──────────────▼────────────────────────────────────────────────┐   │
│  │                   Abstraction Layers                           │   │
│  │   LLMProvider (Claude / OpenAI / Ollama)                       │   │
│  │   OCREngine   (Tesseract / Azure Document Intelligence)        │   │
│  └──────────────┬────────────────────────────────────────────────┘   │
└─────────────────┼────────────────────────────────────────────────────┘
                  │
        ┌─────────┴──────────────────────────────────────────┐
        │              Infrastruttura dati                    │
        │  PostgreSQL 16 + pgVector  ·  Redis  ·  Azure Blob  │
        └─────────────────────────────────────────────────────┘
```

**Flusso dati principale:**

1. L'utente carica un documento (PDF / immagine) tramite l'interfaccia React.
2. Il backend salva il file (locale o Azure Blob) e crea il record `Document`.
3. Un job BullMQ mette in coda l'elaborazione; il `pipelineOrchestrator` esegue i passi sequenziali.
4. I progressi vengono trasmessi in real-time via Socket.io al frontend.
5. I dati estratti e validati sono disponibili per review manuale e per l'assistente RAG.

---

### 2.2 Stack tecnologico

| Livello | Tecnologia | Versione | Note |
|---|---|---|---|
| **Runtime backend** | Node.js | 20 LTS | ESM + CommonJS |
| **Framework HTTP** | Express | 4.21 | REST + WebSocket upgrade |
| **ORM** | Prisma | 6.4 | Multi-schema, PostgreSQL |
| **Database** | PostgreSQL | 16 + pgVector | Vettori 1536-dim per RAG |
| **Code asincrona** | BullMQ | 5.73 | Redis-backed job queue |
| **Real-time** | Socket.io | 4.8 | Namespace per tenant |
| **Autenticazione** | JWT + LDAP | — | `jsonwebtoken` + `ldapjs` |
| **Logging** | Pino | 9.5 | JSON structured logging |
| **Frontend** | React | 18.3 | Hooks, Suspense |
| **Build tool** | Vite | 6 | HMR, code splitting |
| **State mgmt** | Zustand | 5 | Minimal store |
| **Data fetching** | TanStack Query | 5 | Cache, refetch |
| **Grafici** | Recharts | 2.15 | Dashboard analytics |
| **Icone** | Lucide React | 0.468 | SVG icon set |
| **Containerizzazione** | Docker / Compose | — | Orchestration completa |
| **LLM primario** | Anthropic Claude | Sonnet 4 | Via SDK o Azure AI Foundry |
| **LLM secondario** | OpenAI GPT-4o | — | Fallback / Embedding |
| **LLM locale** | Ollama | — | Privacy on-premises |
| **OCR locale** | Tesseract.js | 5.1 | Documenti semplici |
| **OCR cloud** | Azure Document Intelligence | — | Documenti complessi |
| **Storage file** | File system / Azure Blob | — | Configurabile |
| **Embedding** | text-embedding-ada-002 | — | 1536 dimensioni |

---

### 2.3 Deployment e infrastruttura

`docker-compose.yml` orchestra 6 servizi:

```
┌─────────────────────────────────────────────────────────────┐
│                     documind-network                        │
│                                                             │
│  ┌──────────┐   ┌──────────┐   ┌──────────┐   ┌─────────┐  │
│  │ postgres │   │  redis   │   │ backend  │   │frontend │  │
│  │  :5432   │   │  :6379   │   │  :3001   │   │  :3000  │  │
│  │ pgvector │   │          │   │ Node.js  │   │  Nginx  │  │
│  └──────────┘   └──────────┘   └──────────┘   └─────────┘  │
│                                                             │
│  ┌──────────┐   ┌──────────┐                               │
│  │  ollama  │   │   ldap   │   (servizi opzionali)         │
│  │ :11434   │   │  :389    │                               │
│  └──────────┘   └──────────┘                               │
└─────────────────────────────────────────────────────────────┘
```

- **Health checks** su tutti i servizi; il backend attende postgres prima di avviarsi.
- **Volumi persistenti**: `pgdata`, `redis_data`, `uploads`, `ollama_data`, config LDAP.
- **Variabili d'ambiente** iniettate dal file `.env` alla radice del progetto.

---

## 3. Backend — Node.js / Express

### 3.1 Struttura dei moduli

```
backend/src/
├── index.js                    # Entry point: Express, Socket.io, BullMQ worker
├── config/
│   ├── env.js                  # Caricamento .env con validazione
│   ├── database.js             # Prisma client system & factory tenant
│   ├── logger.js               # Configurazione Pino (livello, formato)
│   └── queue.js                # Inizializzazione BullMQ + connessione Redis
├── context.js                  # AsyncLocalStorage per contesto tenant
├── middleware/
│   ├── auth.js                 # Verifica JWT; espone req.user
│   ├── tenantMiddleware.js     # Risolve tenant da header; crea client DB
│   ├── upload.js               # Multer: filtro MIME, limiti dimensione
│   ├── rateLimiter.js          # express-rate-limit
│   └── errorHandler.js        # Handler centralizzato degli errori
├── routes/                     # 15 file router (vedi §3.8)
├── services/
│   ├── llm/                    # Astrazione provider LLM
│   ├── ocr/                    # Astrazione engine OCR
│   ├── pipelineOrchestrator.js
│   ├── documentRouter.js
│   ├── classifierService.js
│   ├── templateAgent.js
│   ├── extractorService.js
│   ├── validationAgent.js
│   ├── assistantService.js
│   ├── embeddingService.js
│   ├── chunkingService.js
│   ├── qualityAnalyzer.js
│   ├── costManager.js
│   ├── complianceService.js
│   ├── authService.js
│   ├── tenantManager.js
│   ├── blobStorageService.js
│   └── folderWatcher.js
└── utils/
    ├── constants.js            # Categorie, prezzi, soglie
    ├── fileDetector.js         # PDF vs immagine
    ├── imageAnalyzer.js        # DPI, rumore, contrasto
    ├── tokenCounter.js         # Conteggio token (tiktoken)
    ├── fileHash.js             # SHA-256 per deduplicazione
    └── paSystemPrompt.js       # System prompt PA dominio
```

### 3.2 Configurazione e avvio

Il file `index.js` segue questa sequenza all'avvio:

```
1. env.js       → carica .env, valida variabili obbligatorie
2. database.js  → inizializza Prisma system client
3. logger.js    → configura Pino con request/response logging
4. queue.js     → connette Redis, registra worker BullMQ
5. Express app  → CORS, body-parser (50 MB), rate limiter
6. Socket.io    → attaccato all'HTTP server
7. Routes       → registro 15 router su /api/*
8. Health check → GET /api/health  (liveness)
                  GET /api/health/ready  (readiness: DB + Redis)
9. HTTP listen  → porta BACKEND_PORT (default 3001)
10. FolderWatcher→ avvia monitoraggio WATCH_FOLDER per batch
```

### 3.3 Middleware

| Middleware | File | Funzione |
|---|---|---|
| `auth` | `middleware/auth.js` | Verifica JWT nell'header `Authorization: Bearer <token>`; popola `req.user` con id, role, tenantSlug |
| `tenantMiddleware` | `middleware/tenantMiddleware.js` | Legge `x-tenant-slug` dalla request; carica il Prisma client del tenant; inietta nel contesto AsyncLocalStorage |
| `upload` | `middleware/upload.js` | Multer: accetta PDF e immagini (JPEG, PNG, TIFF, WEBP); limite 50 MB per file, max 10 file per richiesta |
| `rateLimiter` | `middleware/rateLimiter.js` | 100 richieste / 15 min per IP; esclude health check |
| `errorHandler` | `middleware/errorHandler.js` | Cattura tutti gli errori, normalizza la risposta JSON `{ error, message, details }`, logga via Pino |

### 3.4 Multi-tenancy

DocuMind adotta un modello **schema-per-tenant** su un singolo cluster PostgreSQL.

```
PostgreSQL cluster
├── schema: public           → Tenant, SuperAdmin, SystemSettings
├── schema: tenant_comune_X  → User, Document, Template, … (ente X)
├── schema: tenant_asl_Y     → User, Document, Template, … (ente Y)
└── schema: tenant_regione_Z → …
```

**Flusso di risoluzione tenant:**

```
Request  →  tenantMiddleware
              │
              ├─ legge header x-tenant-slug
              ├─ cerca tenant su System DB (cache in memoria)
              ├─ crea Prisma client → schema: tenant_<slug>
              └─ inietta in AsyncLocalStorage (context.js)
                    │
                    └─ qualsiasi service usa getTenantClient()
                       per accedere al DB isolato
```

**Provisioning nuovo tenant** (via `tenantManager.js`):
1. Crea record `Tenant` su System DB.
2. Esegue `CREATE SCHEMA tenant_<slug>`.
3. Esegue `prisma migrate deploy` sul nuovo schema.
4. (Opzionale) Seed dati iniziali.

### 3.5 Pipeline di elaborazione documenti

Il `pipelineOrchestrator.js` coordina 7 passi sequenziali. Ogni passo registra un `ProcessingLog` con stato, durata e costo.

```
┌─────────────────────────────────────────────────────────────────┐
│                  PIPELINE DI ELABORAZIONE                        │
│                                                                  │
│  [1] QUALITY ANALYSIS                                            │
│       DPI · rumore · contrasto · skew · handwriting · tabelle   │
│       → qualityScore (0-100) · complexityLevel (LOW/MED/HIGH)   │
│                   │                                              │
│  [2] TEXT EXTRACTION / ROUTING                                   │
│       isDigital?  ─YES→  pdf-parse (gratis)                     │
│                   ─ NO→  documentRouter decide:                  │
│                          · complexityLevel=LOW → Tesseract       │
│                          · handwriting/tabelle → Azure DI        │
│                          · HYBRID → entrambi + merge             │
│                   │                                              │
│  [3] CLASSIFICATION                                              │
│       LLM analizza testo (max 3000 char)                         │
│       → categoria (1 di 19) + confidence                         │
│       → se confidence < 0.7 → reviewStatus = UNDER_EVALUATION   │
│                   │                                              │
│  [4] TEMPLATE GENERATION (solo se manca template)               │
│       templateAgent chiede a LLM di generare schema JSON        │
│       con campi da estrarre per la categoria rilevata            │
│                   │                                              │
│  [5] FIELD EXTRACTION                                            │
│       extractorService usa template + prompt categoria-specifico │
│       → extractedFields (JSON strutturato)                       │
│       Strategie: AUTO · SCHEMA_ONLY · TEMPLATE_STRICT · HYBRID  │
│                   │                                              │
│  [6] VALIDATION                                                  │
│       validationAgent:                                           │
│         a. Regole template (JSON schema)                         │
│         b. Validazione LLM context-aware                         │
│         c. ComplianceService (regole deterministiche)            │
│       → validationStatus · validationResults (JSON)             │
│                   │                                              │
│  [7] EMBEDDING                                                   │
│       chunkingService → ~500 token chunks                        │
│       embeddingService → text-embedding-ada-002                  │
│       → pgVector (DocumentChunk) per RAG                         │
└─────────────────────────────────────────────────────────────────┘
```

**Stato del documento durante la pipeline:**

```
UPLOADED → PROCESSING → COMPLETED
                     ↘ FAILED
                     ↘ REVIEW_NEEDED  (bassa confidenza)
```

**Stato di revisione (reviewStatus):**

```
NONE → UNDER_EVALUATION → UNDER_REVIEW → APPROVED
                                       ↘ REJECTED → ciclo (max 5)
                       BATCH_ANOMALY  (severity=anomaly in compliance)
```

### 3.6 Servizi AI/ML

#### LLM Provider (Abstraction Layer)

```javascript
// services/llm/LLMProvider.js  (classe base astratta)
class LLMProvider {
  async complete(prompt, options)      // completamento testo libero
  async completeJSON(prompt, schema)  // risposta JSON strutturata
  async countTokens(text)
  async estimateCost(inputTokens, outputTokens)
}
```

I tre provider concreti implementano questa interfaccia:

| Provider | File | Modello default | Note |
|---|---|---|---|
| `ClaudeProvider` | `claudeProvider.js` | `claude-sonnet-4-20250514` | Supporta tool use, vision, streaming |
| `OpenAIProvider` | `openaiProvider.js` | `gpt-4o-mini` | Usato anche per embedding |
| `OllamaProvider` | `ollamaProvider.js` | `llama3:8b` | HTTP locale, nessun costo token |

La selezione avviene tramite `providerFactory.js` in base alla variabile `DEFAULT_LLM_PROVIDER`.

#### OCR Engine (Abstraction Layer)

```javascript
// services/ocr/OCREngine.js  (classe base astratta)
class OCREngine {
  async extractText(filePath, options)   // → { text, confidence, pages }
  async estimateCost(filePath)
}
```

| Engine | File | Accuratezza | Costo |
|---|---|---|---|
| `TesseractEngine` | `tesseractEngine.js` | Media | Gratuito |
| `AzureDIEngine` | `azureDIEngine.js` | Alta (tabelle, handwriting) | $0.001/pag (Read) · $0.01/pag (prebuilt) |

La scelta dell'engine è determinata da `documentRouter.js` in base all'analisi qualità:

```
qualityScore < 50 OR handwriting OR tables  →  AzureDI
qualityScore ≥ 50 AND semplice              →  Tesseract
forceHybrid                                 →  entrambi + merge
```

#### Quality Analyzer

`qualityAnalyzer.js` usa `sharp` per analizzare le immagini:
- **DPI stimato** dal rapporto pixels/dimensione A4
- **Noise level** tramite deviazione standard dei pixel
- **Contrast ratio** tramite distribuzione dell'istogramma
- **Skew detection** (rotazione della pagina)
- **Handwriting detection** via pattern ad alta frequenza spaziale
- **Table detection** via analisi delle linee rette orizzontali/verticali

Output: `qualityScore (0-100)`, `complexityLevel (LOW/MEDIUM/HIGH)`, `qualityDetails (JSON)`.

#### Cost Manager

`costManager.js` tiene traccia di ogni operazione AI:

```javascript
// Prezzi in costanti (constants.js)
LLM_PRICING = {
  'claude-sonnet-4': { input: 3.00, output: 15.00 },  // $/1M token
  'gpt-4o-mini':     { input: 0.15, output: 0.60 },
  'text-embedding-ada-002': { input: 0.10, output: 0 }
}
OCR_PRICING = {
  'tesseract':  0.00,   // gratuito
  'azure_read': 0.001,  // $/pag
  'azure_prebuilt': 0.01
}
```

Per ogni elaborazione crea un record `CostRecord` con provider, modello, token in/out, costo calcolato.

### 3.7 Gestione code (BullMQ/Redis)

```
Upload documento
      │
      ▼
BullMQ Queue "document-processing"
      │
      ▼
Worker (1 job alla volta per default)
      │
      ├─ job.data = { documentId, tenantSlug, options }
      ├─ chiama pipelineOrchestrator.process(documentId)
      ├─ emette eventi Socket.io: "pipeline:step", "pipeline:done"
      └─ in caso di errore: retry (max 3) → stato FAILED
```

Il batch processing usa la stessa coda: il `folderWatcher.js` (Chokidar) aggiunge un job per ogni nuovo file trovato nella `WATCH_FOLDER`.

### 3.8 API REST — Riferimento completo

Tutte le route richiedono `Authorization: Bearer <JWT>` tranne `/api/auth/login` e `/api/health`.
Le route admin richiedono `role = ADMIN`; le super-admin richiedono autenticazione come `SuperAdmin`.

---

#### `/api/auth` — Autenticazione

| Metodo | Path | Auth | Descrizione |
|---|---|---|---|
| `POST` | `/login` | No | Login username/password → `{ token, user }` |
| `POST` | `/ldap-login` | No | Login LDAP → `{ token, user }` |
| `GET` | `/me` | JWT | Profilo utente corrente |
| `POST` | `/setup` | SuperAdmin JWT | Setup iniziale tenant (primo utente admin) |
| `POST` | `/change-password` | JWT | Cambio password |

---

#### `/api/documents` — Gestione documenti

| Metodo | Path | Auth | Descrizione |
|---|---|---|---|
| `POST` | `/upload` | JWT | Upload file (multipart/form-data, max 10 file) |
| `GET` | `/` | JWT | Lista documenti (filtri: status, category, dateFrom, dateTo, search, page, limit) |
| `GET` | `/:id` | JWT | Dettaglio documento con extractedFields e logs |
| `GET` | `/:id/export` | JWT | Export ZIP con JSON risultati |
| `GET` | `/queue-counts` | JWT | Contatori per reviewStatus (badge tab) |
| `PATCH` | `/:id` | JWT | Aggiorna metadati (categoria, note, assegnazione) |
| `DELETE` | `/:id` | ADMIN | Elimina documento |

**Body upload:**
```
Content-Type: multipart/form-data
files[]        - file(s)
dipartimentoId - (opzionale) UUID
progettoId     - (opzionale) UUID
autoProcess    - boolean (default true)
```

---

#### `/api/processing` — Pipeline

| Metodo | Path | Auth | Descrizione |
|---|---|---|---|
| `POST` | `/:id/start` | JWT | Avvia pipeline completa |
| `POST` | `/:id/rerun` | JWT | Ri-esegui da passo specifico (`body.fromStep`) |
| `GET` | `/:id/progress` | JWT | Stato corrente dei passi pipeline |
| `GET` | `/:id/logs` | JWT | Storico `ProcessingLog` |
| `PATCH` | `/:id/extraction` | REVIEWER | Override manuale campi estratti |

---

#### `/api/classification` — Classificazione

| Metodo | Path | Auth | Descrizione |
|---|---|---|---|
| `POST` | `/:id/classify` | JWT | Ri-classifica documento |
| `POST` | `/:id/review` | REVIEWER | Override manuale categoria |
| `GET` | `/stats` | JWT | Distribuzione per categoria |

---

#### `/api/templates` — Template

| Metodo | Path | Auth | Descrizione |
|---|---|---|---|
| `GET` | `/` | JWT | Lista template (filtro per categoria) |
| `GET` | `/:id` | JWT | Dettaglio template con schema JSON |
| `POST` | `/` | REVIEWER | Crea template manuale |
| `PATCH` | `/:id` | REVIEWER | Aggiorna template |
| `DELETE` | `/:id` | ADMIN | Elimina template |
| `POST` | `/:id/clone` | REVIEWER | Clona template |

---

#### `/api/validation` — Validazione e compliance

| Metodo | Path | Auth | Descrizione |
|---|---|---|---|
| `POST` | `/:id/validate` | JWT | Esegui validazione documento |
| `GET` | `/rules` | JWT | Lista regole compliance attive |
| `POST` | `/rules` | ADMIN | Crea regola |
| `PATCH` | `/rules/:id` | ADMIN | Aggiorna regola |
| `DELETE` | `/rules/:id` | ADMIN | Elimina regola |

---

#### `/api/assistant` — Chat RAG

| Metodo | Path | Auth | Descrizione |
|---|---|---|---|
| `POST` | `/chat` | JWT | Invia messaggio; risposta con contesto da pgVector |
| `GET` | `/sessions` | JWT | Lista sessioni di chat |
| `GET` | `/history/:sessionId` | JWT | Storico messaggi sessione |
| `DELETE` | `/history/:sessionId` | JWT | Cancella sessione |

**Body chat:**
```json
{
  "message": "Quali fatture superano 10.000 euro nel 2024?",
  "sessionId": "uuid-opzionale",
  "documentId": "uuid-opzionale"
}
```

---

#### `/api/dashboard` — Analytics

| Metodo | Path | Descrizione |
|---|---|---|
| `GET` | `/stats` | Totale documenti, categorie, costi ultimi 30gg |
| `GET` | `/distribution` | Breakdown per categoria |
| `GET` | `/recent-docs` | Ultimi 10 documenti |
| `GET` | `/costs` | Andamento costi (30d / 90d / 1y) |
| `GET` | `/queue-status` | Stato coda elaborazione |

---

#### `/api/costs` — Costi AI

| Metodo | Path | Descrizione |
|---|---|---|
| `GET` | `/summary` | Totale per periodo (`?period=30d|90d|1y`) |
| `GET` | `/breakdown` | Per provider e modello |
| `GET` | `/records` | Log dettagliato `CostRecord` |
| `GET` | `/export` | Export CSV |

---

#### `/api/batch` — Batch processing

| Metodo | Path | Auth | Descrizione |
|---|---|---|---|
| `POST` | `/jobs` | JWT | Crea BatchJob (watch folder) |
| `GET` | `/jobs` | JWT | Lista job con progresso |
| `GET` | `/jobs/:id` | JWT | Dettaglio job + documenti |
| `PATCH` | `/jobs/:id` | JWT | Pausa/riprendi job |
| `DELETE` | `/jobs/:id` | ADMIN | Cancella job |

---

#### `/api/admin` — Amministrazione tenant

| Metodo | Path | Auth | Descrizione |
|---|---|---|---|
| `GET/POST` | `/users` | ADMIN | Lista / crea utenti |
| `PATCH/DELETE` | `/users/:id` | ADMIN | Modifica / disattiva utente |
| `GET/POST` | `/dipartimenti` | ADMIN | Lista / crea dipartimenti |
| `GET/POST` | `/progetti` | ADMIN | Lista / crea progetti |

---

#### `/api/superadmin` — Gestione multi-tenant

| Metodo | Path | Auth | Descrizione |
|---|---|---|---|
| `GET/POST` | `/tenants` | SuperAdmin | Lista / crea tenant (provision schema) |
| `PATCH/DELETE` | `/tenants/:id` | SuperAdmin | Aggiorna / elimina tenant |
| `GET/PATCH` | `/system-settings` | SuperAdmin | Leggi / aggiorna config di sistema |

---

## 4. Frontend — React 18 / Vite

### 4.1 Struttura delle pagine

```
frontend/src/
├── main.jsx           # mount React root
├── App.jsx            # BrowserRouter + route protette
├── pages/
│   ├── LoginPage.jsx          # Form login / LDAP
│   ├── DashboardPage.jsx      # KPI cards + grafici Recharts
│   ├── DocumentsPage.jsx      # Tabella documenti + filtri + tab per status
│   ├── ProcessingPage.jsx     # Monitor pipeline (step stepper + logs real-time)
│   ├── ReviewPage.jsx         # Workflow review: approva / rifiuta / feedback
│   ├── TemplatesPage.jsx      # CRUD template di estrazione
│   ├── CostsPage.jsx          # Analytics costi AI
│   ├── AssistantPage.jsx      # Chat RAG con streaming risposta
│   ├── SearchPage.jsx         # Ricerca full-text + semantica
│   ├── CatalogPage.jsx        # Navigazione per categoria
│   ├── BatchPage.jsx          # Configurazione batch job
│   ├── CompliancePage.jsx     # Gestione regole compliance
│   ├── SettingsPage.jsx       # Preferenze utente
│   └── SuperAdminPage.jsx     # Gestione tenant e utenti (solo SuperAdmin)
├── components/
│   ├── layout/
│   │   ├── MainLayout.jsx     # Shell con sidebar + header
│   │   ├── Header.jsx         # Barra top con breadcrumb e profilo
│   │   └── Sidebar.jsx        # Navigazione laterale con badge notifiche
│   ├── PipelineStepper.jsx    # Visualizzazione passi pipeline
│   ├── CatalogSelector.jsx    # Selettore categoria dropdown
│   └── ErrorBoundary.jsx      # Fallback UI per eccezioni React
├── stores/
│   ├── authStore.js           # Token JWT, dati utente, logout
│   └── uiStore.js             # Toast, modal, loading states
└── api/
    ├── client.js              # fetch wrapper con auth header auto-inject
    └── socket.js              # Socket.io client con riconnessione automatica
```

### 4.2 State management

**Zustand — `authStore.js`:**
```javascript
{
  token: string | null,
  user: { id, username, role, tenantSlug, permissions },
  login(token, user),
  logout(),
  isAuthenticated: boolean
}
```

**Zustand — `uiStore.js`:**
```javascript
{
  toasts: [],
  addToast(message, type),   // success | error | info
  removeToast(id),
  modals: {},
  openModal(name),
  closeModal(name)
}
```

**TanStack Query:** Gestisce il server state (cache, revalidation, prefetch). Ogni endpoint API ha un proprio query key. La cache viene invalidata automaticamente dopo mutazioni (upload, approve, ecc.).

### 4.3 Comunicazione real-time

`socket.js` si connette a `ws://backend:3001` con riconnessione automatica.

| Evento Socket.io | Direzione | Descrizione |
|---|---|---|
| `pipeline:step` | server → client | Aggiornamento singolo passo pipeline (step, status, duration, cost) |
| `pipeline:done` | server → client | Pipeline completata per documento |
| `pipeline:error` | server → client | Errore fatale nella pipeline |
| `batch:progress` | server → client | Avanzamento batch job (processedFiles / totalFiles) |
| `document:status` | server → client | Cambio reviewStatus |

---

## 5. Modello dati

### 5.1 Database di sistema (System DB)

Schema `public` — dati globali dell'installazione.

```
Tenant
├── id            UUID PK
├── slug          String UNIQUE  (es. "comune-milano")
├── nome          String
├── tipo          String         (Comune, ASL, Regione, …)
├── codiceFiscale String
├── dbSchema      String         (es. "tenant_comune_milano")
├── ldapUrl       String?
├── ldapBindDn    String?
├── ldapSearchBase String?
├── ldapFilter    String?
├── isActive      Boolean
└── createdAt/updatedAt DateTime

SuperAdmin
├── id            UUID PK
├── username      String UNIQUE
├── passwordHash  String
├── isActive      Boolean
└── lastLogin/createdAt/updatedAt DateTime

SystemSettings
├── id    UUID PK
├── key   String UNIQUE   (es. "SYSTEM_FEATURE_FLAGS")
├── value Json
└── updatedAt DateTime
```

### 5.2 Database tenant (Tenant DB)

Schema `tenant_<slug>` — dati completamente isolati per ente.

#### User

```
id, username*, displayName, email, ldapDn
role: ADMIN | REVIEWER | USER
passwordHash?           -- fallback se no LDAP
canViewAllDocuments     -- visibilità cross-dipartimento
dipartimentoId?, progettoId?
isActive, lastLogin, createdAt, updatedAt
```

#### Document (entità centrale)

```
-- File
id, filename, originalName, mimeType, fileSize
filePath, blobUrl?, fileHash (SHA-256 dedup)
isDigital, pageCount

-- Status
status: UPLOADED|PROCESSING|COMPLETED|FAILED|REVIEW_NEEDED
uploadedById, uploadedAt, updatedAt

-- Qualità & classificazione
qualityScore, complexityLevel, qualityDetails (JSON)
autoCategory, autoConfidence (0-1)
manualCategory?, finalCategory
reviewedById?, reviewedAt?

-- Elaborazione
routingMethod: OCR|LLM|HYBRID
ocrEngine?, llmProvider?, llmModel?
lastExtractionStrategy
rawText, extractedFields (JSON)
estimatedCost, processingCost, tokenCount, processingTime

-- Validazione
validationStatus: PENDING|PASSED|FAILED|WARNINGS
validationResults (JSON)

-- Review workflow
reviewStatus: NONE|UNDER_EVALUATION|UNDER_REVIEW|APPROVED|REJECTED|BATCH_ANOMALY
reviewCycles (max 5)

-- Embedding
embedding Vector(1536)?
dipartimentoId?, progettoId?
```

#### DocumentChunk

```
id, documentId FK, chunkIndex
content Text
embedding Vector(1536)
metadata JSON
```

#### DocumentTemplate

```
id, name, category
extractionSchema JSON     -- struttura campi da estrarre
validationRules JSON      -- regole di validazione
promptTemplate Text       -- prompt specifico per LLM
businessRules Text
isAutoGenerated, isActive
version, extractionStrategy
createdAt, updatedAt
```

#### ChatMessage

```
id, userId FK, documentId? FK, sessionId
role: user | assistant
content Text
metadata JSON
createdAt
```

#### ProcessingLog

```
id, documentId FK
step: quality_analysis|text_extraction|classification|
      template_generation|field_extraction|validation|embedding
status: pending|running|completed|failed|skipped
details JSON, duration (ms), cost, provider
createdAt
```

#### CostRecord

```
id, documentId FK, userId FK
operation: classification|extraction|embedding|ocr_tesseract|ocr_azure_di
provider, model
inputTokens, outputTokens, totalCost
createdAt
```

#### ComplianceControl

```
id, name, description
category?              -- null = si applica a tutte le categorie
fieldPath              -- es. "importoTotale" o "intestazione.partitaIva"
operator: not_null|equals|not_equals|gt|lt|gte|lte|regex|contains|not_contains
value                  -- valore di confronto
severity: warning|error|anomaly
enabled
createdAt, updatedAt
```

#### Altre entità

```
Dipartimento   -- id, codice*, nome
Progetto       -- id, codice, nome, descrizione, cup, cig, dipartimentoId FK
BatchJob       -- id, name, sourceType, watchFolder, outputFolder
               -- status, totalFiles, processedFiles, failedFiles
               -- dipartimentoId?, progettoId?, processingOpts JSON
DocumentFeedback -- id, documentId FK, authorId FK, message, action, createdAt
ComplianceResult -- id, documentId FK, controlId FK, passed, actualValue, message
```

### 5.3 Schema relazionale tenant

```
Dipartimento ──< Progetto
     │                │
     └──< Document >──┘
              │
              ├──< DocumentChunk
              ├──< ProcessingLog
              ├──< CostRecord
              ├──< ComplianceResult ──> ComplianceControl
              ├──< ChatMessage ──> User
              └──< DocumentFeedback ──> User

User ──> Dipartimento
User ──> Progetto
Document ──> DocumentTemplate
Document ──> User (uploadedBy, reviewedBy)
```

---

## 6. Integrazione AI

### 6.1 Provider LLM

#### Selezione automatica

```javascript
// services/llm/providerFactory.js
function createProvider(providerName) {
  switch (providerName || process.env.DEFAULT_LLM_PROVIDER) {
    case 'claude':  return new ClaudeProvider()
    case 'openai':  return new OpenAIProvider()
    case 'ollama':  return new OllamaProvider()
  }
}
```

#### ClaudeProvider

- Usa `@anthropic-ai/sdk` v0.39
- Supporta `tool_use` per l'assistente (max 3 loop iterazioni)
- Supporta input multimodale (immagini base64 per documenti scansionati)
- Routing automatico verso Azure AI Foundry se `AZURE_AI_FOUNDRY_ENDPOINT` è configurato
- Modello default: `claude-sonnet-4-20250514`

#### OpenAIProvider

- Usa `openai` v4.82
- Usato anche per embedding (`text-embedding-ada-002`)
- Supporta Azure OpenAI via `AZURE_OPENAI_ENDPOINT`

#### OllamaProvider

- HTTP diretto a `OLLAMA_BASE_URL/api/generate`
- Modello configurabile (`OLLAMA_DEFAULT_MODEL`)
- Costo zero token; latenza dipende dall'hardware locale
- Adatto per test, ambienti air-gapped, o dati sensibili

### 6.2 OCR

#### TesseractEngine

```javascript
// Lingua: dal profilo del paese (ita+eng | ron+eng | spa+eng), OCR_LANGUAGES la sovrascrive
// Modelli: CDN jsdelivr al primo uso, oppure da disco con TESSERACT_LANG_PATH (offline)
// Output: testo + confidence (0-100)
// Limitazioni: bassa qualità su handwriting, tabelle complesse
```

#### AzureDIEngine

```javascript
// Endpoint: AZURE_DI_ENDPOINT
// Modelli supportati: prebuilt-layout (default), prebuilt-read, prebuilt-invoice, …
// Output: testo + struttura tabelle + posizioni bounding box
// Costo: $0.001/pag (Read) → $0.01/pag (prebuilt-invoice, ecc.)
```

### 6.3 Embedding e ricerca semantica (RAG)

**Pipeline embedding:**

```
Documento completo
        │
        ▼
chunkingService.chunk(text, { maxTokens: 500, overlap: 50 })
        │
        ▼
DocumentChunk[] (con metadata: documentId, chunkIndex, category)
        │
        ▼
embeddingService.embed(chunks[].content)
  → OpenAI text-embedding-ada-002 (batch di 100 chunk max)
        │
        ▼
pgVector INSERT DocumentChunk.embedding VECTOR(1536)
```

**Pipeline RAG (assistente):**

```
Domanda utente
        │
        ▼
embeddingService.embed(question)  → vector query
        │
        ▼
pgVector SELECT top-K chunks (cosine similarity)
  + BM25 keyword search (opzionale, via tsvector)
        │
        ▼
Costruzione contesto (chunk rilevanti concatenati)
        │
        ▼
LLM prompt:
  SYSTEM: PA_CONTEXT_PROMPT + tool definitions
  USER:   <contesto da documenti> + <domanda utente>
        │
        ▼
Risposta + eventuali tool call (get_document_status, get_pending_reviews)
        │
        ▼
ChatMessage salvato (history per sessione)
```

### 6.4 Strategia di prompting

**System prompt comune (`paSystemPrompt.js`):**
Definisce il contesto di dominio PA italiana, istruisce il modello a rispondere in italiano, a seguire la normativa del Codice dei Contratti Pubblici, e a estrarre dati secondo le convenzioni amministrative italiane (CIG, CUP, CIE, CF, P.IVA).

**Prompt categoria-specifici (`extractorService.js`):**
Per ciascuna delle 19 categorie esiste un prompt dedicato che specifica:
- I campi attesi (es. per `fattura`: cedente, cessionario, numero fattura, data, imponibile, IVA, totale, CIG/CUP)
- Il formato di output JSON
- Regole di business specifiche (es. IVA deve essere 22% per servizi standard)

**Prompt di classificazione (`classifierService.js`):**
Analisi zero-shot: il modello valuta i primi 3000 caratteri del testo e assegna una categoria + confidence score (0-1). Se confidence < 0.7, il documento viene messo in `UNDER_EVALUATION` per review manuale.

**Pack di paese e profilo di lingua (`skills/pack`, `skills/packs`, `config/locale.js`):**
Categorie, prompt di classificazione e di estrazione e contesto di dominio sono un *pack* incluso nell'immagine.
Il pack attivo è quello in `src/services/skills/pack/` (PA Italia, `it-IT`); con il build-arg `SKILL_PACK=ro-RO`
o `es-ES` la build rigenera i file da `src/services/skills/packs/<locale>.json` (sorgente in
`scripts/locale-packs/*.py`). Il campo `locale` del pack (`PACK_LOCALE`) seleziona in `config/locale.js` il
profilo del paese, da cui dipendono le lingue OCR e il contesto/regole di formato della validazione
(`validate.md` riceve `{{paDescription}}`, `{{countryRules}}`, `{{formatChecks}}`; per l'Italia il testo è
quello storico). `DOCUMENT_LOCALE` forza il profilo senza cambiare pack. Le istruzioni ai modelli restano in
italiano; i valori estratti restano nella lingua del documento.

**Tool use Claude (assistente):**
```json
[
  {
    "name": "get_document_status",
    "description": "Recupera lo stato di elaborazione di un documento specifico",
    "input_schema": { "type": "object", "properties": { "documentId": {"type": "string"} } }
  },
  {
    "name": "get_pending_reviews",
    "description": "Lista documenti in attesa di revisione",
    "input_schema": { "type": "object", "properties": { "category": {"type": "string"} } }
  }
]
```

---

## 7. Sicurezza e autenticazione

### JWT

- Generato all'accesso; firmato con `JWT_SECRET` (min 32 caratteri raccomandati)
- Payload: `{ userId, username, role, tenantSlug, iat, exp }`
- Scadenza configurabile: `JWT_EXPIRY` (default `8h`)
- Il middleware `auth.js` verifica firma e scadenza ad ogni richiesta

### LDAP

- Supporto opzionale; configurabile **per tenant** (campi `ldapUrl`, `ldapBindDn`, ecc. in `Tenant`)
- Il flusso `authService.js`:
  1. Bind con utente tecnico (`ldapBindDn`)
  2. Ricerca utente con filtro (`ldapFilter` con placeholder `{{username}}`)
  3. Bind di verifica con DN utente + password fornita
  4. Crea/aggiorna record `User` con `ldapDn`
- Fallback a password locale se LDAP non configurato

### Password locali

- Hash bcrypt con salt factor 10
- Cambio password richiede vecchia password

### Rate limiting

- 100 req / 15 min per IP (globale)
- Escluse: `/api/health*`

### CORS

- Origin configurata tramite `FRONTEND_URL` in `.env`
- In development: `*` (tutti)

### Multi-tenancy isolation

- Ogni request porta `x-tenant-slug`
- Il Prisma client è sempre scoped allo schema tenant
- Un utente di tenant A non può accedere ai dati di tenant B (schema separato, client separato)

### Upload sicurezza

- Whitelist MIME: `application/pdf`, `image/jpeg`, `image/png`, `image/tiff`, `image/webp`
- Limite dimensione: 50 MB per file
- Hash SHA-256 per deduplicazione (non sicurezza, ma previene upload duplicati)

---

## 8. Configurazione — Variabili d'ambiente

Il file `.env` va posizionato alla radice del progetto (o in `backend/`). Template disponibile in `.env.example`.

### Database e infrastruttura

| Variabile | Obbligatoria | Default | Descrizione |
|---|---|---|---|
| `DATABASE_URL` | Sì | — | URL PostgreSQL con `?schema=public` |
| `POSTGRES_DB` | Docker | `documind` | Nome database |
| `POSTGRES_USER` | Docker | `documind` | Utente PostgreSQL |
| `POSTGRES_PASSWORD` | Docker | — | Password PostgreSQL |
| `POSTGRES_PORT` | Docker | `5432` | Porta PostgreSQL |
| `REDIS_URL` | Sì | `redis://redis:6379/0` | URL Redis |
| `REDIS_HOST` | Docker | `redis` | Host Redis |
| `REDIS_PORT` | Docker | `6379` | Porta Redis |

### Backend

| Variabile | Obbligatoria | Default | Descrizione |
|---|---|---|---|
| `NODE_ENV` | No | `development` | `production` / `development` |
| `BACKEND_PORT` | No | `3001` | Porta HTTP |
| `JWT_SECRET` | Sì | — | Segreto firma JWT (min 32 char) |
| `JWT_EXPIRY` | No | `8h` | Durata token |
| `FRONTEND_URL` | No | `http://localhost:3000` | CORS origin |

### Frontend

| Variabile | Descrizione |
|---|---|
| `FRONTEND_PORT` | Porta Nginx (default 3000) |
| `VITE_API_BASE_URL` | URL backend per il browser (es. `http://localhost:3001`) |

### LLM

| Variabile | Descrizione |
|---|---|
| `DEFAULT_LLM_PROVIDER` | `claude` \| `openai` \| `ollama` |
| `DEFAULT_LLM_MODEL` | Modello default (es. `claude-sonnet-4-20250514`) |
| `ANTHROPIC_API_KEY` | Chiave API Anthropic |
| `AZURE_AI_FOUNDRY_ENDPOINT` | Endpoint Azure AI Foundry (opzionale) |
| `AZURE_AI_FOUNDRY_KEY` | Chiave Azure AI Foundry |
| `OPENAI_API_KEY` | Chiave API OpenAI |
| `OPENAI_MODEL` | Modello OpenAI (default `gpt-4o-mini`) |
| `EMBEDDING_MODEL` | Modello embedding (default `text-embedding-ada-002`) |
| `AZURE_OPENAI_ENDPOINT` | Endpoint Azure OpenAI (opzionale) |
| `AZURE_OPENAI_KEY` | Chiave Azure OpenAI |
| `AZURE_OPENAI_API_VERSION` | Versione API (default `2025-04-01-preview`) |
| `OLLAMA_BASE_URL` | URL Ollama (default `http://ollama:11434`) |
| `OLLAMA_DEFAULT_MODEL` | Modello Ollama (default `llama3:8b`) |

### OCR

| Variabile | Descrizione |
|---|---|
| `AZURE_DI_ENDPOINT` | Endpoint Azure Document Intelligence |
| `AZURE_DI_KEY` | Chiave Azure DI |
| `AZURE_DI_MODEL` | Modello DI (default `prebuilt-layout`) |
| `OCR_LANGUAGES` | Lingue Tesseract (default dal paese: `ita+eng`, `ron+eng`, `spa+eng`), es. `ita+ron+spa+eng` |
| `TESSERACT_LANG_PATH` | Cartella dei modelli OCR su disco (es. `/usr/share/tessdata` nel worker): niente download dal CDN |

### Paese e lingua dei documenti

| Variabile | Descrizione |
|---|---|
| `SKILL_PACK` | Build-arg (dal `.env` nel compose 2.0 o dall'ambiente del vendor-tool): vuoto = PA Italia, `ro-RO`, `es-ES`. Richiede la ricostruzione di api, worker, watcher e scheduler |
| `DOCUMENT_LOCALE` | Forza il profilo di validazione/OCR (`it-IT`, `ro-RO`, `es-ES`) senza cambiare pack |

### Licenza

| Variabile | Descrizione |
|---|---|
| `LICENSE_ENFORCEMENT` | `true` attiva il controllo della licenza firmata (limiti su enti/scadenza) insieme a `ON_PREMISE_MODE=true`; lo impostano solo le build commerciali (`Dockerfile.onprem`). Di default è spento: nessun limite |

### Valuta dei costi

| Variabile | Descrizione |
|---|---|
| `USD_EUR_RATE` | Cambio USD→EUR di partenza (default `0.86`). I listini e i `CostRecord` sono in USD; le API dei costi mostrano EUR a questo cambio, finché il SuperAdmin non ne salva uno in *Configurazione → Valuta dei costi* (`SystemSettings` chiave `currency`) |

### Autenticazione LDAP

| Variabile | Descrizione |
|---|---|
| `LDAP_URL` | URL LDAP (es. `ldap://ldap:389`) |
| `LDAP_BIND_DN` | DN utente tecnico |
| `LDAP_BIND_PASSWORD` | Password utente tecnico |
| `LDAP_SEARCH_BASE` | Base di ricerca (es. `ou=users,dc=example,dc=com`) |
| `LDAP_SEARCH_FILTER` | Filtro LDAP con `{{username}}` (es. `(cn={{username}})`) |

### Storage

| Variabile | Descrizione |
|---|---|
| `AZURE_STORAGE_CONNECTION_STRING` | Connection string Azure Blob |
| `AZURE_STORAGE_CONTAINER_NAME` | Container Blob (default `documind-uploads`) |
| `WATCH_FOLDER` | Cartella locale per batch (default `./watch`) |

---

## 9. Manuale di utilizzo

### 9.1 Ruoli e permessi

| Ruolo | Accesso | Operazioni permesse |
|---|---|---|
| **USER** | Documenti propri (se `canViewAllDocuments=false`) | Upload, view, chat assistente |
| **REVIEWER** | Tutti i documenti del tenant | + Review/approvazione, modifica estratti, gestione template |
| **ADMIN** | Tutti i documenti + gestione utenti | + Gestione utenti/dipartimenti, regole compliance, elimina documenti |
| **SuperAdmin** | Tutti i tenant | Crea/elimina tenant, gestione system settings |

**Credenziali di default (dopo seed):**

| Utente | Password | Ruolo |
|---|---|---|
| `mrossi` (Mario Rossi) | `admin123` | ADMIN |
| `lbianchi` (Laura Bianchi) | `user123` | USER |

### 9.2 Dashboard

La dashboard (`/dashboard`) mostra:

- **KPI Cards**: totale documenti, elaborati oggi, in attesa di review, costo mensile
- **Grafico andamento**: documenti caricati per giorno negli ultimi 30 giorni
- **Distribuzione categorie**: torta/barre con conteggi per tipo documento
- **Ultimi documenti**: tabella con i 10 documenti più recenti e status
- **Stato coda**: documenti in elaborazione, in attesa, falliti

I dati vengono aggiornati automaticamente ogni 30 secondi tramite TanStack Query.

### 9.3 Caricamento e processing documenti

**Upload via interfaccia:**

1. Navigare su **Documenti** → pulsante **Carica**
2. Trascinare o selezionare fino a 10 file (PDF, JPEG, PNG, TIFF, WEBP; max 50 MB ciascuno)
3. (Opzionale) Assegnare a Dipartimento / Progetto
4. Abilitare **Elaborazione automatica** (default: sì)
5. Cliccare **Carica** → i documenti compaiono nella lista con stato `UPLOADED`

**Monitoraggio pipeline:**

1. Click sul documento → sezione **Elaborazione** o navigare su **Processing**
2. Il `PipelineStepper` mostra i 7 passi con icona stato (pending / running / done / failed)
3. Gli aggiornamenti arrivano in real-time via Socket.io senza refresh pagina
4. Al completamento: status → `COMPLETED`; `extractedFields` disponibili

**Re-elaborazione parziale:**

È possibile ri-eseguire la pipeline a partire da un passo specifico tramite l'API:
```
POST /api/processing/:id/rerun
Body: { "fromStep": "field_extraction" }
```

Passi disponibili: `quality_analysis`, `text_extraction`, `classification`, `template_generation`, `field_extraction`, `validation`, `embedding`.

### 9.4 Review e approvazione

I documenti con `confidence < 0.7` o anomalie compliance vengono messi in coda di review.

**Workflow standard:**

```
UNDER_EVALUATION  →  REVIEWER apre documento
                  →  verifica categoria, campi estratti
                  →  corregge se necessario
                  →  APPROVA  →  status: APPROVED
                            ↘  RIFIUTA  →  status: REJECTED → ri-ciclo (max 5)
```

**Pagina Review (`/review`):**

- Tab con badge contatori: `In valutazione` | `In revisione` | `Approvati` | `Rifiutati` | `Anomalie`
- Per ogni documento: anteprima campi estratti, punteggio validazione, risultati compliance
- Pulsanti azione: **Approva** / **Rifiuta** / **Richiedi template** (per migliorare estrazione futura)
- Campo feedback testuale per comunicare motivazione al mittente/archivio

**Override campi estratti:**

Il REVIEWER può correggere manualmente i valori estratti:
```
PATCH /api/processing/:id/extraction
Body: { "extractedFields": { "importoTotale": 15000.00, … } }
```

### 9.5 Template di estrazione

I template definiscono **come** estrarre dati da una categoria documentale.

**Struttura di un template:**

```json
{
  "name": "Fattura Fornitore Standard",
  "category": "fattura",
  "extractionSchema": {
    "fields": [
      { "name": "numeroFattura", "type": "string", "required": true },
      { "name": "dataEmissione",  "type": "date",   "required": true },
      { "name": "cedente",        "type": "object",
        "fields": [
          { "name": "ragioneSociale", "type": "string" },
          { "name": "partitaIva",     "type": "string", "regex": "^[0-9]{11}$" }
        ]
      },
      { "name": "importoTotale",  "type": "number", "required": true },
      { "name": "cig",            "type": "string"  }
    ]
  },
  "validationRules": [
    { "field": "importoTotale", "operator": "gt", "value": 0 },
    { "field": "cedente.partitaIva", "operator": "not_null" }
  ],
  "promptTemplate": "Estrai dalla fattura: ...",
  "extractionStrategy": "TEMPLATE_STRICT"
}
```

**Creazione automatica:** quando la pipeline incontra una categoria senza template attivo, il `templateAgent.js` chiede al LLM di generarne uno. Il template auto-generato viene salvato con `isAutoGenerated: true` e può essere revisionato da un REVIEWER.

**Strategie di estrazione:**

| Strategia | Comportamento |
|---|---|
| `AUTO` | Il modello decide autonomamente quali campi estrarre |
| `SCHEMA_ONLY` | Estrae solo i campi definiti nello schema |
| `TEMPLATE_STRICT` | Segue rigidamente il `promptTemplate` |
| `HYBRID` | Combina schema + prompt libero per massima copertura |

### 9.6 Assistente AI (RAG Chat)

L'assistente (`/assistant`) risponde a domande in linguaggio naturale usando i documenti come knowledge base.

**Esempi di query supportate:**

- "Quali sono le fatture dell'anno corrente con importo superiore a 10.000 euro?"
- "Mostrami tutti i contratti con scadenza entro giugno 2026"
- "Quali documenti hanno anomalie di compliance non risolte?"
- "Riassumi il contenuto del capitolato del progetto PNRR-X"
- "Ci sono documenti con CIG mancante?"

**Come funziona:**

1. La domanda viene vettorializzata con `text-embedding-ada-002`
2. Ricerca per similarità coseno sui `DocumentChunk` in pgVector
3. I top-K chunk rilevanti vengono concatenati come contesto
4. L'LLM genera la risposta citando i documenti fonte
5. Se necessario, usa i tool `get_document_status` / `get_pending_reviews` per dati live

**Sessioni:** ogni conversazione ha un `sessionId`; la history è persistita e recuperabile. È possibile avere sessioni su un documento specifico (chat contestuale).

### 9.7 Batch processing

Il batch processing automatizza l'elaborazione di volumi elevati tramite monitoraggio di una cartella.

**Configurazione:**

1. Navigare su **Batch** → **Nuovo job**
2. Specificare:
   - **Nome** job
   - **Cartella sorgente** (es. `/mnt/input/fatture-ottobre`)
   - **Cartella output** (opzionale)
   - Assegnazione dipartimento/progetto
   - Opzioni elaborazione (provider LLM, engine OCR, autoApprove)
3. Il job si attiva; il `folderWatcher.js` monitora la cartella con Chokidar

**Flusso batch:**

```
File copiato in watchFolder
        ↓
chokidar evento "add"
        ↓
Crea Document → BullMQ enqueue
        ↓
Pipeline elaborazione (asincrona)
        ↓
Socket.io: batch:progress aggiorna contatori UI
        ↓
Tutti i file elaborati → BatchJob.status = COMPLETED
```

**Monitoraggio:** la pagina batch mostra per ogni job: `totalFiles`, `processedFiles`, `failedFiles`, barra di progresso in tempo reale.

### 9.8 Compliance e regole

Le regole di compliance sono verifiche deterministiche (no LLM) applicate ad ogni documento dopo l'estrazione.

**Anatomia di una regola:**

| Campo | Tipo | Esempio |
|---|---|---|
| `name` | String | "IVA Obbligatoria su Fatture" |
| `description` | String | "Tutte le fatture devono riportare aliquota IVA" |
| `category` | String? | `fattura` (null = tutte) |
| `fieldPath` | String | `aliquotaIva` |
| `operator` | Enum | `not_null` |
| `value` | String? | — |
| `severity` | Enum | `error` |

**Operatori disponibili:**

`not_null` · `equals` · `not_equals` · `gt` · `lt` · `gte` · `lte` · `regex` · `contains` · `not_contains`

**Severità e impatto:**

| Severità | Impatto sul documento |
|---|---|
| `warning` | `validationStatus = WARNINGS`; documento approvabile |
| `error` | `validationStatus = FAILED`; richiede correzione |
| `anomaly` | `reviewStatus = BATCH_ANOMALY`; escalation immediata |

**Gestione regole:** navigare su **Compliance** (solo ADMIN). Interfaccia CRUD con anteprima regola e test su documento campione.

### 9.9 Gestione costi

La pagina **Costi** (`/costs`) fornisce visibilità completa sui costi AI:

- **Sommario periodo**: totale spesa (30gg / 90gg / 1 anno) in Euro con grafico trend
- **Breakdown per provider**: Claude vs OpenAI vs Azure DI
- **Breakdown per operazione**: classificazione, estrazione, embedding, OCR
- **Storico transazioni**: tabella espandibile con filtri avanzati (data, operazione, provider, modello)
- **Listino Prezzi**: tabella espandibile integrata con il tariffario corrente per LLM e motori OCR
- **Log dettagliato**: ogni `CostRecord` con documentId, modello, token in/out, costo preciso in Euro
- **Export CSV**: per riconciliazione contabile

**Come ottimizzare i costi:**

1. Usare `gpt-4o-mini` invece di Claude Sonnet per classificazioni semplici
2. Attivare Tesseract per documenti digitali già testo (costo zero OCR)
3. Configurare Ollama per elaborazioni batch non urgenti
4. Monitorare il `tokenCount` per step: l'estrazione è tipicamente il passo più costoso

### 9.10 Amministrazione tenant

#### Admin di tenant (`/admin`)

Accessibile al ruolo `ADMIN`:

- **Utenti**: crea/modifica/disattiva utenti; assegna ruolo, dipartimento, progetto; abilita `canViewAllDocuments`
- **Dipartimenti**: struttura organizzativa (es. "Ufficio Tecnico", "Ragioneria")
- **Progetti**: sottounità con CUP/CIG; i documenti possono essere assegnati a un progetto

#### SuperAdmin (`/superadmin`)

Accessibile solo al SuperAdmin (account globale):

- **Tenants**: lista tutti gli enti; crea nuovo tenant (provisioning automatico schema DB + utente admin)
- **System Settings**: feature flags globali (es. abilitazione Ollama, limite massimo file upload)
- Crea tenant: richiede `slug`, `nome`, `tipo`, `codiceFiscale`, e credenziali primo admin

**Provisioning nuovo tenant (sequenza):**

```
SuperAdmin POST /api/superadmin/tenants
  { slug: "asl-bari", nome: "ASL Bari", tipo: "ASL", … }
        ↓
tenantManager.createTenant()
  1. INSERT Tenant (System DB)
  2. CREATE SCHEMA tenant_asl_bari
  3. Prisma migrate deploy --schema tenant_asl_bari
  4. Crea User admin iniziale
        ↓
Tenant operativo; accesso via header x-tenant-slug: asl-bari
```

---

## 10. Installazione e avvio

### Prerequisiti

- Docker Engine 24+ e Docker Compose v2
- (Sviluppo locale) Node.js 20 LTS, npm 10

### Avvio rapido con Docker

```bash
# 1. Clona il repository
git clone <repo-url> documind-ai
cd documind-ai

# 2. Configura l'ambiente
cp .env.example .env
# Edita .env: inserisci JWT_SECRET, ANTHROPIC_API_KEY o OPENAI_API_KEY

# 3. Avvia tutto
docker compose up -d

# 4. Esegui seed iniziale (primo avvio)
docker compose exec backend node prisma/seed.js

# 5. Accedi
# Frontend: http://localhost:3000
# Backend API: http://localhost:3001
# Admin default: cgaro / admin123
```

### Avvio in sviluppo (senza Docker)

```bash
# Prerequisiti locali: PostgreSQL 16+pgVector, Redis

# Backend
cd backend
npm install
npx prisma migrate dev --schema prisma/schema_system.prisma
npx prisma migrate dev --schema prisma/schema_tenant.prisma
node prisma/seed.js
npm run dev     # nodemon, porta 3001

# Frontend (altra shell)
cd frontend
npm install
npm run dev     # Vite HMR, porta 3000
```

### Comandi Makefile

```
make up          → docker compose up -d
make down        → docker compose down
make logs        → logs di tutti i servizi
make seed        → esegue seed DB
make migrate     → applica migrazioni prisma
make test        → esegue test backend
make clean       → rimuove volumi e immagini
```

### Health checks

- `GET /api/health` → `{ status: "ok" }` (liveness)
- `GET /api/health/ready` → `{ status: "ok", db: true, redis: true }` (readiness)

### Note produzione

- Impostare `NODE_ENV=production`
- Usare un PostgreSQL gestito (es. Azure Database for PostgreSQL Flexible Server)
- Montare un volume persistente su `/uploads` (o configurare Azure Blob)
- Configurare un reverse proxy (Nginx/Traefik) con TLS davanti ai container
- Ruotare `JWT_SECRET` → invalida tutte le sessioni correnti
- Configurare backup automatico del volume `pgdata`

---

## 11. Glossario

| Termine | Definizione |
|---|---|
| **BullMQ** | Libreria Node.js per code di job asincroni basata su Redis |
| **CIG** | Codice Identificativo Gara (obbligatorio per appalti pubblici italiani) |
| **CUP** | Codice Unico di Progetto (identifica progetti di investimento pubblico) |
| **Chunk** | Frammento di testo estratto da un documento (max ~500 token) usato per embedding |
| **Compliance** | Conformità di un documento a regole di business predefinite |
| **Confidence** | Punteggio (0-1) che indica la certezza del modello nella classificazione |
| **DI / Document Intelligence** | Servizio Azure per OCR avanzato (Azure Form Recognizer v4) |
| **Embedding** | Vettore numerico (1536 dimensioni) che rappresenta semanticamente un testo |
| **LLM** | Large Language Model — modello AI per comprensione e generazione testo |
| **Multitenancy** | Architettura che serve più organizzazioni (tenant) con un'unica istanza applicativa, con dati isolati |
| **OCR** | Optical Character Recognition — conversione immagine→testo |
| **pgVector** | Estensione PostgreSQL per storage e ricerca di vettori ad alta dimensionalità |
| **Pipeline** | Sequenza ordinata di passi di elaborazione applicata ad ogni documento |
| **Prisma** | ORM TypeScript/Node.js per PostgreSQL |
| **RAG** | Retrieval-Augmented Generation — tecnica che arricchisce le risposte LLM con documenti recuperati per similarità |
| **Reviewstatus** | Stato del ciclo di revisione umana del documento |
| **Schema** | In PostgreSQL: namespace che isola tabelle; usato per separare i dati per tenant |
| **Socket.io** | Libreria per comunicazione bidirezionale real-time browser↔server |
| **Tenant** | Organizzazione (es. Comune, ASL) che usa l'istanza di DocuMind in modo isolato |
| **Tesseract** | Engine OCR open source supportato da Google |
| **Token** | Unità di misura del testo per i modelli LLM (1 token ≈ 0.75 parole italiane) |
| **Zustand** | Libreria minimalista per state management in React |

---

## 12. Appendice A: Ottimizzazioni ed Efficienza (Aggiornamento Performance)

Questa sezione documenta gli interventi architetturali apportati per massimizzare le performance e la stabilità sotto carico (soprattutto in ambito multi-tenant e caricamenti massivi).

### 12.1 Risoluzione problema N+1 su caricamento massivo (Upload)
La verifica dei file duplicati durante l'upload multiplo è stata ottimizzata per prevenire il sovraccarico del database:
- Sostituito il ciclo di interrogazioni singole (`findFirst`) con un'unica operazione di aggregazione (`findMany` con operatore `IN` sui `fileHash`).
- Utilizzo della libreria `async_hooks` nativa di Node.js (`AsyncResource.bind`) durante lo streaming e calcolo dell'hash (`computeFileHash`) per prevenire la perdita del contesto multi-tenant (`AsyncLocalStorage`) causata dall'interleaving degli eventi asincroni.

### 12.2 Ottimizzazione Endpoint Contatori Coda
La rotta `GET /queue-counts` è passata da N interrogazioni asincrone distinte all'uso del raggruppamento nativo sul database tramite `prisma.document.groupBy`.
- Questo abbatte la latenza del 90% riducendo le connessioni simultanee al pool del database richieste ad ogni refresh della UI.

### 12.3 Esportazione Massiva (Bulk Export)
Per prevenire freeze lato client in caso di download di grossi batch di documenti:
- Aggiunta API dedicata `POST /bulk-export` nel backend, capace di estrarre in blocco le entità necessarie.
- Rimosse le fetch sequenziali lato client (`client.js` e `DocumentsPage.jsx`), scaricando il calcolo sul motore del database.

### 12.4 Stabilità e Sicurezza del Connection Pool
Per prevenire errori legati all'esaurimento delle connessioni al DB (tipico in ambienti multi-tenant ad alta concorrenza):
- Limite connessioni Prisma (`connection_limit`) calibrato e abbassato per singolo tenant.
- Dimensione del pool grezzo di `pg` (per pgvector) scalata per evitare colli di bottiglia e resource starvation su PostgreSQL.

---

## 13. Appendice B: Linea 2.0 — Architettura scalabile

> Questa appendice documenta le evoluzioni architetturali introdotte con la **linea 2.0**
> (branch `release/2.0`, tag `v2.0.0-onprem`). **Nessun impatto funzionale per l'operatore**:
> l'esperienza d'uso resta identica alla 1.0; cambia il modo in cui il sistema scala sotto
> carico. Tutte le novità sono dietro **flag con default sicuro** → uno stack che non le
> attiva si comporta esattamente come la 1.0.

### 13.1 Da monolite a processi separati

Nella 1.0 il backend è **un solo processo** che fa tutto (API HTTP, Socket.IO, worker BullMQ,
folder-watcher, job schedulati). Nella 2.0 lo **stesso codice** viene avviato in **4 ruoli**
distinti, selezionati dalla variabile `PROCESS_ROLE` (un'unica immagine Docker):

```
┌──────────────────────────────────────────────────────────────────────┐
│                          CLIENT (Browser)                            │
└───────────────────────────┬──────────────────────────────────────────┘
                            │ HTTPS / WebSocket
┌───────────────────────────▼──────────────────────────────────────────┐
│   api          │   worker (×N)     │   watcher      │   scheduler      │
│  Express +     │  BullMQ:          │  folder/blob   │  retention/      │
│  Socket.IO +   │  elaborazione     │  watcher       │  quota (job      │
│  redis-adapter │  documenti (OCR/  │                │  schedulati,     │
│  (porta host)  │  LLM/embed)       │                │  SINGLETON)      │
└───────┬────────┴─────────┬─────────┴───────┬────────┴────────┬─────────┘
        │ socket events via Redis (adapter/emitter) ───────────┘
        ▼                  ▼                 ▼                 ▼
┌──────────────────────────────────────────────────────────────────────┐
│  PgBouncer → PostgreSQL 16 + pgVector   ·   Redis   ·   MinIO/S3       │
│  (+ PostgreSQL replica read-only in streaming, opzionale)             │
└──────────────────────────────────────────────────────────────────────┘
```

| Ruolo | `PROCESS_ROLE` | Responsabilità | Scalabile |
|---|---|---|---|
| **api** | `api` | REST + Socket.IO (unico con porta host) + migrazioni DB | singleton |
| **worker** | `worker` | Elaborazione documenti (OCR, LLM, embedding) | **sì** (`--scale worker=N`) |
| **watcher** | `watcher` | Ingestione da cartella/blob (folder-watcher) | singleton |
| **scheduler** | `scheduler` | Job schedulati (retention, reset quota) | **singleton obbligatorio** |

I job schedulati stanno **solo** nello `scheduler` → il `worker` può essere replicato senza
duplicare retention/quota. Gli eventi real-time viaggiano cross-processo via Redis
(`@socket.io/redis-adapter` sull'api, `@socket.io/redis-emitter` su worker/watcher), quindi
la barra di avanzamento resta in tempo reale anche con i processi separati.

### 13.2 PgBouncer — connection pooling

Tra il backend e PostgreSQL è interposto **PgBouncer** in **session mode**. Con N worker ×
M tenant × connessioni, senza pooler PostgreSQL verrebbe saturato. Session mode (non
transaction) è necessario perché i client Prisma per-tenant (`?schema=`) e il pool raw
pgvector si affidano allo stato di connessione (`search_path`).

> ⚠️ **Nota per gli sviluppatori — raw query multi-tenant.** PgBouncer ignora il
> `search_path` inviato da Prisma come startup parameter (`IGNORE_STARTUP_PARAMETERS`).
> Le query del query-builder Prisma sono già schema-qualified, ma i **`$queryRaw`** scritti
> a mano vanno **qualificati esplicitamente** con lo schema del tenant
> (`FROM "<schema>"."Tabella"`, schema da `pool.dbSchema`/`req.pool.dbSchema`). Il pool raw
> di `embeddingService` usa invece `SET LOCAL search_path` per-transazione.

### 13.3 Storage documenti astratto

Lo storage è dietro l'astrazione **`StorageProvider`** (`src/services/storage/`), selezionata
da **`STORAGE_BACKEND`**:

| Backend | `STORAGE_BACKEND` | Uso |
|---|---|---|
| **Filesystem locale** | `local` (default) | Volume Docker `uploads`; single-host |
| **Azure Blob** | `azure` | Cloud Azure (compatibile con la 1.0) |
| **S3 / MinIO** | `s3` | Object storage condiviso → **worker multi-nodo** |

Il provider espone `put/getStream/ensureLocal/delete/list/health`. Punto chiave per il
multi-nodo: prima dell'OCR il worker chiama **`ensureLocal(document)`** — se il file è già
sul disco locale (single-host) lo usa, altrimenti lo **scarica dallo storage condiviso** in
un temp e lo ripulisce dopo. Così il worker è **stateless** e può girare su nodi diversi
dall'api.

### 13.4 Pipeline-as-flow

Oltre alla pipeline monolitica storica, la 2.0 introduce una modalità **flow** (env
**`PIPELINE_MODE`**: `monolith` default | `flow`): i 7 step della pipeline diventano
**job concatenati** su code per-stadio (`FlowProducer` BullMQ). Il comportamento osservabile
è **identico** alle due modalità (validato da `pipeline-flow.test.js`, parità monolith↔flow);
`flow` abilita in prospettiva retry per-stadio e scaling per-stadio.

### 13.5 Read-replica — offload delle letture

Le letture pesanti e analitiche possono essere instradate su una **replica PostgreSQL
read-only** in streaming, dietro **`REPLICA_DATABASE_URL`** (assente → tutto sul primary,
comportamento invariato):

- `database.js` espone `readPrisma`/`readPool` (con fallback al primary).
- **Su replica** (tollerano il lag): cost summary, analytics, ricerca dell'assistente.
- **Restano sul primary** (read-after-write): ingestione RAG, conteggi/dashboard, export,
  pipeline.

### 13.6 Scaling orizzontale del worker

Il `worker` non ha `container_name` fisso → è replicabile:

```bash
docker compose -f docker-compose.2.0.yml -f docker-compose.scale.yml up -d   # default 3
WORKER_REPLICAS=6 docker compose -f docker-compose.2.0.yml -f docker-compose.scale.yml up -d
```

La profondità della coda è esposta su Prometheus (`/api/metrics`, gauge
`documind_queue_jobs`). L'autoscaling event-driven (KEDA) è pianificato per la 2.1; vedi
`RUNBOOK_SCALING.md`.

### 13.7 Variabili d'ambiente — linea 2.0

| Variabile | Default | Effetto |
|---|---|---|
| `PROCESS_ROLE` | `all` | Ruolo del processo: `api`/`worker`/`watcher`/`scheduler`/`all` |
| `PIPELINE_MODE` | `monolith` | Motore pipeline: `monolith` \| `flow` |
| `STORAGE_BACKEND` | `local` | Storage documenti: `local` \| `azure` \| `s3` |
| `S3_ENDPOINT` / `S3_BUCKET` / `S3_ACCESS_KEY` / `S3_SECRET_KEY` / `S3_FORCE_PATH_STYLE` | — | Config S3/MinIO (con `STORAGE_BACKEND=s3`) |
| `REPLICA_DATABASE_URL` | — (vuoto) | Read-replica per le letture pesanti; assente = primary |
| `WORKER_REPLICAS` | `3` | Numero di repliche worker (con `docker-compose.scale.yml`) |

### 13.8 Deployment 2.0

- **Sviluppo:** `docker-compose.2.0.yml` (project `documind-20`, porte host dedicate). Vedi
  `documentation/AVVIO_STACK_2.0.md` per start/stop, replica e scaling.
  Sulla linea 4.x lo stesso compose usa project `documind-40` e container `*-40`: vedi
  `documentation/AVVIO_STACK_4.0.md`.
- **On-premise (installer v2):** `docker-compose.onprem.2.0.yml` con i 4 ruoli + PgBouncer,
  infra dietro profili (`with-db`, `with-redis`, `with-minio`, `with-replica`). Il pacchetto
  air-gapped si genera dallo **stesso vendor-tool** buildando dal ref `v2.0.0-onprem`; lo
  script `scripts/install-onprem.sh` guida l'installazione. Immagine **bytecode** (V8)
  invariata come protezione IP.

---

*Fine documentazione — DocuMind AI v2.0 · aggiornata 2026-06-15*
