#!/bin/sh
set -eu
if [ "$#" -ne 2 ] || [ "$1" != "--replace" ] || [ ! -s "$2/app.dump" ] || [ ! -s "$2/keycloak.dump" ]; then
    echo "Aufruf: $0 --replace SICHERUNGSVERZEICHNIS" >&2
    exit 2
fi
case "$2" in
    /*) archive=$2 ;;
    *) archive="$PWD/$2" ;;
esac
cd "$(dirname "$0")/.."
docker compose exec -T db pg_restore --list < "$archive/app.dump" > /dev/null
docker compose exec -T auth-db pg_restore --list < "$archive/keycloak.dump" > /dev/null
docker compose stop app keycloak
echo "Sicherung vor der Wiederherstellung"
./scripts/backup.sh
# Each database has its own transaction. Keep both services stopped on failure.
docker compose exec -T auth-db sh -c '
    export PGPASSWORD="$KEYCLOAK_DB_PASSWORD"
    exec pg_restore -h 127.0.0.1 -U keycloak -d keycloak --clean --if-exists \
        --no-owner --no-acl --single-transaction --exit-on-error
' < "$archive/keycloak.dump"
docker compose exec -T db sh -c '
    export PGPASSWORD="$APP_DB_PASSWORD"
    exec pg_restore -h 127.0.0.1 -U openhealth -d openhealth --clean --if-exists \
        --no-owner --no-acl --single-transaction --exit-on-error
' < "$archive/app.dump"
docker compose up -d --wait app
