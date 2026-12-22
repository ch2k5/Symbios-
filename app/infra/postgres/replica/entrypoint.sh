#!/bin/bash
# Entrypoint for the read-only hot standby.
#
# On first boot the data directory is empty, so we clone the primary with
# pg_basebackup (-R writes standby.signal + primary_conninfo). After that we
# just start postgres, which comes up in hot-standby mode: queries are served,
# writes are rejected by the server itself.
set -euo pipefail

PGDATA="${PGDATA:-/var/lib/postgresql/data}"
PRIMARY_HOST="${PRIMARY_HOST:?PRIMARY_HOST must be set}"
PRIMARY_PORT="${PRIMARY_PORT:-5432}"
: "${POSTGRES_REPLICATION_USER:?POSTGRES_REPLICATION_USER must be set}"
: "${POSTGRES_REPLICATION_PASSWORD:?POSTGRES_REPLICATION_PASSWORD must be set}"
: "${POSTGRES_REPLICATION_SLOT:=replica_slot}"

mkdir -p "$PGDATA"
chown -R postgres:postgres "$(dirname "$PGDATA")"

if [ ! -s "$PGDATA/PG_VERSION" ]; then
  echo "standby: empty data dir, waiting for primary ${PRIMARY_HOST}:${PRIMARY_PORT}..."
  until PGPASSWORD="$POSTGRES_REPLICATION_PASSWORD" \
        pg_isready -h "$PRIMARY_HOST" -p "$PRIMARY_PORT" \
                   -U "$POSTGRES_REPLICATION_USER" >/dev/null 2>&1; do
    sleep 2
  done

  echo "standby: cloning primary with pg_basebackup"
  rm -rf "${PGDATA:?}"/*
  PGPASSWORD="$POSTGRES_REPLICATION_PASSWORD" gosu postgres \
    pg_basebackup \
      --host="$PRIMARY_HOST" \
      --port="$PRIMARY_PORT" \
      --username="$POSTGRES_REPLICATION_USER" \
      --pgdata="$PGDATA" \
      --wal-method=stream \
      --slot="$POSTGRES_REPLICATION_SLOT" \
      --write-recovery-conf \
      --checkpoint=fast \
      --progress --verbose

  echo "standby: base backup complete"
fi

chown -R postgres:postgres "$PGDATA"
chmod 0700 "$PGDATA"

exec gosu postgres postgres \
  -c hot_standby=on \
  -c hot_standby_feedback=on \
  -c "listen_addresses=*"
