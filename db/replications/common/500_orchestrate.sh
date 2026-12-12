#!/bin/sh
set -e

for f in /docker-entrypoint-migrations/*.sql; do
  if [ -f "$f" ]; then
    echo "Applying migration: $f"
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$f"
  fi
done

for f in /docker-entrypoint-replications/*; do
  case "$f" in
    *.sql)
      echo "Applying replication SQL: $f"
      psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$f"
      ;;
    *.sh)
      echo "Running replication script: $f"
      sh "$f"
      ;;
  esac
done