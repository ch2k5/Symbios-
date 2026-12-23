#!/bin/bash
# Runs once, on first initialisation of the primary's data directory.
# Creates the replication role + slot and allows the replica to connect.
set -euo pipefail

: "${POSTGRES_REPLICATION_USER:?POSTGRES_REPLICATION_USER must be set}"
: "${POSTGRES_REPLICATION_PASSWORD:?POSTGRES_REPLICATION_PASSWORD must be set}"
: "${POSTGRES_REPLICATION_SLOT:=replica_slot}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-SQL
	CREATE ROLE "$POSTGRES_REPLICATION_USER"
	  WITH REPLICATION LOGIN PASSWORD '$POSTGRES_REPLICATION_PASSWORD';
	SELECT pg_create_physical_replication_slot('$POSTGRES_REPLICATION_SLOT');
SQL

# Allow replication connections from the compose network.
cat >> "$PGDATA/pg_hba.conf" <<-HBA
	# added by 10-replication.sh
	host    replication    $POSTGRES_REPLICATION_USER    all    scram-sha-256
HBA

echo "replication role '$POSTGRES_REPLICATION_USER' and slot '$POSTGRES_REPLICATION_SLOT' ready"
