#!/bin/bash
# Init del PRIMARY per lo streaming replication (Fase 5R-B).
# Montato in /docker-entrypoint-initdb.d/ → eseguito UNA VOLTA su volume PGDATA fresco.
# Su un primary già inizializzato NON gira: lì il ruolo va creato a mano (vedi RUNBOOK).
set -e

REPL_USER="${REPLICATION_USER:-replicator}"
REPL_PASS="${REPLICATION_PASSWORD:-replicator_secret}"

echo "[primary-init] creo il ruolo di replication '${REPL_USER}'"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${REPL_USER}') THEN
    CREATE ROLE ${REPL_USER} WITH REPLICATION LOGIN PASSWORD '${REPL_PASS}';
  END IF;
END
\$\$;
SQL

# Permette la connessione di replication dalla rete Docker (scram-sha-256).
echo "host replication ${REPL_USER} all scram-sha-256" >> "$PGDATA/pg_hba.conf"
echo "[primary-init] pg_hba aggiornato per replication"
