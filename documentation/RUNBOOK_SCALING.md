# Runbook — Scaling & Read-Replica (linea 2.0 / 4.x)

Guida operativa per scalare l'elaborazione documenti e attivare l'offload delle letture.
Presuppone lo stack `docker-compose.2.0.yml` (ruoli api/worker/watcher/scheduler).

> I comandi sono scritti nella forma breve `docker compose -f docker-compose.2.0.yml …`.
> Aggiungi sempre le stesse opzioni con cui hai avviato lo stack: project name (`-p <nome>`),
> `--env-file .env` ed eventualmente `-f docker-compose.prod.yml`. Avvio e arresto:
> [`AVVIO_DA_SORGENTI.md`](AVVIO_DA_SORGENTI.md).

---

## 1. Scalare il worker (elaborazione documenti)

Il **worker** è l'unico ruolo da scalare per smaltire più documenti in parallelo. Lo split
SCALE-2b lo rende sicuro: i job schedulati (retention/quota) stanno nel ruolo `scheduler`
(singleton), quindi più worker **non** duplicano quelle operazioni.

### Quando scalare
Quando la **coda cresce e non rientra**. La profondità è esposta su Prometheus:

```bash
curl -s http://<host>:3011/api/metrics | grep documind_queue_jobs
# documind_queue_jobs{queue="document-processing",state="waiting"}  <N>
```

Regola pratica: se `waiting` resta alto (es. > 50) per più di qualche minuto mentre i
worker sono al 100%, aggiungi worker. Se la coda è quasi sempre vuota, riduci.

### Come scalare
```bash
# 3 worker (default del file di override)
docker compose -f docker-compose.2.0.yml -f docker-compose.scale.yml up -d

# N worker
WORKER_REPLICAS=6 docker compose -f docker-compose.2.0.yml -f docker-compose.scale.yml up -d

# oppure ad-hoc senza il file di override
docker compose -f docker-compose.2.0.yml up -d --scale worker=6
```

I worker si chiamano `<project name>-worker-1`, `-2`, … (il worker non ha `container_name`
fisso, proprio per consentire le repliche). `api`, `watcher`, `scheduler`, `postgres`
restano singleton.

### Verifica
```bash
docker compose -f docker-compose.2.0.yml ps worker          # N repliche Up (healthy)
curl -s http://<host>:3011/api/metrics | grep documind_queue_jobs   # waiting in calo
```

> ⚠️ Lo `scheduler` deve restare a **1 replica** (retention/quota singleton). Non scalarlo.

### Prima di aggiungere worker: parallelismo e connessioni
Con un provider LLM remoto il worker passa gran parte del tempo ad aspettare la rete: spesso
conviene alzare il parallelismo del singolo worker prima di aggiungerne altri. Nel `.env`
(dalla 4.2.2 il compose le passa ai container):

| Variabile | Default | Effetto |
|---|---|---|
| `QUEUE_CONCURRENCY` | 3 | documenti elaborati in parallelo da **ogni** worker |
| `BATCH_INGEST_CONCURRENCY` | 3 | file presi in carico in parallelo dal watcher |
| `PGBOUNCER_POOL_SIZE` | 60 | connessioni PgBouncer → Postgres (max 100): alzarla se si aggiungono worker |

Se le connessioni sono tutte occupate (`pg_stat_activity`), il batch non accelera anche con più
worker. Dettagli, comandi di verifica e impostazioni dell'app che pesano sui tempi (validazione
AI "auto", modello per fase): [`AVVIO_DA_SORGENTI.md`](AVVIO_DA_SORGENTI.md) §6.

---

## 2. Attivare la read-replica (offload letture)

Sposta le letture pesanti (cost summary, analytics, ricerca dell'assistente) su una
replica in streaming, liberando il primary per l'ingestion. Default: **OFF** (tutte le
letture sul primary).

### 2a. Deploy NUOVO (volume primary fresco)
L'init crea da solo il ruolo `replicator` e la regola `pg_hba`. Basta puntare la env:

```bash
REPLICA_DATABASE_URL='postgresql://documind:documind_secret@pgbouncer-replica:5432/documind?schema=public' \
  docker compose -f docker-compose.2.0.yml up -d
```

### 2b. Primary GIÀ inizializzato (volume esistente)
L'init `initdb.d` gira **solo** su pgdata vuoto: su un primary esistente il ruolo va
creato a mano (una tantum), poi si avvia la replica.

```bash
# 1) ruolo di replication + regola pg_hba sul primary
docker compose -f docker-compose.2.0.yml exec postgres \
  psql -U documind -d documind -c \
  "CREATE ROLE replicator WITH REPLICATION LOGIN PASSWORD 'replicator_secret';"
docker compose -f docker-compose.2.0.yml exec postgres sh -c \
  'echo "host replication replicator all scram-sha-256" >> "$PGDATA/pg_hba.conf"'

# 2) applica i parametri WAL (wal_level=replica ecc.): il compose li ha già nel `command`,
#    serve solo ricreare il container primary per riavviarlo con quella config
docker compose -f docker-compose.2.0.yml up -d postgres   # breve restart, dati preservati

# 3) avvia replica + pooler e attiva la env
REPLICA_DATABASE_URL='postgresql://documind:documind_secret@pgbouncer-replica:5432/documind?schema=public' \
  docker compose -f docker-compose.2.0.yml up -d postgres-replica pgbouncer-replica api worker watcher scheduler
```

### Verifica
```bash
# streaming attivo dalla parte del primary
docker compose -f docker-compose.2.0.yml exec postgres psql -U documind -d documind -c \
  "SELECT application_name, state, sync_state FROM pg_stat_replication;"
# atteso: walreceiver | streaming | async

# la replica è read-only
docker compose -f docker-compose.2.0.yml exec postgres-replica psql -U documind -d documind -tAc \
  "SELECT pg_is_in_recovery();"   # atteso: t
```

### Rollback
Rimuovi `REPLICA_DATABASE_URL` (o lasciala vuota) e riavvia i ruoli backend: ogni lettura
torna sul primary. I servizi `postgres-replica`/`pgbouncer-replica` sono spegnibili.

> ⚠️ **Read-after-write:** l'ingestion (RAG su chunk appena scritti), le liste/conteggi
> documenti e la pipeline restano SEMPRE sul primary. La replica serve solo a letture che
> tollerano un lag di pochi secondi (analitiche, ricerca dell'assistente).

---

## 3. Limiti e roadmap

Compose **non autoscala**: lo scaling del worker è manuale (o via override). L'autoscaling
event-driven sulla profondità della coda Redis (per esempio **KEDA su Kubernetes**) non è
ancora disponibile.
