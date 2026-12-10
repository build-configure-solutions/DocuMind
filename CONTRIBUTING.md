# Contribuire a DocuMind

Grazie per l'interesse! Segnalazioni, correzioni e proposte sono benvenute.

## Prima di iniziare

- Per un **bug**, apri una issue con versione, passi per riprodurlo, comportamento atteso e
  osservato. Non allegare documenti reali con dati personali: usa documenti di esempio.
- Per una **nuova funzionalità**, apri prima una issue per discuterla.
- Per una **vulnerabilità di sicurezza**, segui [`SECURITY.md`](SECURITY.md).

## Sviluppo

```bash
cp .env.example .env    # imposta password e chiavi di sviluppo
docker compose -f docker-compose.2.0.yml -p documind-dev --env-file .env up -d --build
```

Test e controlli (gli stessi della CI):

```bash
cd backend && npm ci && npx eslint src --ext .js && npm run test:unit
cd frontend && npm ci && npm run lint && npm run build
```

I test di integrazione richiedono PostgreSQL con pgvector e Redis: vedi
`.github/workflows/ci.yml`.

## Pull request

- Una PR per argomento, con una descrizione di cosa cambia e perché.
- Aggiungi o aggiorna i test per il codice modificato.
- Aggiorna la documentazione (`documentation/`, guida in-app `backend/src/help/docs/`)
  quando cambia il comportamento visibile.
- Interfaccia e messaggi sono in italiano.
- Inviando una contribuzione accetti che sia distribuita con la licenza Apache 2.0 del
  progetto (sezione 5 della licenza).

## Dati

Non includere mai nel repository documenti reali, dati personali, chiavi, password o file
`.env`.
