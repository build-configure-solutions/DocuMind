# Avvio dai sorgenti

Questa guida avvia DocuMind **costruendo le immagini dal codice**: è il percorso per lo
sviluppo, le prove in locale e le personalizzazioni. Per un server di produzione con le
immagini già pronte e HTTPS automatico segui invece
[`INSTALLAZIONE_PRODUZIONE.md`](INSTALLAZIONE_PRODUZIONE.md).

Lo stack è descritto da `docker-compose.2.0.yml` ("2.0" indica l'architettura a microservizi,
non la versione): `api`, `worker`, `watcher`, `scheduler`, `frontend`, PostgreSQL con pgvector,
PgBouncer, Redis, MinIO e `signature-verifier`. Read-replica, Ollama e LDAP sono opzionali.

---

## 1. Prerequisiti e configurazione

- **Docker** con Docker Compose v2 (Docker Desktop su Windows/macOS, Docker Engine su Linux),
  almeno 8 GB di RAM assegnati a Docker.
- Una chiave di un **provider LLM** (Anthropic, OpenAI, Azure OpenAI / AI Foundry) oppure
  Ollama in locale (§4).

```bash
git clone https://github.com/build-configure-solutions/DocuMind.git
cd DocuMind
cp .env.example .env
```

Nel `.env` imposta almeno `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_SECRET`
(valori lunghi e casuali, es. `openssl rand -base64 32`) e la chiave del provider LLM.
Il compose passa ai container **solo** le variabili elencate in `docker-compose.2.0.yml`:
le personalizzazioni vanno nel `.env`, non nel compose.

Per accorciare i comandi definisci un alias. In bash:

```bash
alias dc='docker compose -f docker-compose.2.0.yml -p documind --env-file .env'
```

In PowerShell (aggiungilo al `$PROFILE` per averlo sempre):

```powershell
function dc { docker compose -f docker-compose.2.0.yml -p documind --env-file .env @args }
```

Nel resto della guida `dc` sta per `docker compose -f docker-compose.2.0.yml -p documind --env-file .env`.
Il **project name** (`-p documind`) decide quali volumi (database, documenti) usa lo stack:
tienilo sempre uguale.

## 2. Primo avvio

Solo la prima volta, su database vuoto: migrazioni, utente SuperAdmin e libreria dei template
starter.

```bash
dc --profile init run --rm init
```

Viene creato il SuperAdmin **`admin`** con password **`admin123`** (cambio obbligatorio al
primo accesso). Nessun ente viene creato: si aggiungono dalla console SuperAdmin. Su un
database esistente l'init non reimposta la password e si può rilanciare senza danni.

Viene creata anche la libreria dei template starter (ente di sistema `template_library`, nascosto),
da cui la casella *Includi template starter* copia i template in un nuovo ente. Da solo:
`dc --profile init run --rm init node prisma/seed-starter.js`.

## 3. Avvio, verifica e arresto

```bash
dc up -d --build      # avvio; --build serve dopo ogni aggiornamento del codice
dc ps                 # i servizi devono essere "running" / "healthy"
dc logs -f api        # log di un servizio (Ctrl+C per uscire)
dc down               # arresto, i dati restano
dc down -v            # arresto e cancellazione di TUTTI i dati dello stack
```

| Servizio | Indirizzo |
|---|---|
| Interfaccia | http://localhost:3010 |
| Console SuperAdmin | http://localhost:3010/superadmin/login |
| API / stato | http://localhost:3011/api/health |
| Console MinIO | http://localhost:9011 |
| PostgreSQL / PgBouncer | localhost:5443 / localhost:6432 |

Per aggiornare: `git pull`, poi `dc up -d --build`. Le migrazioni del database partono da
sole all'avvio dell'API.

## 4. Opzioni

**Storage dei documenti.** Default `local` (volume Docker). Per MinIO/S3 imposta
`STORAGE_BACKEND=s3` nel `.env` (le variabili `S3_*` puntano già al MinIO dello stack);
per Azure Blob `STORAGE_BACKEND=azure` e `AZURE_STORAGE_CONNECTION_STRING`. L'immagine di
MinIO si cambia con `MINIO_IMAGE`.

**LLM locale (Ollama).**

