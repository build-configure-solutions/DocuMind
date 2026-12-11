# Manuale — Avvio / Arresto dello stack DocuMind 4.0

Guida operativa per accendere e spegnere lo stack **4.x** (branch `4.0`, ultima release
`v4.5.1-onprem`) con l'architettura a microservizi, inclusa la **read-replica**.
Tutti i comandi sono per **PowerShell** su Windows.

> **"2.0" nel nome del file non è la versione.** `docker-compose.2.0.yml` descrive
> l'*architettura* introdotta con la 2.0 (api / worker / watcher / scheduler, PgBouncer,
> MinIO, read-replica). Lanciato dalla cartella della 4.0 costruisce il **codice 4.x**.
> `docker-compose.yml` (senza `-f`) è invece lo stack *classico* con un solo backend:
> per la 4.0 usa sempre `docker-compose.2.0.yml`.

| | Linea 2.0 / 3.x | Linea 4.x |
|---|---|---|
| Cartella | `C:\progetti\documind-2.0` | `C:\progetti\documind` |
| Project name | `documind-20` | **`documind-40`** |
| Container | `documind-…-20` | **`documind-…-40`** (suffisso: `STACK_SUFFIX`) |
| Volumi / rete | `documind-20_*` | `documind-40_*` (separati) |
| Porte host (default) | 3010 / 3011 / 5443 / … | **le stesse** — vedi §9 per tenerli accesi insieme |

> ⚠️ **Prima di tutto: con quale project name gira la *tua* 4.0?** Il project name (`-p`)
> decide quali **volumi** (database, documenti) usa lo stack. Se la 4.0 è stata avviata la
> prima volta *senza* `-p`, il nome è **`documind-20`** e i tuoi dati stanno nei volumi
> `documind-20_*`: avviandola con `-p documind-40` parte su un database **vuoto** (login
> rifiutato, nessun ente, nessun documento). Per scoprirlo, con lo stack acceso:
> ```powershell
> docker compose ls -a
> ```
> La riga con `CONFIG FILES` = `…\documind-ai-4.0\docker-compose.2.0.yml` riporta il nome
> (`NAME`) da usare **sempre**, in tutti i comandi di questo manuale (`-p <nome>`) e nella
> funzione `d40` (§1). Il suffisso `-40` dei container (`documind-api-40`…) viene da
> `STACK_SUFFIX` e **non** indica il project name.
>
> **Esempio — installazione di questa macchina:** la 4.x gira come **`documind-20`** dalla
> cartella `documind-ai-4.0` (dati nei volumi `documind-20_*`). Quindi qui i comandi vanno
> lanciati con `-p documind-20` al posto di `-p documind-40`; la vera 2.0 non va avviata
> sugli stessi volumi (§8).

---

## 1. Prerequisiti

- **Docker Desktop** attivo (motore Linux / WSL2) e disco `D:` accessibile
  (*Settings → Resources → File sharing*).
- Cartella del progetto: `C:\progetti\documind`, sul branch `4.0`
  aggiornato:
  ```powershell
  cd "C:\progetti\documind"
  git checkout 4.0
  git pull
  ```
- File **`.env`** nella root della cartella (segreti: `POSTGRES_PASSWORD`,
  `REDIS_PASSWORD`, `JWT_SECRET`, chiavi LLM…). Puoi copiarlo da quello della 2.0;
  le variabili opzionali della 4.0 sono elencate in fondo a `.env.example`.
  Per la cartella dei batch e le prestazioni vedi la tabella al §7.1.

### Scorciatoia consigliata (una tantum)
Aggiungi al tuo `$PROFILE` di PowerShell una funzione che incapsula i flag lunghi:

```powershell
function d40 {
  Set-Location 'C:\progetti\documind'
  docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env @args
}
```

Ricarica (`. $PROFILE`) e poi usa `d40 ps`, `d40 up -d`, ecc. **Nel resto del manuale i
comandi sono scritti per esteso**; tra parentesi trovi l'equivalente con `d40`.

