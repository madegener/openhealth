#!/usr/bin/env bash
set -euo pipefail
if [[ $# != 2 || ( $1 != --verify && $1 != --replace ) ]]; then
    echo "Aufruf: $0 --verify|--replace SICHERUNGSVERZEICHNIS" >&2
    exit 2
fi
archive=$2
[[ "$archive" = /* ]] || archive="$PWD/$archive"
source "$(dirname "$0")/encrypted-common.sh"
identity=${OPENHEALTH_BACKUP_IDENTITY:-}
[[ "$identity" = /* && -s "$identity" ]] || fail "OPENHEALTH_BACKUP_IDENTITY muss eine absolute Pfadangabe zur privaten Schlüsseldatei sein."

# Verify and restore from the same private copy. Only ciphertext goes on disk.
snapshot=$(mktemp -d "${TMPDIR:-/tmp}/openhealth-restore.XXXXXXXX")
for file in app.dump.age keycloak.dump.age manifest.age; do
    [[ -f "$archive/$file" && ! -L "$archive/$file" ]] || fail "Sicherungsdatei fehlt oder ist ein Link."
    cp "$archive/$file" "$snapshot/$file"
done
decrypt() { age -d -i "$identity" "$snapshot/$1.age"; }
expected=$(decrypt manifest)
actual=$(checksums "$snapshot")
[[ "$expected" == "$actual" ]] || fail "Ungültiges Sicherungspaar oder geänderte Datei."
# --list may stop reading early. Process the entire authenticated age stream.
decrypt app.dump | { docker compose exec -T db pg_restore --list >/dev/null; cat >/dev/null; }
decrypt keycloak.dump | { docker compose exec -T auth-db pg_restore --list >/dev/null; cat >/dev/null; }
echo "Beide Archive wurden entschlüsselt und ihre Inhaltsverzeichnisse geprüft."
if [[ $1 == --verify ]]; then exit 0; fi

prepare_target
docker compose stop app keycloak
echo "Verschlüsselte Sicherung vor der Wiederherstellung"
dump_pair
# Keep both services stopped if either transaction fails.
decrypt keycloak.dump | docker compose exec -T auth-db sh -c '
    export PGPASSWORD="$KEYCLOAK_DB_PASSWORD"
    exec pg_restore -h 127.0.0.1 -U keycloak -d keycloak --clean --if-exists \
        --no-owner --no-acl --single-transaction --exit-on-error
'
decrypt app.dump | docker compose exec -T db sh -c '
    export PGPASSWORD="$APP_DB_PASSWORD"
    exec pg_restore -h 127.0.0.1 -U openhealth -d openhealth --clean --if-exists \
        --no-owner --no-acl --single-transaction --exit-on-error
'
docker compose up -d --wait app
