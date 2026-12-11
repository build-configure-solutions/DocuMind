# Installazione in produzione

Questa guida installa DocuMind su un server con le **immagini pronte** pubblicate su
GitHub Container Registry (ghcr.io) e **HTTPS automatico** (Caddy + Let's Encrypt). Non serve
compilare nulla sul server.

Per lo sviluppo o le personalizzazioni (build dai sorgenti) vedi
[`AVVIO_DA_SORGENTI.md`](AVVIO_DA_SORGENTI.md). Le stesse immagini si possono provare anche su un
PC: vedi §4, "Prova in locale".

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
git clone --depth 1 https://github.com/build-configure-solutions/DocuMind.git documind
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
| `DOCUMIND_VERSION` | la versione da installare, es. `4.5.1` (consigliato al posto di `latest`) |
| chiave LLM | es. `ANTHROPIC_API_KEY`, oppure `AZURE_OPENAI_*` / `AZURE_AI_FOUNDRY_*` |
| `STORAGE_ENCRYPTION_ENABLED` / `STORAGE_ENCRYPTION_KEY` | consigliato: cifratura dei documenti a riposo |

Facoltative: `DOCUMIND_PACK_SUFFIX=-ro` o `-es` per i documenti della PA romena o spagnola,
`OCR_LANGUAGES`, `USD_EUR_RATE`, le variabili di prestazioni (vedi
[`AVVIO_DA_SORGENTI.md`](AVVIO_DA_SORGENTI.md) §5 e §6).

Per brevità, nei comandi seguenti:

```bash
alias dm='docker compose -f docker-compose.2.0.yml -f docker-compose.prod.yml -p documind --env-file .env'
```

## 4. Primo avvio

```bash
dm pull                          # scarica le immagini
dm --profile init run --rm init  # SOLO la prima volta: database, utente SuperAdmin e libreria dei template starter
dm up -d --no-build              # avvia lo stack
dm ps                            # tutti i servizi "running" / "healthy"
```

Dopo qualche secondo Caddy ottiene il certificato e DocuMind risponde su
`https://<DOMAIN>`.

1. Apri `https://<DOMAIN>/superadmin/login`, entra con `admin` / `admin123` e **cambia la
   password** (obbligatorio al primo accesso).
2. In *Enti* crea il primo ente con *Provision Nuovo Tenant* e i suoi utenti. La casella
   *Includi template starter* copia nel nuovo ente i template predefiniti (fattura, DURC,
   contratto…), scritti per la PA italiana: è attiva di default solo con il pack italiano.
3. In *Configurazione* imposta provider LLM/OCR, modelli per fase e il cambio USD→EUR dei costi.

Sono esposte sull'host **solo** le porte 80 e 443 (Caddy). Database, Redis, MinIO e API restano
sulla rete interna di Docker.

### Prova in locale

Le stesse immagini si possono provare su un PC con Docker Desktop: nel `.env` metti
`DOMAIN=localhost` e un indirizzo qualsiasi in `ACME_EMAIL`, poi esegui gli stessi comandi e
apri <https://localhost>. Il browser segnala un certificato non attendibile: con `localhost`
Caddy usa un certificato locale, ed è normale. Le porte 80 e 443 devono essere libere.

## 5. Aggiornare a una nuova versione

```bash
git pull                                     # aggiorna i file di configurazione
# nel .env: DOCUMIND_VERSION=<nuova versione>
dm pull && dm up -d --no-build
```

Le migrazioni del database partono da sole all'avvio dell'API. Leggi prima le note della
versione in [`CHANGELOG.md`](../CHANGELOG.md) e fai un backup (§6).

## 6. Backup e ripristino

I dati stanno in due posti: il **database** (volume `documind_pgdata`) e i **documenti**
(volume `documind_uploads`, oppure MinIO/S3/Azure se configurati).

Backup:

```bash
mkdir -p backup
dm exec -T postgres pg_dump -U documind -d documind -Fc > backup/documind-$(date +%F).dump
docker run --rm -v documind_uploads:/data -v "$PWD/backup":/backup alpine \
  tar czf /backup/uploads-$(date +%F).tar.gz -C /data .
```

Conserva i backup **fuori dal server** e prova periodicamente il ripristino. Se usi la
cifratura dei documenti, conserva anche `STORAGE_ENCRYPTION_KEY`: senza, i file non sono
leggibili.

Ripristino (su stack fermo, tranne il database):

```bash
dm stop api worker watcher scheduler frontend
dm exec -T postgres pg_restore -U documind -d documind --clean --if-exists < backup/documind-AAAA-MM-GG.dump
docker run --rm -v documind_uploads:/data -v "$PWD/backup":/backup alpine \
  sh -c "cd /data && tar xzf /backup/uploads-AAAA-MM-GG.tar.gz"
dm up -d --no-build
```

## 7. Più capacità di elaborazione

```bash
dm up -d --no-build --scale worker=3
```

Alza `PGBOUNCER_POOL_SIZE` se aggiungi molti worker. Dettagli e misure in
[`AVVIO_DA_SORGENTI.md`](AVVIO_DA_SORGENTI.md) §6 e [`RUNBOOK_SCALING.md`](RUNBOOK_SCALING.md).

## 8. Sicurezza

- Usa password e segreti generati a caso, mai quelli di esempio.
- Tieni aggiornati il sistema operativo e Docker; aggiorna DocuMind alle nuove versioni.
- Lascia aperte sul firewall solo le porte 80/443 (e SSH per l'amministrazione).
- Attiva la cifratura dei documenti a riposo e i backup cifrati fuori sede.
- Le segnalazioni di vulnerabilità seguono [`SECURITY.md`](../SECURITY.md).

## 9. Problemi comuni

**Download delle immagini**

| Sintomo | Causa / rimedio |
|---|---|
| `Skipped No image to be pulled` per api, worker, frontend e poi una build che parte | Manca `-f docker-compose.prod.yml` nel comando: senza, il compose costruisce dai sorgenti invece di usare le immagini. Usa l'alias `dm` (§3). |
| `pull access denied for minio/minio, repository does not exist` | File di configurazione di prima del 2026-12-11: l'immagine ufficiale di MinIO non esiste più. Fai `git pull` (ora si usa `pgsty/minio`, sostituibile con `MINIO_IMAGE`). |
| `pull access denied` su ghcr.io | `DOCUMIND_VERSION` indica una versione non pubblicata, oppure nel `.env` c'è ancora il vecchio indirizzo `DOCUMIND_REGISTRY=ghcr.io/itacrg-ops`: usa `ghcr.io/build-configure-solutions` o togli la riga. |
| `timeout awaiting response headers` o download interrotto | Problema di rete temporaneo: rilancia `dm pull`, riparte da dove si era fermato. Se si ripete, in Docker (*Settings → Docker Engine*) imposta `"max-concurrent-downloads": 1`. |
| `SELF_SIGNED_CERT_IN_CHAIN` (anche durante `npx prisma generate`), `unable to select packages` o altri errori di certificato | Un antivirus con scansione HTTPS o un proxy aziendale intercetta le connessioni. Succede soprattutto costruendo le immagini: con le immagini pronte non serve compilare, quindi se parte una build controlla di avere entrambi i `-f` (vale anche per `init`) e usa `up -d --no-build`. Se capita al `pull`, sospendi la scansione HTTPS per il tempo del download. |

**Avvio**

| Sintomo | Causa / rimedio |
|---|---|
| `required variable DOMAIN is missing a value` | Mancano `DOMAIN` o `ACME_EMAIL` nel `.env` (§3). |
| `invalid … !reset` | Docker Compose è più vecchio della 2.24: aggiornalo. |
| `Conflict. The container name "/documind-postgres-40" is already in use` | Sulla macchina c'è già un'altra installazione con gli stessi nomi di container. **Non cancellare quel container**: nel `.env` imposta un altro suffisso (es. `STACK_SUFFIX=prova`), poi `dm down -v` e ripeti `init` e `up`. |
| `port is already allocated` sulla 80 o sulla 443 | Un altro servizio usa la porta: fermalo o usa un altro server. |
| Il browser segnala un certificato non valido o Caddy ripete errori ACME | Il DNS di `DOMAIN` non punta al server o le porte 80/443 non sono raggiungibili da Internet: `dm logs caddy`. Con `DOMAIN=localhost` l'avviso è normale. |
| `502 Bad Gateway` | L'API non è ancora pronta o è in errore: `dm ps`, `dm logs api`. |

**Accesso**

| Sintomo | Causa / rimedio |
|---|---|
| Login SuperAdmin `invalid credentials` su un'installazione nuova | Il database è nuovo: l'utente è `admin` con password `admin123` (cambio obbligatorio), non quello di altre installazioni. Se è rifiutato anche così, l'`init` non è andato a buon fine: rilancialo con entrambi i `-f` (`dm --profile init run --rm init`; senza `-f docker-compose.prod.yml` prova a costruire l'immagine e può fallire) e controlla che finisca con `Seed completato.` |
| La libreria dei template del nuovo ente è vuota, o *Includi template starter* è disattivata con "Libreria non disponibile" | Installazione inizializzata prima che `init` creasse la libreria. Fai `git pull` e rilancia `dm --profile init run --rm init` (non tocca i dati esistenti); per un ente già creato usa *Copia i template predefiniti* nella riga dell'ente. |
| Login rifiutato dopo un cambio di comando | Il nome di progetto (`-p documind`) decide quali volumi si usano: con un altro nome lo stack parte su un database vuoto. Tienilo sempre uguale (`docker compose ls -a` mostra quelli esistenti). |

Per controllare l'utente SuperAdmin:

```bash
dm exec -T postgres psql -U documind -d documind -c 'SELECT username, "isActive", "mustChangePassword" FROM "SuperAdmin";'
```

Nessuna riga o tabella inesistente significa che il database non è inizializzato (§4).

## 10. Supporto

Installazione assistita, configurazione, personalizzazione e supporto:
**Build & Configure Solutions Srl** — <becsolutions@outlook.it>.