> Se la tua 4.0 gira come `documind-20` (vedi il riquadro in cima), metti `-p documind-20`
> nella funzione `d40` e sostituisci `documind-40` con `documind-20` nei comandi per esteso.

---

## 2. Primo avvio (inizializzazione DB — UNA SOLA VOLTA)

Da fare solo su database **fresco** (volumi `documind-40_*` appena creati): applica
migrazioni + seed.

```powershell
cd "C:\progetti\documind"
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env --profile init run --rm init
```
(`d40 --profile init run --rm init`)

Crea il SuperAdmin **`admin`** (password `admin123`, cambio obbligatorio al primo login);
nessun ente viene creato, si aggiungono dal pannello SuperAdmin. Salta questo passo se il DB
esiste già: su un DB esistente **non** reimposta la password.

> Le installazioni **on-prem** (immagini del vendor-tool, `seed-onprem`) creano invece
> `systemadmin` / `admin_documind_2026!` e il tenant donor dei template starter.

> **Dati di un avvio precedente.** Se avevi già avviato la 4.0 con questo compose *senza*
> `-p`, i dati sono nei volumi `documind-20_*`: usa `-p documind-20` (non `documind-40`)
> per ritrovarli. All'avvio la 4.0 aggiorna lo schema (tabelle ambiti salvati, Aree…):
> un DB aggiornato così non va più riusato dalla 2.0. Fai un backup prima.

---

## 3. Avvio normale (senza replica)

```powershell
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env up -d --build
```
(`d40 up -d --build`)

Avvia: `postgres`, `pgbouncer`, `redis`, `minio`, `signature-verifier`, i 4 ruoli backend
(`api`, `worker`, `watcher`, `scheduler`) e `frontend`. Restano spenti finché non li attivi
con il profilo: read-replica (`with-replica`, §6), Ollama (`local-llm`), LDAP (`dev`).

`--build` serve dopo ogni `git pull`: le immagini contengono il codice. Senza, Docker
riusa le immagini già costruite (anche di una versione precedente).

### Accesso
| Servizio | URL host |
|---|---|
| Frontend (UI) | http://localhost:3010 |
| API / health | http://localhost:3011/api/health |
| Console MinIO (storage S3) | http://localhost:9011 |
| Postgres (primary) | localhost:5443 |
| PgBouncer (primary) | localhost:6432 |

Dopo il login devi vedere la voce **"Spazi di lavoro"** nella barra laterale e la versione
**4.1.1** in *Impostazioni*.

### Interfaccia "Spazi di lavoro"
Dalla 4.1.1 la nuova shell è **attiva di default**. Per costruire il frontend con le pagine
3.x (Document Analyzer, Catalogo e Batch separati):
```powershell
$env:VITE_WORKSPACE_UI='false'
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env up -d --build frontend
```
Per provarla/disattivarla al volo senza ricostruire, dalla console del browser (F12):
`localStorage.setItem('documind_workspace_ui','0')` (oppure `'1'`) e ricarica la pagina.

### Storage documenti (opzionale)
Default `local` (volume Docker). Per usare **MinIO/S3**:
```powershell
$env:STORAGE_BACKEND='s3'
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env up -d
```

### LLM locale (opzionale)
```powershell
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env --profile local-llm up -d
```
Ollama risponde su `localhost:11444`. I modelli si scaricano ed eliminano dalla UI
(*Impostazioni → Provider*). Il compose imposta `OLLAMA_KEEP_ALIVE=24h` e
`OLLAMA_MAX_LOADED_MODELS=1` (sovrascrivibili nel `.env`).

