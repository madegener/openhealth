# Shared by backup-encrypted.sh and restore-encrypted.sh. Bash with pipefail.
umask 077
cd "$(dirname "$0")/.."
fail() { printf '%s\n' "$*" >&2; exit 1; }
command -v age >/dev/null || fail "Das Programm age fehlt."
command -v docker >/dev/null || fail "Das Programm docker fehlt."
if command -v sha256sum >/dev/null; then
    digest=(sha256sum)
elif command -v shasum >/dev/null; then
    digest=(shasum -a 256)
else
    fail "sha256sum oder shasum fehlt."
fi

partial=
snapshot=
lock=
cleanup() {
    local folder
    for folder in "$partial" "$snapshot"; do
        if [[ -n "$folder" ]]; then
            rm -f -- "$folder/app.dump.age" "$folder/keycloak.dump.age" "$folder/manifest.age"
            rmdir "$folder"
        fi
    done
    if [[ -n "$lock" ]]; then rmdir "$lock"; fi
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP

checksums() {
    (cd "$1" && "${digest[@]}" app.dump.age keycloak.dump.age)
}

prepare_target() {
    recipients=${OPENHEALTH_BACKUP_RECIPIENTS:-}
    target=${OPENHEALTH_BACKUP_DIR:-"$PWD/backups/encrypted"}
    [[ "$recipients" = /* && -s "$recipients" ]] || fail "OPENHEALTH_BACKUP_RECIPIENTS muss eine absolute Pfadangabe zur Empfängerliste sein."
    [[ "$target" = /* ]] || fail "OPENHEALTH_BACKUP_DIR muss absolut sein."
    # Refuse broken recipient files before stopping services for a restore.
    printf 'OpenHealth' | age -R "$recipients" >/dev/null
    mkdir -p "$target"
    mkdir "$target/.openhealth-lock" || fail "Sicherungsziel gesperrt. Laufende Sicherungen prüfen."
    lock="$target/.openhealth-lock"
}

dump_pair() {
    partial=$(mktemp -d "$target/.partial.XXXXXXXX")
    local archive="$target/openhealth-$(date -u +%Y%m%dT%H%M%SZ)-${partial##*.}"
    docker compose exec -T db sh -c '
        export PGPASSWORD="$APP_DB_PASSWORD"
        exec pg_dump -h 127.0.0.1 -U openhealth -d openhealth --format=custom \
            --no-owner --no-acl --exclude-table-data=public.sessions --exclude-table-data=public.oidc_flows
    ' | age -R "$recipients" -o "$partial/app.dump.age"
    # Live discovery entries refer to the old Keycloak instance. Restoring
    # them can make the new single-node server wait for a nonexistent peer.
    docker compose exec -T auth-db sh -c '
        export PGPASSWORD="$KEYCLOAK_DB_PASSWORD"
        exec pg_dump -h 127.0.0.1 -U keycloak -d keycloak --format=custom \
            --no-owner --no-acl --exclude-table-data=public.offline_client_session \
            --exclude-table-data=public.offline_user_session \
            --exclude-table-data=public.jgroups_ping --exclude-table-data=public.cluster_event
    ' | age -R "$recipients" -o "$partial/keycloak.dump.age"
    checksums "$partial" | age -R "$recipients" -o "$partial/manifest.age"
    [[ ! -e "$archive" && ! -L "$archive" ]] || fail "Ziel existiert bereits."
    mv "$partial" "$archive"
    partial=
    printf '%s\n' "$archive"
}
