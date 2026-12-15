#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
temp=$(mktemp -d backups/.partial.XXXXXXXX)
trap 'rm -f "$temp/app.dump" "$temp/keycloak.dump"; rmdir "$temp"' EXIT
archive="backups/openhealth-$(date -u +%Y%m%dT%H%M%SZ)-${temp##*.}"

docker compose exec -T db sh -c '
    export PGPASSWORD="$APP_DB_PASSWORD"
    exec pg_dump -h 127.0.0.1 -U openhealth -d openhealth --format=custom \
        --no-owner --no-acl --exclude-table-data=public.sessions --exclude-table-data=public.oidc_flows
' > "$temp/app.dump"
docker compose exec -T auth-db sh -c '
    export PGPASSWORD="$KEYCLOAK_DB_PASSWORD"
    exec pg_dump -h 127.0.0.1 -U keycloak -d keycloak --format=custom \
        --exclude-table-data=public.jgroups_ping --exclude-table-data=public.cluster_event \
        --no-owner --no-acl --exclude-table-data=public.offline_client_session \
        --exclude-table-data=public.offline_user_session
' > "$temp/keycloak.dump"
docker compose exec -T db pg_restore --list < "$temp/app.dump" > /dev/null
docker compose exec -T auth-db pg_restore --list < "$temp/keycloak.dump" > /dev/null

# Publish both dumps together only after both checks passed.
[ ! -e "$archive" ]
mv "$temp" "$archive"
trap - EXIT
echo "$archive"