### Cartella dei batch (watch)
Il watcher gira in un container e vede **solo** `/app/watch`, montata dalla cartella indicata
nel `.env`. Nello stack 4.0 la variabile è **`WATCH_FOLDER_20`** (non `WATCH_FOLDER`, che vale
solo per lo stack classico):
```
WATCH_FOLDER_20=D:/Watch
```
Dopo averla cambiata ricrea i container backend (`d40 up -d api worker watcher scheduler`).
Nel job batch indica il percorso **visto dal container**
(`/app/watch/<sottocartelle>`) oppure, dalla 4.2.1, direttamente il percorso Windows sotto la
cartella montata (`D:\Watch\...`), che viene tradotto. Un percorso non raggiungibile viene
rifiutato alla creazione del job. Verifica che il container veda i file:
```powershell
docker exec documind-watcher-40 ls /app/watch
```

---

## 4. Verifica dello stato

```powershell
# stato dei container
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env ps      # (d40 ps)

# i ruoli devono risultare healthy
docker ps --filter "name=-40" --format "{{.Names}}  {{.Status}}"

# health applicativo
Invoke-RestMethod http://localhost:3011/api/health

# log di un ruolo (CTRL+C per uscire)
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env logs -f api   # (d40 logs -f api)
```

---

## 5. Arresto

```powershell
# Stop tenendo i DATI (volumi preservati) — il caso normale
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env down          # (d40 down)

# Stop + AZZERA i volumi 4.0 (DB, redis, uploads, minio) — fresh install al prossimo avvio
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env down -v        # (d40 down -v)

# Spegnere SOLO alcuni ruoli (es. fermare l'elaborazione lasciando su l'API)
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env stop worker watcher
```

> ⚠️ `down -v` cancella anche i dati dei tenant: usalo solo per ripartire da zero.
> Cancella i volumi del project name indicato con `-p`: se la tua 4.0 gira come
> `documind-20` (riquadro in cima), `down -v -p documind-20` cancella **i tuoi dati 4.0**.
> Se hai attivato la replica, aggiungi `--profile with-replica` al `down` per fermarla.

---

## 6. Read-replica (replicator) — avvio e arresto

La replica sposta le **letture pesanti** (costi, analytics, ricerca assistente) su una copia
in streaming, liberando il primary. È **opt-in**: parte solo col profilo `with-replica` e si
attiva lato app solo se è impostata `REPLICA_DATABASE_URL`.

### 6a. Caso A — database FRESCO (volumi appena creati)
Il ruolo `replicator` viene creato in automatico dall'init del primary. Basta:

```powershell
$env:REPLICA_DATABASE_URL='postgresql://documind:documind_secret@pgbouncer-replica:5432/documind?schema=public'
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env --profile with-replica up -d
```

> Sostituisci utente/password con quelli del tuo `.env` (`POSTGRES_USER`/`POSTGRES_PASSWORD`).

### 6b. Caso B — primary GIÀ inizializzato (volume esistente)
L'init non rigira su un DB già popolato: il ruolo `replicator` va creato a mano **una volta**.

```powershell
# 1) ruolo di replication + regola pg_hba sul primary (una tantum)
docker exec documind-postgres-40 psql -U documind -d documind -c "CREATE ROLE replicator WITH REPLICATION LOGIN PASSWORD 'replicator_secret';"
docker exec documind-postgres-40 sh -c 'echo "host replication replicator all scram-sha-256" >> "$PGDATA/pg_hba.conf"'

# 2) ricrea il primary per applicare i parametri WAL del compose (breve restart, dati salvi)
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env up -d postgres

# 3) avvia replica + pooler e attiva la env (riavvia anche i ruoli backend per recepirla)
$env:REPLICA_DATABASE_URL='postgresql://documind:documind_secret@pgbouncer-replica:5432/documind?schema=public'
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env --profile with-replica up -d
```

> Se nel `.env` hai cambiato `REPLICATION_PASSWORD`, usa quel valore al posto di
> `replicator_secret` nella `CREATE ROLE`. L'URL non cambia: usa le credenziali
> applicative `documind`, mentre la replication usa `replicator`.