```bash
dc --profile local-llm up -d
```

Ollama risponde su `localhost:11444`; i modelli si scaricano dall'interfaccia
(*Impostazioni → Provider*).

**Cartella dei batch.** Il `watcher` vede solo `/app/watch`, montata dalla cartella dell'host
indicata in `WATCH_FOLDER_20` (es. `WATCH_FOLDER_20=/srv/documind/watch` oppure
`D:/Watch` su Windows). Dopo averla cambiata: `dc up -d api worker watcher scheduler`. Nel job
batch indica `/app/watch/<sottocartelle>` oppure il percorso dell'host sotto quella radice.

**Interfaccia classica.** La shell "Spazi di lavoro" è attiva di default. Per costruire il
frontend con le pagine separate (Document Analyzer, Catalogo, Batch) imposta
`VITE_WORKSPACE_UI=false` e ricostruisci il frontend.

## 5. Pack di paese (Italia, Romania, Spagna)

Il paese dei documenti si sceglie alla build con `SKILL_PACK`: categorie, prompt, lingue OCR
e regole di validazione seguono il pack. Interfaccia e motivazioni restano in italiano.

| Pack | `SKILL_PACK` | Lingue OCR |
|---|---|---|
| PA Italia (default) | *(vuoto)* | `ita+eng` |
| PA Romania | `ro-RO` | `ron+eng` |
| PA España | `es-ES` | `spa+eng` |

Dopo averlo impostato nel `.env` va ricostruito **tutto** il backend, perché i quattro ruoli
devono avere lo stesso pack:

```bash
dc up -d --build api worker watcher scheduler
```

