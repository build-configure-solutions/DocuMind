# Novità e note di rilascio

Le versioni seguono il [versionamento semantico](https://semver.org/lang/it/). Le immagini
pubblicate su ghcr.io hanno lo stesso numero (es. `4.5.1`), più i tag `4.5` e `latest`.
Prima di aggiornare leggi la voce della versione e fai un backup
([`INSTALLAZIONE_PRODUZIONE.md`](documentation/INSTALLAZIONE_PRODUZIONE.md) §5–6).

## Non ancora rilasciato

- **MinIO:** l'immagine ufficiale `minio/minio` non è più pubblicata su Docker Hub e il
  `pull` falliva con `repository does not exist`. Il compose usa ora la build comunitaria
  `pgsty/minio` (stesso programma, stessi comandi), sostituibile con `MINIO_IMAGE` nel `.env`.
- **Documentazione semplificata:** nuova guida [`AVVIO_DA_SORGENTI.md`](documentation/AVVIO_DA_SORGENTI.md)
  e sezione "Problemi comuni" nella guida di installazione; tolti i file della vecchia linea
  1.x (`docker-compose.yml`, `docker-compose.override.yml`, `Makefile`) e le guide interne.

Basta `git pull`: le immagini non cambiano.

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