### Verifica replica
```powershell
# streaming attivo (lato primary) → atteso: walreceiver | streaming | async
docker exec documind-postgres-40 psql -U documind -d documind -c "SELECT application_name, state, sync_state FROM pg_stat_replication;"

# la replica è in sola lettura → atteso: t
docker exec documind-postgres-replica-40 psql -U documind -d documind -tAc "SELECT pg_is_in_recovery();"
```

### Arresto / disattivazione replica
```powershell
# ferma solo i servizi replica (l'app torna a leggere dal primary se togli la env)
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env --profile with-replica stop postgres-replica pgbouncer-replica

# disattiva lato app: rimuovi la env e riavvia i ruoli backend
Remove-Item Env:\REPLICA_DATABASE_URL
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env up -d api worker watcher scheduler

# stop completo includendo la replica
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env --profile with-replica down
```

> Senza `REPLICA_DATABASE_URL` tutte le letture tornano sul primary: comportamento invariato.
> L'ingestion, i conteggi/dashboard e gli export restano **sempre** sul primary (read-after-write).

---

## 7. Prestazioni e scaling

### 7.1 Variabili del `.env`
Il compose passa ai container **solo** le variabili elencate in `docker-compose.2.0.yml`:
queste sono quelle per le prestazioni (dalla 4.2.2; prima `QUEUE_CONCURRENCY` nel `.env` era
ignorata). Dopo ogni modifica ricrea i container interessati.

