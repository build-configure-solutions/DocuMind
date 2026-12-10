# Installazione in produzione

Questa guida installa DocuMind su un server con le **immagini pronte** pubblicate su
GitHub Container Registry (ghcr.io) e **HTTPS automatico** (Caddy + Let's Encrypt). Non serve
compilare nulla sul server.

Per lo sviluppo o una prova in locale basta il percorso del [README](../README.md#avvio-rapido)
(build dai sorgenti su `localhost`).

---

## 1. Requisiti

| | Minimo | Consigliato |
|---|---|---|
| Sistema | Linux x86_64 (Ubuntu 22.04/24.04, Debian 12, RHEL 9…) | |
| CPU / RAM | 4 vCPU / 8 GB | 8 vCPU / 16 GB (più worker in parallelo) |
| Disco | 50 GB | in base al volume dei documenti (+ spazio per i backup) |
| Software | Docker Engine 24+ con **Docker Compose 2.24+** | |
| Rete | un nome DNS (es. `documind.ente.it`) che punta al server; porte **80 e 443** raggiungibili da Internet per il certificato | |

Servono inoltre le credenziali di almeno un **provider LLM** (Anthropic, OpenAI, Azure OpenAI /
AI Foundry), oppure un modello locale con Ollama (profilo `local-llm`, richiede più risorse).
L'OCR locale (Tesseract) è incluso; Azure Document Intelligence è facoltativo.

Verifica la versione di Compose:

```bash
docker compose version
```

## 2. Scaricare i file di installazione

Sul server servono solo i file di configurazione, non il codice:

```bash
git clone --depth 1 https://github.com/itacrg-ops/DocuMind.git documind
cd documind
```

## 3. Configurare

```bash
cp .env.example .env
cat deploy/env.prod.example >> .env
```

Apri `.env` e imposta almeno:

| Variabile | Valore |
|---|---|
| `POSTGRES_PASSWORD`, `REDIS_PASSWORD` | password lunghe e casuali (`openssl rand -base64 32`) |
| `JWT_SECRET` | stringa casuale (`openssl rand -base64 64`) |
| `DOMAIN` | il nome DNS del server, es. `documind.ente.it` |
| `ACME_EMAIL` | email per gli avvisi di Let's Encrypt |
| `DOCUMIND_VERSION` | la versione da installare, es. `4.5.0` (consigliato al posto di `latest`) |
| chiave LLM | es. `ANTHROPIC_API_KEY`, oppure `AZURE_OPENAI_*` / `AZURE_AI_FOUNDRY_*` |
| `STORAGE_ENCRYPTION_ENABLED` / `STORAGE_ENCRYPTION_KEY` | consigliato: cifratura dei documenti a riposo |

Facoltative: `DOCUMIND_PACK_SUFFIX=-ro` o `-es` per i documenti della PA romena o spagnola,
`OCR_LANGUAGES`, `USD_EUR_RATE`, le variabili di prestazioni (vedi
[`AVVIO_STACK_4.0.md`](AVVIO_STACK_4.0.md) §7 e §12).

Per brevità, nei comandi seguenti:

```bash
alias dm='docker compose -f docker-compose.2.0.yml -f docker-compose.prod.yml -p documind --env-file .env'
```

## 4. Primo avvio

```bash
dm pull                          # scarica le immagini
dm --profile init run --rm init  # SOLO la prima volta: crea il database e l'utente SuperAdmin
dm up -d --no-build              # avvia lo stack
dm ps                            # tutti i servizi "running" / "healthy"
```

Dopo qualche secondo Caddy ottiene il certificato e DocuMind risponde su
`https://<DOMAIN>`.

1. Apri `https://<DOMAIN>/superadmin/login`, entra con `admin` / `admin123` e **cambia la
   password** (obbligatorio al primo accesso).
2. In *Enti* crea il primo ente con *Provision Nuovo Tenant* e i suoi utenti.
3. In *Configurazione* imposta provider LLM/OCR, modelli per fase e il cambio USD→EUR dei costi.

Sono esposte sull'host **solo** le porte 80 e 443 (Caddy). Database, Redis, MinIO e API restano
sulla rete interna di Docker.

## 5. Aggiornare a una nuova versione

```bash
git pull                                     # aggiorna i file di configurazione
# nel .env: DOCUMIND_VERSION=<nuova versione>
dm pull && dm up -d --no-build
```

Le migrazioni del database partono da sole all'avvio dell'API. Leggi prima le note della
versione in [`RELEASES.md`](RELEASES.md) e fai un backup (§6).

## 6. Backup e ripristino

I dati stanno in due posti: il **database** (volume `documind_pgdata`) e i **documenti**
(volume `documind_uploads`, oppure MinIO/S3/Azure se configurati).

Backup:

```bash
mkdir -p backup
docker exec documind-postgres-40 pg_dump -U documind -d documind -Fc > backup/documind-$(date +%F).dump
docker run --rm -v documind_uploads:/data -v "$PWD/backup":/backup alpine \
  tar czf /backup/uploads-$(date +%F).tar.gz -C /data .
```

Conserva i backup **fuori dal server** e prova periodicamente il ripristino. Se usi la
cifratura dei documenti, conserva anche `STORAGE_ENCRYPTION_KEY`: senza, i file non sono
leggibili.

Ripristino (su stack fermo, tranne il database):

```bash
dm stop api worker watcher scheduler frontend
docker exec -i documind-postgres-40 pg_restore -U documind -d documind --clean --if-exists < backup/documind-AAAA-MM-GG.dump
docker run --rm -v documind_uploads:/data -v "$PWD/backup":/backup alpine \
  sh -c "cd /data && tar xzf /backup/uploads-AAAA-MM-GG.tar.gz"
dm up -d --no-build
```

## 7. Più capacità di elaborazione

```bash
dm up -d --no-build --scale worker=3
```

Alza `PGBOUNCER_POOL_SIZE` se aggiungi molti worker. Dettagli e misure in
[`AVVIO_STACK_4.0.md`](AVVIO_STACK_4.0.md) §7 e [`RUNBOOK_SCALING.md`](RUNBOOK_SCALING.md).

## 8. Sicurezza

- Usa password e segreti generati a caso, mai quelli di esempio.
- Tieni aggiornati il sistema operativo e Docker; aggiorna DocuMind alle nuove versioni.
- Lascia aperte sul firewall solo le porte 80/443 (e SSH per l'amministrazione).
- Attiva la cifratura dei documenti a riposo e i backup cifrati fuori sede.
- Le segnalazioni di vulnerabilità seguono [`SECURITY.md`](../SECURITY.md).

## 9. Problemi frequenti

| Sintomo | Causa / rimedio |
|---|---|
| Il browser segnala un certificato non valido o Caddy ripete errori ACME | Il DNS di `DOMAIN` non punta al server o le porte 80/443 non sono raggiungibili da Internet: `dm logs caddy` |
| `502 Bad Gateway` | L'API non è ancora pronta o è in errore: `dm ps`, `dm logs api` |
| `pull access denied` su ghcr.io | `DOCUMIND_VERSION` indica una versione non pubblicata, oppure il pacchetto non è pubblico |
| `invalid … !reset` all'avvio | Docker Compose è più vecchio della 2.24: aggiornalo |
| Login rifiutato dopo un cambio di progetto | Il nome di progetto (`-p documind`) decide quali volumi si usano: tienilo sempre uguale |

## 10. Supporto

Installazione assistita, configurazione, personalizzazione e supporto:
**Build & Configure Solutions Srl** — <becsolutions@outlook.it>.
