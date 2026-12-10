# DocuMind 4.0 — Redesign "Spazi di lavoro" — Piano implementativo

> Stato: **IMPLEMENTATO** (Fasi 0–5 + residui; rilasciato in `v4.0.0-onprem`, esteso in `v4.1.0-onprem`, shell attiva di default da `v4.1.1-onprem`) · Branch: `4.0` (da `3.0` @ `793c7f7`) · Piano: 2026-06-30 · Aggiornato: 2026-11-26
> Fonte design: sessione di co-design (mockup approvati). Questo documento è la specifica viva: si aggiorna a ogni fase.

---

## 1. Obiettivo

Fondere **Document Analyzer** e **Catalogo** (oggi pagine separate, organizzazione "anarchica" e catalogo rigido) in un unico **ambiente di lavoro a contesto** ("Spazi di lavoro"), in cui ogni funzione (batch, export/Schema Explorer, compliance, revisione) **eredita l'ambito attivo** invece di richiederlo ogni volta. Mantiene la gerarchia PA (Dipartimento→Progetto→Fascicolo) e riusa quasi tutto il backend esistente; il grosso del lavoro è **frontend (shell) + piccoli sganci backend + 2 micro-migrazioni**.

## 2. Problemi attuali (sintesi)

- **Document Analyzer** = pila globale unica: inusabile con centinaia/migliaia di documenti (no ordinamento in UI benché il backend lo supporti, paginazione `limit:15` fissa, ricerca senza debounce, categorie hard-coded, no "seleziona tutti i risultati", no assegnazione bulk benché l'endpoint esista).
- **Catalogo** rigido: unico albero Dip→Prog→Fasc, unica navigazione = selettore a cascata; le feature sono accoppiate male (Schema Explorer/export **obbligano a scegliere un progetto**; Batch impone la catalogazione; Compliance gira su un asse diverso, le categorie).

## 3. Modello target (decisioni prese)

- **3 modalità di lavoro**: **Spazio aperto** (libero, non vincolato, upload NON auto-catalogato, "Assegna a…" anche a NUOVO progetto/ambito) · **Per Progetto** (ambito = fascicolo/progetto) · **Per Tipologia** (gruppo tematico di categorie, es. Sicurezza NIS2, trasversale ai progetti).
- **Ambito a facce componibili**: `Progetto` + `Tipologia` + `filtro`, removibili, **salvabili** come vista. Le 4 feature ereditano l'ambito.
- **Niente "Inbox/Non catalogati" separato**: i non assegnati vivono SOLO nello Spazio aperto.
- **Navigazione a 2 livelli**: L1 sidebar globale (gruppi: Principale · Analisi · Intelligence · **Governance** · Sistema) con **Document Analyzer + Catalogo + Batch fusi in "Spazi di lavoro"**; L2 pannello navigatore ambito (solo dentro Spazi di lavoro); L3 banco + Inspector.
- **Regola IA**: tab orizzontali in alto per le sotto-sezioni di una pagina (Inspector, Impostazioni); pannello verticale L2 solo per il navigatore ambito.
- **Inspector** = scheda dettaglio a **parità piena** con l'attuale `ProcessingPage`, riorganizzata in 5 tab: **Documento** (viewer iframe + info + qualità + forense + catalogazione + template) · **Estrazione** (campi annidati) · **Validazione** (errori/avvisi con disposition inline + regole business + controlli compliance) · **Pipeline** (2 fasi OCR/LLM + template in fase 2 + stepper real-time + rerun per fase) · **Revisione** (storico cicli + invia a revisione). Barra azioni completa, **firma PAdES consolidata** qui (oggi solo nelle righe lista).
- **Azioni** su 3 superfici coerenti: riga · bulk (con disposition/assegna/firma in più rispetto a oggi) · Inspector.
- **RBAC documenti esteso**: USER = pieni poteri operativi (disposition, assegna, avvia/riesegui, **interrompi**, firma, esporta, **elimina soft**) **solo sui documenti caricati da lui** (`uploadedById`); soft-delete USER → **Cestino**, hard-delete solo ADMIN; configurabile da Impostazioni; enforcement **server-side** + Audit Log.
- **Ingestione** (ex Batch): canale sotto "Automazioni", sorgenti sorvegliate (cartella locale + Azure Blob), agganciate all'ambito ("Cataloga in: <ambito>"), profilo elaborazione = le 2 fasi, log realtime, + link "vedi nel banco".
- **Sezioni di contorno**: Dashboard (rimappare deep-link + scope own-uploads) · Costi (aggiungere asse Tipologia) · Impostazioni (tab orizzontali + nuove sezioni Cestino/RBAC) · Compliance (una regola può puntare a una Tipologia; porta contestuale dall'ambito).
- **Guida & Copilot**: la guida vive in `backend/src/help/docs/*.md`, **sorgente unica** che alimenta la pagina Guida e il copilot (RAG keyword su quei .md). Aggiornare i .md aggiorna il copilot (niente re-embedding).

## 4. Cosa resta / cosa cambia

- **Resta**: gerarchia PA + modello Prisma (catalogo), motori pipeline/export/compliance, gran parte degli endpoint, Audit Log, soft-delete (`deletedAt`/`deletedById`), ruoli.
- **Cambia**: shell FE (fusione `/documents`+`/catalog`+`/batch`), azioni context-aware, upload nell'ambito, sgancio export dal singolo progetto, RBAC documenti, sotto-nav Impostazioni, guida.

---

## 5. Architettura target (frontend)

```
App.jsx
└─ MainLayout (L1 Sidebar globale)
   ├─ /workspace            → WorkspaceShell
   │   ├─ AmbitoNavigator (L2)         spazio aperto · catalogo · tipologie · ingestione
   │   ├─ AmbitoFacets                 facce componibili + "salva ambito"
   │   ├─ Bench                        banco scoped (sort/paginazione/bulk/azioni riga)
   │   ├─ InspectorDrawer              5 tab (riuso logica ProcessingPage)
   │   ├─ IngestioneView               (ex BatchPage) sorgenti agganciate all'ambito
   │   └─ ExportAmbito                 (ex SchemaExplorer) su scope, no "scegli progetto"
   ├─ /cestino              → CestinoView (soft/hard delete)
   ├─ /dashboard /costs /compliance /review /search /assistant /templates /risk /audit /settings /help /forensic  (invariate, allineate)
```

Componenti **nuovi**: `WorkspaceShell`, `AmbitoNavigator`, `AmbitoFacets`, `Bench`, `BenchRowActions`, `BulkBar`, `InspectorDrawer` + 5 tab, `CestinoView`, `useAmbito` (stato ambito + URL sync).
Componenti **riusati**: `CatalogSelector` (per "assegna a"), `ForensicPanel`, `PipelineStepper`, `RerunPipelineDialog`, `CreateTemplateDialog`, `BulkRerunPipelineDialog`, viewer (`DocViewer` da ProcessingPage), `FieldsRenderer`.

---

## 6. Fasi

Strategia: **feature flag** `WORKSPACE_UI` (env/branding). Durante lo sviluppo il flag era OFF e le pagine 3.x restavano attive. **Dalla chiusura delle fasi il flag è ON di default**: `VITE_WORKSPACE_UI=false` (build) o `localStorage.documind_workspace_ui='0'` riportano alle pagine 3.x. Ogni fase è mergiabile e lascia l'app funzionante.

### Fase 0 — Shell a 2 livelli + routing + scaffolding RBAC  ✅ IMPLEMENTATA
- **FE**: `Sidebar.jsx` → fondere Document Analyzer/Catalogo/Batch in voce **"Spazi di lavoro"**; introdurre gruppo **Governance**; gating per ruolo invariato. Nuova `WorkspaceShell` (L2 + slot contenuto). Rotta `/:tenant/workspace` (+ redirect retro-compat da `/documents`, `/catalog`, `/batch` con query→facce). `useAmbito` hook (ambito in URL: `?proj=`, `?tipo=`, `?scope=open`, filtri).
- **BE**: nessuna modifica sostanziale (scaffolding helper `requireDocScope(user, doc)` per le fasi successive).
- **Doc/Copilot**: nuovo `01-introduzione.md` (navigazione 2 livelli) — bozza.
- **Done**: navighi tra modalità; deep-link vecchi reindirizzano; nessuna regressione con flag OFF.

### Fase 1 — Banco unificato (ambito a facce) + azioni + quick-win backend  ✅ IMPLEMENTATA
- **FE**: `Bench` (lista scoped) con: **ordinamento colonne** (invio `sortBy`/`sortDir` già supportati), **paginazione** seria (selettore 15/30/50/100 + salto pagina + totale), **categorie dinamiche** (da nuovo endpoint, no hard-coded), **debounce ricerca** (~300ms), **"seleziona tutti i risultati"**, **BulkBar** estesa (approva/rifiuta/invia-revisione/**assegna**/esporta/rielabora/**firma**/elimina), **BenchRowActions** complete (App/Rev/Rif/Apri/Assegna/Esporta/Firma/Elimina/Interrompi, con visibilità contestuale; overflow "⋯" su liste dense). `AmbitoFacets` (progetto+tipologia componibili) + striscia "tipi attesi"/"categorie".
- **BE**: nuovo `GET /api/documents/categories` (distinct `finalCategory` — riuso pattern `compliance/categories`); cablare `assignDocumentsBulk` (endpoint già esistente); bulk disposition/sign (estendere endpoint bulk).
- **Doc/Copilot**: riscrivere `02-documenti.md` (→ banco), aggiornare `PAGE_SUGGESTIONS` (chiave `DocumentsPage`→`WorkspacePage`).
- **Done**: banco usabile con migliaia di doc (ordina/pagina/filtra/bulk); assegnazione bulk a catalogo funzionante.

### Fase 2 — Inspector a 5 tab (parità piena)  ✅ IMPLEMENTATA
- **FE**: `InspectorDrawer` aperto dal banco (mantiene filtro/scroll) + "Pagina intera". Tab che **riusano la logica di `ProcessingPage`** (estrarre i blocchi in componenti): Documento/Estrazione/Validazione/Pipeline/Revisione. **Pipeline tab**: 2 fasi (OCR: digitale/tesseract/azure_di · LLM: ollama/claude/openai + template + strategia) + stepper realtime (anteprima piano + stati live + rerun per fase) + interrompi. Barra azioni completa con **firma PAdES** (spostata/consolidata dalle righe lista).
- **BE**: nessuna nuova (riusa run/rerun/cancel/approve/disposition/sign/assign/template).
- **Doc/Copilot**: riscrivere `03-elaborazione.md` (→ Inspector), `08-pipeline-llm.md` (2 fasi); nuovo doc "Inspector".
- **Done**: tutte le funzioni di `ProcessingPage` presenti nell'Inspector; `ProcessingPage` diventa la modalità "pagina intera".

### Fase 3 — Spazio aperto + assegnazione + Ingestione  ✅ IMPLEMENTATA
- **FE**: vista **Spazio aperto** (upload libero, "Tipo rilevato" come suggerimento, pannello "Assegna a…" con ricerca progetto/fascicolo + **"Crea nuovo progetto/ambito e assegna"**). `IngestioneView` (ex `BatchPage`): sorgenti con "Cataloga in: <ambito>", struttura flat/fascicoli, profilo 2 fasi, progress + log realtime, pausa/riprendi/modifica/elimina, link "vedi nel banco".
- **BE**: `batch` già supporta `dipartimentoId/progettoId` + struttura; nessuna modifica sostanziale (eventuale "crea progetto al volo" riusa `catalog` POST).
- **Doc/Copilot**: riscrivere `04-batch.md` (→ Ingestione), `12-catalogo.md` (→ navigatore 3 modalità); nuovo doc "Spazi di lavoro/Ambiti".
- **Done**: ciclo "carica nello Spazio aperto → analizza → assegna (anche a nuovo)"; ingestione aggancia l'ambito.

### Fase 4 — Export su scope + Ambiti salvati  ✅ IMPLEMENTATA (commit 4a→4e)
- **FE**: `ExportAmbito` (ex `SchemaExplorerPage`) che eredita le facce dell'ambito (no "scegli un progetto"); "Esporta selezione" dal banco. "Salva ambito" → vista riutilizzabile nel navigatore.
- **BE**: **sganciare `export-csv-multi` e `project-export-meta`** dal `progettoId` obbligatorio → accettare lo **scope** della lista documenti (categoria/dipartimento/ids/date). Nuovo modello + endpoint **`WorkspaceView`** (ambiti salvati): `id, name, type(project|tipologia|custom), facets(json), ownerId, shared`.
- **Migrazione**: aggiungere tabella `WorkspaceView` (multi-schema, idempotente, come `migrate-compliance-categories`).
- **Doc/Copilot**: riscrivere `20-schema-explorer.md` (→ export su ambito).
- **Done**: export da qualsiasi scope (progetto/dipartimento/tipologia/selezione/salvato).

### Fase 5 — RBAC documenti esteso + Cestino  ✅ IMPLEMENTATA (incl. residui: policy in Impostazioni + retention Cestino per-tenant)
- **FE**: visibilità/abilitazione azioni per USER su own-uploads; `CestinoView` (USER: propri ripristinabili; ADMIN: ripristina o elimina definitivo). Impostazioni → sezione **Documenti** (Cestino/retention + policy permessi USER + default upload).
- **BE**: **enforcement server-side**: `DELETE /documents/:id` = soft per USER se `uploadedById==userId` (oggi solo ADMIN); `cancel`/`disposition` aperti a USER se own-upload; hard-delete (svuota cestino) solo ADMIN. Endpoint Cestino: list (`includeDeleted` esiste), `restore`, `purge` (ADMIN). Scheduler retention (riusa ruolo `scheduler`). Settings: persistere toggle policy + retention (tenant settings/metadata).
- **Doc/Copilot**: riscrivere `11-ruoli-utenti.md` (RBAC + Cestino); nuovo doc "Cestino".
- **Done**: USER gestisce i propri documenti incl. interrompi/elimina-soft; Cestino con ripristino; policy configurabile; tutto in Audit Log.

### Sezioni di contorno (innesto nelle fasi)
- **Dashboard** (Fase 1): rimappare deep-link card → `/workspace?...`; allineare wording scope USER (own-uploads); opz. fette grafico → Tipologia.
- **Costi** (Fase 1/4): aggiungere **"Costi per Tipologia"**; opz. raggruppo per-fase OCR/LLM. ADMIN-only.
- **Impostazioni** (Fase 0 struttura, Fase 5 contenuti): **tab orizzontali** (Aspetto · Provider · Utenti · Documenti · Integrazioni · Forense · Branding); sezione Documenti = nuove impostazioni.
- **Compliance** (Fase 4): una regola può puntare a una **Tipologia** (= categorie); porta contestuale dall'ambito; pagina globale resta in Governance.

## 7. Workstream trasversali
- **Documentazione & Copilot**: ogni fase aggiorna i `.md` della guida + `PAGE_SUGGESTIONS` + (se serve) `help_copilot.md` nella **stessa PR** della superficie. Verificare `assistant/rag_assistant` + `PA_SYSTEM_PROMPT` per riferimenti al workflow.
- **Test**: mantenere verdi i gate esistenti (golden/realtime/flow); aggiungere test per: scope RBAC (own-uploads), soft/hard delete + Cestino, export su scope, assign-bulk, categorie dinamiche.
  - ✅ Unit (no DB): `backend/tests/services/documentScope.test.js` — filtro banco, RBAC own-uploads (`canManageDoc`), export su scope (`buildExportBaseWhere`), policy documenti/retention. Logica estratta in `backend/src/services/documentScope.js`.
  - ✅ Integration: `backend/tests/integration/trash-rbac.test.js` — soft-delete own/altrui, Cestino scoped, restore, purge/svuota solo ADMIN, categorie dinamiche scoped.
  - Da fare: assign-bulk e export-csv-multi su scope via HTTP.
- **Feature flag**: `WORKSPACE_UI` — ON di default dalla 4.x; deep-link retro-compat mantenuti.

## 8. Mappa rotte (retro-compat)
| Vecchia | Nuova |
|---|---|
| `/documents` | `/workspace` (Spazio aperto o "Tutti") |
| `/documents?dipartimentoId=X` | `/workspace?proj=…` / faccia dipartimento |
| `/documents?reviewStatus=X` | `/workspace?review=X` |
| `/catalog` | `/workspace` (navigatore L2) |
| `/batch` | `/workspace` → Ingestione (Automazioni) |
| `/schema-explorer` | `/workspace` → Esporta ambito (resta voce globale) |
| `/processing/:id` | Inspector (drawer) + `/processing/:id` = "pagina intera" |

## 9. Endpoint backend — modifiche
- `GET /api/documents` — già OK (sort/filter/paginazione/`includeDeleted`); **nuovo** `GET /api/documents/categories`.
- `PUT /api/catalog/documents/assign-bulk` — esiste, **da cablare**; + bulk disposition/sign.
- `POST /api/documents/:id/cancel`, `/disposition`, `DELETE /api/documents/:id` — **autorizzazione USER se own-upload** (soft); hard-delete ADMIN.
- `export-csv-multi`, `project-export-meta` — **sganciare da `progettoId`**; accettare scope.
- **Cestino**: list/restore/purge.
- **WorkspaceView**: CRUD ambiti salvati.
- `settings` — persistere policy RBAC + retention cestino.

## 10. RBAC documenti (matrice)
| Azione | USER (own-uploads) | REVIEWER (dipartimento) | ADMIN (globale) |
|---|:--:|:--:|:--:|
| Apri/visualizza | ✓ | ✓ | ✓ |
| Disposition (App/Rif/Rev) | ✓ | ✓ | ✓ |
| Assegna a catalogo | ✓ | ✓ | ✓ |
| Avvia/Riesegui · **Interrompi** | ✓ | ✓ | ✓ |
| Firma · Esporta | ✓ | ✓ | ✓ |
| **Elimina (soft → Cestino)** | ✓ | ✓ | ✓ |
| **Svuota Cestino (hard)** | ✗ | ✗ | ✓ |
| Struttura catalogo / Ingestione / Config | ✗ | dip. | ✓ |

Configurabile da Impostazioni → Documenti. Enforcement server-side + Audit Log.

## 11. Migrazioni dati
1. `WorkspaceView` (ambiti salvati) — Fase 4. Multi-schema idempotente; eseguire su dev `:5443` DIRETTO (non PgBouncer) come da prassi.
2. Settings tenant: chiavi `rbac.userCanDeleteOwn`, `rbac.userCanCancelOwn`, `trash.autoPurgeDays` — Fase 5 (storage settings esistente; verificare se metadata o tabella).
> Nessuna modifica al modello `Document`/catalogo: RBAC usa `uploadedById` + soft-delete già presenti.

## 12. Rischi & mitigazioni
- **Refactor shell ampio** → feature flag + fasi mergiabili + retro-compat deep-link.
- **Parità Inspector** → estrarre i blocchi da `ProcessingPage` riusando la logica (no riscrittura); test di parità.
- **Sicurezza RBAC** → enforcement SOLO server-side (UI è cosmetica); test di autorizzazione own-uploads; soft-delete recuperabile.
- **Ricerca full-text a scala** (`rawText contains`) → valutare `pg_trgm`/FTS o dirottare la ricerca profonda sulla pagina Ricerca (semantica già esistente).
- **Guida fuori sync** → workstream doc nella stessa PR; copilot è keyword-RAG sui .md (nessun re-embedding).
- **Worktree/PgBouncer** → script host su Postgres DIRETTO; `$queryRaw` schema-qualificati (cfr. note progetto).

## 13. Ordine & dipendenze
Fase 0 → 1 → 2 → 3 → 4 → 5, con sezioni di contorno innestate (vedi §6) e workstream doc/test continui. Fasi 1 e 2 danno il valore maggiore (anarchia + parità dettaglio); Fase 4 scioglie la rigidità dell'export; Fase 5 chiude RBAC/Cestino.