| Variabile | Default | A cosa serve | Container da ricreare |
|---|---|---|---|
| `QUEUE_CONCURRENCY` | `3` | Documenti elaborati in parallelo **da ogni worker**. Con un provider remoto (Claude, OpenAI) il worker aspetta la rete: si può alzare (es. `8`). | `worker` |
| `BATCH_INGEST_CONCURRENCY` | `3` | File presi in carico in parallelo dal watcher (hash, copia, analisi forense, accodamento). | `watcher` |
| `PGBOUNCER_POOL_SIZE` | `60` | Connessioni PgBouncer → Postgres. In *session mode* ogni connessione aperta dai container resta occupata anche da ferma: va alzata se aggiungi worker. Deve restare sotto `max_connections` di Postgres (100). | `pgbouncer` + backend |
| `BATCH_RECONCILE_MS` | `30000` | Ogni quanto il watcher riallinea i job batch con il DB (rete di sicurezza oltre agli avvisi immediati dell'API). | `watcher` |
| `PIPELINE_OCR_CONCURRENCY` / `PIPELINE_LLM_CONCURRENCY` / `PIPELINE_EMBED_CONCURRENCY` | `2` | Parallelismo per stadio, **solo** con `PIPELINE_MODE=flow`. | `worker` |
| `WATCH_FOLDER_20` | `./watch` | Cartella host montata su `/app/watch` per i batch (vedi §3). | backend |

Esempio usato in produzione (2 worker, provider Claude):
```
QUEUE_CONCURRENCY=8
BATCH_INGEST_CONCURRENCY=6
PGBOUNCER_POOL_SIZE=60
```

### 7.2 Più worker
```powershell
# 2 worker al volo
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env up -d --build --scale worker=2 pgbouncer api worker watcher scheduler

# oppure con l'override (default 3 repliche, N con WORKER_REPLICAS)
$env:WORKER_REPLICAS='4'
docker compose -f docker-compose.2.0.yml -f docker-compose.scale.yml -p documind-40 --env-file .env up -d
```
I worker diventano `documind-40-worker-1`, `-2`, … Documenti in parallelo in totale =
**worker × `QUEUE_CONCURRENCY`**. Dettagli: [`RUNBOOK_SCALING.md`](RUNBOOK_SCALING.md) (i
comandi lì sono scritti per la 2.0: sostituisci `-20` con `-40`).

### 7.3 Verifica
```powershell
# il worker ha ricevuto il valore? (vuoto = il compose non lo passa → aggiorna il branch)
docker exec documind-40-worker-1 printenv QUEUE_CONCURRENCY

# connessioni al DB durante un batch (se il totale è vicino a PGBOUNCER_POOL_SIZE, alzalo)
docker exec documind-postgres-40 psql -U documind -d documind -c "SELECT state, count(*) FROM pg_stat_activity WHERE datname='documind' GROUP BY 1;"

# errori di rate-limit del provider (se compaiono, abbassa QUEUE_CONCURRENCY)
docker logs --since 1h documind-40-worker-1 2>&1 | Select-String -Pattern "429|rate.?limit|overloaded"
```

### 7.4 Impostazioni dell'app che pesano sui tempi
In *Impostazioni* (non nel `.env`):
- **Validazione AI → "auto"**: la chiamata al modello si fa solo per le tipologie con regole di
  business (le regole del template e la compliance restano sempre attive). Sul batch di prova
  ha portato l'elaborazione media da 75 a 43 s per documento.
- **Modello per fase**: un modello più veloce (es. Haiku) per classificazione e validazione,
  Sonnet per l'estrazione.

Il tempo per documento è dominato dalla generazione delle risposte del modello: l'estrazione di
un documento lungo e strutturato (checklist, determine) richiede 50–60 s anche senza attese.

---

## 8. Passare tra 2.0 e 4.0 (stesse porte)

Con le porte di default i due stack **non possono essere accesi insieme**, ma i nomi dei
container e i volumi sono separati: puoi alternarli senza perdere dati.

```powershell
# spegni la 2.0 (dalla sua cartella)
cd C:\progetti\documind-2.0
docker compose -f docker-compose.2.0.yml -p documind-20 --env-file .env down

# accendi la 4.0
cd "C:\progetti\documind"
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env up -d
```
Per tornare alla 2.0: `down` della 4.0 (`-p documind-40`), poi `up -d` della 2.0
(`-p documind-20`).

> ⚠️ Vale solo se la 4.0 ha un project name **diverso** dalla 2.0. Se la tua 4.0 gira come
> `documind-20` (riquadro in cima), 2.0 e 4.0 condividono i volumi `documind-20_*`, già
> aggiornati allo schema 4.x: **non avviare la 2.0** su quei dati, e i due stack non possono
> stare accesi insieme (§9). Per tenerli separati serve migrare i dati 4.x su un project name
> proprio (backup `pg_dump` + ripristino), non basta cambiare `-p`.

---

## 9. Tenere accese 2.0 e 4.0 insieme

Cambia le porte host nel `.env` **della 4.0** (righe già pronte, commentate, in fondo a
`.env.example`):

```dotenv
FRONTEND_PORT_20=3020
BACKEND_PORT_20=3021
PG_PORT_20=5453
PGBOUNCER_PORT_20=6442
MINIO_PORT_20=9020
MINIO_CONSOLE_PORT_20=9021
OLLAMA_PORT_20=11454
LDAP_PORT_20=1399
```

Poi `d40 up -d`: la 4.0 risponde su http://localhost:3020 (UI) e http://localhost:3021 (API),
la 2.0 resta su 3010/3011. Il suffisso dei container si cambia con `STACK_SUFFIX`
(default `40`) se ti serve un terzo stack.

---

## 10. Firma digitale (verifica e firma PAdES)

Il servizio `signature-verifier` fa due cose distinte:

| Funzione | Cosa serve | Dove si vede |
|---|---|---|
| **Verifica** delle firme nei PDF caricati (forense, Fase 2) | Niente: è attiva se in *Impostazioni → Forense* spunti **"Verifica firma digitale"** | Pannello forense → "Firma digitale" |
| **Firma PAdES** dei documenti (pulsante **Firma**) | Un certificato **PKCS#12 (.p12)** montato nel servizio | *Impostazioni → Forense* → "Firma PAdES dei documenti" |

Senza certificato il pulsante **Firma** resta grigio ("Certificato di firma non configurato").

### Certificato di TEST (solo sviluppo)
Genera un `.p12` self-signed nella cartella `certs` del progetto, usando l'immagine del servizio:
```powershell
mkdir certs
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env build signature-verifier
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env run --rm --no-deps -v "${PWD}/certs:/out" signature-verifier python gen_test_cert.py /out/firma-test.p12 test
```
Poi nel `.env`:
```dotenv
SIGNING_CERT_PATH=/certs/firma-test.p12
SIGNING_CERT_PASSWORD=test
```
e riavvia il servizio: `d40 up -d signature-verifier`.

> Una firma con il certificato di test è **tecnica** (catena non fidata). In produzione usa un
> `.p12` emesso dalla CA dell'ente (cartella diversa: `SIGNING_CERT_DIR=<cartella>` nel `.env`);
> per una firma **qualificata** eIDAS serve un QTSP/HSM.

### Verifica
```powershell
# il servizio risponde e vede il certificato → {"configured":true,"tsa":false}
docker exec documind-signature-verifier-40 python -c "import urllib.request;print(urllib.request.urlopen('http://127.0.0.1:8000/sign-config').read().decode())"

# smoke-test completo del servizio (firma, verifica, CAdES, forense immagine)
docker exec documind-signature-verifier-40 python selftest.py
```
In *Impostazioni → Forense* la riga "Firma PAdES dei documenti" diventa **certificato configurato**
e il pulsante **Firma** si attiva (ADMIN/REVIEWER, solo PDF elaborati).

---

## 11. Troubleshooting rapido

| Sintomo | Causa / Rimedio |
|---|---|
| `error while creating mount source path '/run/desktop/mnt/host/d/…/watch': mkdir /run/desktop/mnt/host/d: file exists` | Docker Desktop ha perso l'aggancio al disco `D:` (tipico dopo standby/riavvio). Chiudi Docker Desktop (*Quit*), lancia `wsl --shutdown`, riaprilo e rilancia `up -d`. Se persiste: riavvia Windows, verifica *File sharing*, o sposta la cartella di watch su C: con `WATCH_FOLDER_20=C:/documind-watch` nel `.env` (lo stack 4.0 legge `WATCH_FOLDER_20`, non `WATCH_FOLDER`). |
| Login SuperAdmin "invalid login" subito dopo un avvio | Quasi sempre lo stack è partito su un **database vuoto** perché è cambiato il project name (es. `-p documind-40` invece di `documind-20`): controlla con `docker compose ls -a` (riquadro in cima). Se il progetto è giusto, verifica l'utente e, se serve, reimposta la password: vedi **"Login SuperAdmin rifiutato"** sotto la tabella. Con lo stack 4.0 l'utente è `admin` (`systemadmin` esiste solo on-prem). |
| `Conflict. The container name "/documind-minio-40" is already in use` dopo aver cambiato `-p` | I container `-40` esistono già sotto l'altro project name: elencali con `docker compose ls -a`, poi `down` (senza `-v`) con il project name **vecchio**, oppure torna a usare quello. Non serve cancellare i volumi. |
| `relation "superadmin" does not exist` con `psql -c '… "SuperAdmin" …'` | PowerShell toglie le virgolette doppie dagli argomenti: passa la query a `psql` via stdin con un blocco `@' … '@` (vedi "Login SuperAdmin rifiutato" sotto la tabella). |
| `Conflict. The container name "/documind-…-20" is already in use` | Stai usando un compose vecchio (container `-20`): fai `git pull` sul branch `4.0`. Se il nome è `-40`, c'è un avvio precedente della 4.0: `d40 down` e riprova. |
| `Bind for 0.0.0.0:3010 failed: port is already allocated` | La 2.0 (o un altro stack) usa la stessa porta: spegnila (§8) o cambia le porte (§9). |
| Job batch su `D:/Watch/...` che non elabora nulla | Il watcher gira in un container e vede solo `/app/watch`, montata da `WATCH_FOLDER_20`. Metti nel `.env` la radice (es. `WATCH_FOLDER_20=D:/Watch`), ricrea i container (`up -d api worker watcher scheduler`) e nel job usa `/app/watch/<sottocartelle>` oppure il percorso Windows sotto quella radice (viene tradotto). Dalla 4.2.1 un percorso non raggiungibile viene rifiutato alla creazione del job. |
| Aumentato `QUEUE_CONCURRENCY` o aggiunto un worker ma il batch non accelera | Prima della 4.2.2 la variabile non arrivava al container: `docker exec documind-40-worker-1 printenv QUEUE_CONCURRENCY` stampa vuoto → aggiorna il branch e ricrea (`up -d --build worker`). Poi controlla le connessioni (§7.3): se sono tutte occupate alza `PGBOUNCER_POOL_SIZE`. |
| Batch lento anche con la coda vuota | Il tempo è nelle chiamate al modello (estrazione/validazione): vedi §7.4 (validazione AI "auto", modello per fase). |
| Job batch creato dall'interfaccia ma nessun file elaborato (stack a più container) | Dalla 4.2.2 il job viene avviato dal container `watcher` (avviso via Redis, riallineamento ogni `BATCH_RECONCILE_MS`): controlla `docker logs documind-watcher-40` per "Started watching folder" e il percorso osservato. |
| Vedo solo backend/frontend/postgres/redis, niente api/worker/watcher | Hai lanciato `docker compose up -d` senza `-f`: è lo stack classico. Usa `-f docker-compose.2.0.yml` (o `d40`). |
| Manca "Spazi di lavoro" o la versione in *Impostazioni* non è quella attesa | Immagini vecchie: `d40 up -d --build`; poi ricarica il browser con Ctrl+F5. Controlla anche `VITE_WORKSPACE_UI` e `localStorage.documind_workspace_ui`. |
| `git pull` rifiutato: `local changes … docker-compose.2.0.yml` | Modifiche locali al compose: `git diff docker-compose.2.0.yml`, poi `git checkout -- docker-compose.2.0.yml` (o `git stash`). Le personalizzazioni vanno nel `.env`, non nel compose. |
| `REDIS_PASSWORD obbligatorio` all'avvio | Manca/è vuoto nel `.env`. Genera: `openssl rand -base64 32`. |
| API non risponde su :3011 | `d40 logs api` — spesso il DB non è ancora healthy; attendi o controlla `postgres`. |
| Replica non va in streaming | Sul primary esistente manca il ruolo `replicator` (§6b) o i parametri WAL (ricrea `postgres`). Controlla `d40 logs postgres-replica`. |
| Pannello forense: "Firma digitale: **Errore**" | Il PDF ha una struttura non conforme (tipico dei file ri-salvati da editor). Dalla 4.1.2+ il servizio lo legge in modalità tollerante: ricostruisci `signature-verifier` (`d40 up -d --build signature-verifier`) e usa **Rianalizza** nel pannello forense. |
| Pulsante **Firma** grigio | Certificato non configurato: vedi §10. |
| Tenant residui dopo reset | Il `down` non ha rimosso i volumi: usa `down -v` (azzera tutto lo stack 4.0). |

### Login SuperAdmin rifiutato

Verifica l'utente nel database in uso. La query va passata a `psql` via stdin con il blocco
`@' … '@`, perché PowerShell toglie le virgolette doppie dagli argomenti; la riga finale `'@`
deve stare a inizio riga:
```powershell
@'
SELECT username, "isActive", "mustChangePassword", "updatedAt" FROM "SuperAdmin";
'@ | docker exec -i documind-postgres-40 psql -U documind -d documind
```
- nessuna riga o tabella inesistente → database vuoto: project name sbagliato (riquadro in
  cima) oppure DB da inizializzare (§2);
- `admin` con `isActive = t` → usa la password scelta al primo cambio.

Password dimenticata: la reimposta a `admin123` con cambio obbligatorio al prossimo accesso.
```powershell
@'
CREATE EXTENSION IF NOT EXISTS pgcrypto;
UPDATE "SuperAdmin" SET "passwordHash" = crypt('admin123', gen_salt('bf', 10)), "mustChangePassword" = true WHERE username = 'admin';
'@ | docker exec -i documind-postgres-40 psql -U documind -d documind
```

---

## 12. Documenti in rumeno e spagnolo (pack di paese)

DocuMind può essere installato per documenti della PA **romena** o **spagnola**. Il paese si sceglie
**alla build** con il pack di skill: categorie, prompt di classificazione e di estrazione, contesto di
dominio. La lingua dei documenti, le lingue OCR e le regole di validazione (identificativi fiscali,
valuta, formati) seguono il pack. Interfaccia, motivazioni e anomalie restano in **italiano**; i valori
estratti restano nella lingua del documento.

| Pack | `SKILL_PACK` | Lingue OCR | Esempi di categorie |
|---|---|---|---|
| PA Italia (default) | *(vuoto)* | `ita+eng` | fattura, determina, DURC, DGUE, … (73) |
| PA Romania | `ro-RO` | `ron+eng` | factură (e-Factura), hotărâre, dispoziție, certificat ANAF, certificat constatator ONRC, cazier, DUAE, situație de lucrări, carte funciară (35) |
| PA España | `es-ES` | `spa+eng` | factura (Facturae/FACe, DIR3), resolución, acuerdo de Pleno, certificados AEAT/TGSS, DEUC, ROLECE, certificación de obra, nota simple (35) |

**Attivazione** (nel `.env`, poi ricostruzione di **tutto** il backend, perché api, worker, watcher e
scheduler devono avere lo stesso pack):
```powershell
# .env
SKILL_PACK=ro-RO
```
```powershell
docker compose -f docker-compose.2.0.yml -p documind-40 --env-file .env up -d --build api worker watcher scheduler
```
Verifica: nel filtro per tipologia compaiono le categorie del paese, e
`docker exec documind-40-worker-1 node -e "import('./src/config/locale.js').then(m=>console.log(m.getLocaleProfile().locale, m.getOcrLanguages()))"`
stampa `ro-RO ron+eng`.

**Variabili facoltative**
- `OCR_LANGUAGES` — lingue Tesseract, per un ente che riceve documenti in più lingue (es. `ita+ron+spa+eng`;
  più lingue rallentano un po' l'OCR).
- `DOCUMENT_LOCALE` — forza il profilo di validazione (`it-IT` | `ro-RO` | `es-ES`) senza cambiare pack.
- `TESSERACT_LANG_PATH=/usr/share/tessdata` — legge i modelli OCR installati nel worker invece di
  scaricarli dal CDN (jsdelivr) al primo uso: necessario se il server **non ha accesso a internet**.

**Da sapere**
- Il pack è nell'immagine: per cambiare paese si ricostruisce; i documenti già elaborati mantengono la
  categoria assegnata (es. `fattura` è comune ai tre pack, `hotarare` esiste solo in quello romeno).
- I **template starter** (*Includi template starter* alla creazione dell'ente) sono pensati per la PA
  italiana: per un ente romeno o spagnolo non includerli, e crea i template dalle categorie del pack.
- I pack si modificano in `backend/scripts/locale-packs/pack_ro.py` / `pack_es.py`, poi
  `python3 backend/scripts/locale-packs/build-locale-packs.py` rigenera `backend/src/services/skills/packs/*.json`.

---

## Vedi anche
- [`RUNBOOK_SCALING.md`](RUNBOOK_SCALING.md) — scaling worker + dettaglio read-replica.
- [`RELEASES.md`](RELEASES.md) — linee di release e tag.
- [`../docs/REDESIGN-4.0.md`](../docs/REDESIGN-4.0.md) — redesign "Spazi di lavoro".
- `docker-compose.2.0.yml` — definizione completa dei servizi (intestazione con porte e comandi).
- `docker-compose.scale.yml` — override per le repliche del worker.
