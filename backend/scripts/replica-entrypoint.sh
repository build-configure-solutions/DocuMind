#!/bin/bash
# Entrypoint della READ-REPLICA (Fase 5R-B). Al primo avvio (PGDATA vuoto) clona la primary
# con pg_basebackup e parte in hot standby; agli avvii successivi riparte come standby.
set -e

PRIMARY_HOST="${PRIMARY_HOST:-postgres}"
PRIMARY_PORT="${PRIMARY_PORT:-5432}"
REPL_USER="${REPLICATION_USER:-replicator}"
REPL_PASS="${REPLICATION_PASSWORD:-replicator_secret}"

if [ -z "$(ls -A "$PGDATA" 2>/dev/null)" ]; then
  echo "[replica] PGDATA vuoto → attendo la primary ${PRIMARY_HOST}:${PRIMARY_PORT}"
  until pg_isready -h "$PRIMARY_HOST" -p "$PRIMARY_PORT" -U "$REPL_USER" >/dev/null 2>&1; do
    echo "[replica] primary non pronta, ritento..."; sleep 2
  done

  # Il volume vuoto è root-owned: assegna a postgres prima del basebackup (gira come root).
  mkdir -p "$PGDATA"
  chown -R postgres:postgres "$PGDATA"
  chmod 0700 "$PGDATA"

  echo "[replica] pg_basebackup dalla primary"
  # -R: scrive standby.signal + primary_conninfo → standby in streaming automatico.
  PGPASSWORD="$REPL_PASS" gosu postgres pg_basebackup \
    -h "$PRIMARY_HOST" -p "$PRIMARY_PORT" -U "$REPL_USER" \
    -D "$PGDATA" -Fp -Xs -P -R

  echo "[replica] basebackup completato → hot standby"
fi

# docker-entrypoint.sh riconosce PGDATA già inizializzato e avvia postgres in standby.
exec docker-entrypoint.sh postgres -c hot_standby=on