Variabili facoltative: `OCR_LANGUAGES` (più lingue, es. `ita+ron+spa+eng`), `DOCUMENT_LOCALE`
(profilo di validazione senza cambiare pack), `TESSERACT_LANG_PATH=/usr/share/tessdata`
(modelli OCR inclusi nell'immagine, per server senza accesso a Internet). I template starter
sono pensati per la PA italiana: con un pack di altri paesi la casella *Includi template starter*
non è attiva di default. I pack si modificano in
`backend/scripts/locale-packs/` e si rigenerano con `build-locale-packs.py`.

## 6. Prestazioni e scaling

| Variabile (`.env`) | Default | Effetto | Da ricreare |
|---|---|---|---|
| `QUEUE_CONCURRENCY` | `3` | documenti in parallelo **per worker**; con un provider remoto si può alzare (es. `8`) | `worker` |
| `BATCH_INGEST_CONCURRENCY` | `3` | file presi in carico in parallelo dal watcher | `watcher` |
| `PGBOUNCER_POOL_SIZE` | `60` | connessioni verso PostgreSQL (max 100): alzarla se aggiungi worker | `pgbouncer` + backend |
| `PIPELINE_MODE` | `monolith` | `flow` attiva la pipeline a stadi (`PIPELINE_*_CONCURRENCY`) | `worker` |

Più worker:

```bash
dc up -d --scale worker=3
```

Documenti elaborati in parallelo in totale = **worker × `QUEUE_CONCURRENCY`**. Nell'app,
*Impostazioni → Validazione AI "auto"* e un modello più veloce per classificazione e
validazione riducono molto i tempi. Dettagli in [`RUNBOOK_SCALING.md`](RUNBOOK_SCALING.md).

## 7. Read-replica

Sposta le letture pesanti (costi, analytics, ricerca dell'assistente) su una replica in
streaming. Si attiva con il profilo `with-replica` e la variabile `REPLICA_DATABASE_URL`:

```bash
# nel .env:
# REPLICA_DATABASE_URL=postgresql://documind:<POSTGRES_PASSWORD>@pgbouncer-replica:5432/documind?schema=public
dc --profile with-replica up -d
```

Su un database già inizializzato serve prima creare il ruolo `replicator`: vedi
[`RUNBOOK_SCALING.md`](RUNBOOK_SCALING.md) §2b.

## 8. Firma digitale

Il servizio `signature-verifier` **verifica** le firme dei PDF caricati (si attiva in
*Impostazioni → Forense*) e **firma** i documenti in PAdES se trova un certificato PKCS#12.
Per un certificato di prova:

```bash
mkdir certs
dc run --rm --no-deps -v "$PWD/certs:/out" signature-verifier python gen_test_cert.py /out/firma-test.p12 test
```

Poi nel `.env` `SIGNING_CERT_PATH=/certs/firma-test.p12` e `SIGNING_CERT_PASSWORD=test`, e
`dc up -d signature-verifier`. In produzione usa un certificato emesso per l'ente
(`SIGNING_CERT_DIR` per la cartella); per una firma qualificata eIDAS serve un QTSP/HSM.

## 9. Due installazioni sulla stessa macchina

Due stack possono convivere se hanno project name, suffisso dei container e porte diversi.
Per il secondo usa un altro `-p` (es. `-p documind-test`) e nel suo `.env`:

```dotenv
STACK_SUFFIX=test
FRONTEND_PORT_20=3020
BACKEND_PORT_20=3021
PG_PORT_20=5453
PGBOUNCER_PORT_20=6442
MINIO_PORT_20=9020
MINIO_CONSOLE_PORT_20=9021
OLLAMA_PORT_20=11454
LDAP_PORT_20=1399
```

## 10. Problemi comuni

| Sintomo | Causa e rimedio |
|---|---|
| Build ferma a `apk add` con `unable to select packages`, oppure a `npm install` / `npx` con `SELF_SIGNED_CERT_IN_CHAIN` | La rete della macchina ispeziona l'HTTPS (antivirus con scansione web, proxy aziendale) e i container non riconoscono il suo certificato. Sospendi la scansione HTTPS durante la build, oppure usa le immagini pronte ([`INSTALLAZIONE_PRODUZIONE.md`](INSTALLAZIONE_PRODUZIONE.md)). |
| `Conflict. The container name "/documind-…" is already in use` | Esiste già un container con quel nome, di un altro stack o di un avvio con un altro `-p`. Non cancellarlo se appartiene a un'altra installazione: usa un altro `STACK_SUFFIX` (§9), oppure `down` con il project name usato in precedenza. |
| `Bind for 0.0.0.0:3010 failed: port is already allocated` | Un altro programma o stack usa la porta: cambia le porte nel `.env` (§9). |
| Login SuperAdmin rifiutato | Il database è nuovo (password `admin123`) oppure il project name è cambiato e lo stack è partito su volumi vuoti: controlla con `docker compose ls -a`. Verifica l'utente con la query qui sotto. |
| `REDIS_PASSWORD obbligatorio` | Manca nel `.env`: generane una con `openssl rand -base64 32`. |
| L'API non risponde su :3011 | `dc logs api`: di solito il database non è ancora pronto. |
| Job batch che non elabora nulla | Il percorso non è sotto la cartella montata (§4): controlla `WATCH_FOLDER_20` e `dc logs watcher`. |
| `QUEUE_CONCURRENCY` alzato ma nessun effetto | Ricrea il worker (`dc up -d worker`) e controlla le connessioni libere (`PGBOUNCER_POOL_SIZE`). |
| Pulsante **Firma** grigio | Certificato non configurato (§8). |
| `mkdir /run/desktop/mnt/host/d: file exists` (Docker Desktop su Windows) | Docker Desktop ha perso l'accesso al disco: *Quit*, poi `wsl --shutdown`, riapri Docker Desktop e riprova. |

Verifica del SuperAdmin (in PowerShell la query va passata da stdin con `@' … '@`, perché le
virgolette doppie negli argomenti vengono tolte):

```bash
dc exec -T postgres psql -U documind -d documind -c 'SELECT username, "isActive", "mustChangePassword" FROM "SuperAdmin";'
```

```powershell
@'
SELECT username, "isActive", "mustChangePassword" FROM "SuperAdmin";
'@ | dc exec -T postgres psql -U documind -d documind
```

Password dimenticata (torna `admin123`, con cambio obbligatorio):

```bash
dc exec -T postgres psql -U documind -d documind -c "CREATE EXTENSION IF NOT EXISTS pgcrypto; UPDATE \"SuperAdmin\" SET \"passwordHash\" = crypt('admin123', gen_salt('bf', 10)), \"mustChangePassword\" = true WHERE username = 'admin';"
```
