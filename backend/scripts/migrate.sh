#!/bin/sh
# migrate.sh — Applica migrazioni Prisma in modo sicuro prima dell'avvio.
#
# Strategia:
#   1. Se esistono file di migrazione → usa `prisma migrate deploy` (versionato)
#   2. Se il DB esiste già (creato con db push) → esegue baseline e poi migrate deploy
#   3. Dopo migrate deploy → esegue `db push` per allineare eventuali drift dello schema
#   4. Solo in ON_PREMISE_MODE: sincronizza tenant esistenti e seed SuperAdmin

echo "[migrate] Avvio migrazioni DocuMind..."

# ── Schema System ──────────────────────────────────────────────────────────────
MAX_RETRIES=15
RETRY_COUNT=0
SUCCESS=0

while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
  if [ -d "prisma/migrations" ] && [ "$(ls -A prisma/migrations 2>/dev/null)" ]; then
    echo "[migrate] Applicando migrazioni versionate (system schema)..."
    if npx prisma migrate deploy --schema=prisma/schema_system.prisma 2>&1; then
      SUCCESS=1
      break
    else
      # P3005: database non vuoto ma senza tabella _prisma_migrations
      echo "[migrate] Database esistente rilevato (P3005). Eseguo baseline..."
      
      BASELINE_OK=1
      for migration_dir in prisma/migrations/*/; do
        migration_name=$(basename "$migration_dir")
        if [ ! -d "$migration_dir" ]; then
          continue
        fi
        echo "[migrate]   Baseline: $migration_name"
        if ! npx prisma migrate resolve --applied "$migration_name" --schema=prisma/schema_system.prisma 2>&1; then
          echo "[migrate]   WARN: impossibile applicare baseline per $migration_name"
          BASELINE_OK=0
        fi
      done

      if [ "$BASELINE_OK" = "1" ]; then
        echo "[migrate] Baseline completata. Riprovo migrate deploy..."
        if npx prisma migrate deploy --schema=prisma/schema_system.prisma 2>&1; then
          SUCCESS=1
          break
        fi
      fi

      # Se anche il baseline fallisce, fallback a db push
      echo "[migrate] Baseline fallita, fallback a db push..."
      if npx prisma db push --schema=prisma/schema_system.prisma 2>&1; then
        SUCCESS=1
        break
      fi
    fi
  else
    echo "[migrate] WARN: nessuna migrazione trovata — uso db push"
    if npx prisma db push --schema=prisma/schema_system.prisma 2>&1; then
      SUCCESS=1
      break
    fi
  fi
  
  RETRY_COUNT=$((RETRY_COUNT+1))
  echo "[migrate] Errore di connessione al database. Ritento in 3 secondi... ($RETRY_COUNT/$MAX_RETRIES)"
  sleep 3
done

if [ $SUCCESS -eq 0 ]; then
  echo "[migrate] FALLITO: impossibile connettersi al database dopo $MAX_RETRIES tentativi."
  exit 1
fi

# ── Sync schema drift (System) ────────────────────────────────────────────────
# Allinea colonne/tabelle aggiunte allo schema ma non coperte dalle migrazioni
echo "[migrate] Sincronizzazione schema sistema (db push)..."
npx prisma db push --schema=prisma/schema_system.prisma 2>&1 || \
  npx prisma db push --schema=prisma/schema_system.prisma --accept-data-loss 2>&1 || \
  echo "[migrate] WARN: db push sistema fallito (non bloccante)"

# ── Solo On-Premise: sync tenant e seed ───────────────────────────────────────
if [ "$ON_PREMISE_MODE" = "true" ]; then
  echo "[migrate] Sincronizzazione schema tenant esistenti..."
  node scripts/migrate-tenants.mjs 2>&1 || \
    echo "[migrate] WARN: sincronizzazione tenant fallita (non bloccante)"

  # SCALE-0 (v1.1): backfill indici di scalabilità (HNSW + pg_trgm) sui tenant esistenti.
  # Idempotente e non bloccante (CREATE INDEX CONCURRENTLY) → sicuro a ogni avvio.
  echo "[migrate] Backfill indici di scalabilità (HNSW + pg_trgm)..."
  node scripts/backfill-indexes.mjs 2>&1 || \
    echo "[migrate] WARN: backfill indici fallito (non bloccante)"

  # Preferisce il bytecode (contiene i template starter incorporati e protetti);
  # fallback al sorgente .js solo per ambienti dev senza bytenode build.
  if [ -f "dist/seed-onprem-loader.cjs" ]; then
    echo "[migrate] Eseguo il seed iniziale (bytecode, con starter templates)..."
    node dist/seed-onprem-loader.cjs
  else
    echo "[migrate] WARN: bytecode seed non trovato — fallback al sorgente (dev mode)."
    node prisma/seed-onprem.js
  fi
fi

echo "[migrate] Migrazioni completate."
