# Novità e note di rilascio

Le versioni seguono il [versionamento semantico](https://semver.org/lang/it/). Le immagini
pubblicate su ghcr.io hanno lo stesso numero (es. `4.5.1`), più i tag `4.5` e `latest`.
Prima di aggiornare leggi la voce della versione e fai un backup
([`INSTALLAZIONE_PRODUZIONE.md`](documentation/INSTALLAZIONE_PRODUZIONE.md) §5–6).

## 4.5.2 — 2026-12-11

- **Template starter:** `init` crea ora anche la libreria dei template starter (ente di
  sistema `template_library`). Prima, nell'installazione open source la libreria restava vuota
  e la casella *Includi template starter* non copiava nulla. Nelle installazioni esistenti:
  `git pull` e di nuovo `init` (non tocca i dati). La casella è attiva di default solo con il
  pack italiano, perché i template sono scritti per la PA italiana.
- **MinIO:** l'immagine ufficiale `minio/minio` non è più pubblicata su Docker Hub e il
  `pull` falliva con `repository does not exist`. Il compose usa ora la build comunitaria
  `pgsty/minio` (stesso programma, stessi comandi), sostituibile con `MINIO_IMAGE` nel `.env`.
- **Documentazione semplificata:** nuova guida [`AVVIO_DA_SORGENTI.md`](documentation/AVVIO_DA_SORGENTI.md)
  e sezione "Problemi comuni" nella guida di installazione; tolti i file della vecchia linea
  1.x (`docker-compose.yml`, `docker-compose.override.yml`, `Makefile`) e le guide interne.
- **Nuovo indirizzo:** il progetto è passato da `itacrg-ops` a **`build-configure-solutions`**:
  repository <https://github.com/build-configure-solutions/DocuMind>, immagini
  `ghcr.io/build-configure-solutions/documind-*`. Le immagini con il vecchio indirizzo non
  ricevono più aggiornamenti.

Per un'installazione esistente:

```bash
git remote set-url origin https://github.com/build-configure-solutions/DocuMind.git
git pull
```

Se nel `.env` c'è `DOCUMIND_REGISTRY=ghcr.io/itacrg-ops`, sostituiscilo con
`DOCUMIND_REGISTRY=ghcr.io/build-configure-solutions` (o togli la riga).

Aggiornamento: `git pull`, `DOCUMIND_VERSION=4.5.2` (o `latest`), poi `pull`, di nuovo
`--profile init run --rm init` (crea la libreria dei template starter, non tocca i dati) e
`up -d --no-build`. Le immagini nuove servono per la casella *Includi template starter* legata
al pack; il resto vale già con `git pull`.

## 4.5.1 — 2026-12-11

- **Correzione:** lo strumento `prisma` (generazione del client e migrazioni del database)
  non era incluso nelle immagini e veniva scaricato da Internet durante la build e a ogni
  avvio dell'API. Dietro un proxy o un antivirus che ispeziona l'HTTPS, o senza accesso a
  Internet, build e avvio fallivano con `SELF_SIGNED_CERT_IN_CHAIN`. Ora `prisma` è nelle
  immagini.
- Dipendenze aggiornate.

Aggiornamento: `DOCUMIND_VERSION=4.5.1` (o `latest`), poi `pull` e `up -d --no-build`.
**Non usare le immagini 4.5.0.**

## 4.5.0 — 2026-12-10

Prima versione open source, con licenza Apache-2.0.

- Pipeline documentale: analisi della qualità, OCR (Tesseract locale o Azure Document
  Intelligence), classificazione in 73 tipologie della PA, estrazione dei campi, validazione
  con regole e con AI, revisione umana.
- Ricerca ibrida e assistente che risponde citando i documenti.
- Batch da cartelle o storage cloud, analisi forense e firma digitale PAdES.
- Multi-ente con console SuperAdmin, ruoli, quote e audit log.
- Costi in euro, simulatore dei costi e dei preventivi, modello per fase.
- Pack di paese: Italia (default), Romania e Spagna.
- Immagini pronte su ghcr.io e compose di produzione con HTTPS automatico (Caddy).
