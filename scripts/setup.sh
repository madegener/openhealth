#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
demo=false
output=.env
while [ "$#" -gt 0 ]; do
    case "$1" in
        --demo) demo=true ;;
        --output) shift; output=${1:?Dateipfad nach --output angeben} ;;
        *) echo "Aufruf: $0 [--demo] [--output PFAD]" >&2; exit 2 ;;
    esac
    shift
done
if [ -e "$output" ] || [ -L "$output" ]; then
    echo "$output existiert bereits und bleibt unverändert." >&2
    exit 1
fi

umask 077
set -C
postgres=$(openssl rand -hex 32)
app=$(openssl rand -hex 32)
auth_postgres=$(openssl rand -hex 32)
auth_db=$(openssl rand -hex 32)
bootstrap=$(openssl rand -hex 24)
client_secret=$(openssl rand -hex 32)
management_secret=$(openssl rand -hex 32)
data_key=$(openssl rand -hex 32)
admin=$(openssl rand -hex 18)
# UUIDv4 using OpenSSL on systems without uuidgen.
raw_id=$(openssl rand -hex 16)
admin_sub=$(printf '%s\n' "$raw_id" | awk '{
    variant = (index("0123456789abcdef", substr($0,17,1)) - 1) % 4
    print substr($0,1,8) "-" substr($0,9,4) "-4" substr($0,14,3) "-" \
          substr("89ab",1+variant,1) substr($0,18,3) "-" substr($0,21,12)
}')
cat > "$output" <<EOF
POSTGRES_PASSWORD=$postgres
APP_DB_PASSWORD=$app
KEYCLOAK_POSTGRES_PASSWORD=$auth_postgres
KEYCLOAK_DB_PASSWORD=$auth_db
KC_BOOTSTRAP_ADMIN_USERNAME=bootstrap
KC_BOOTSTRAP_ADMIN_PASSWORD=$bootstrap
OIDC_CLIENT_SECRET=$client_secret
OIDC_MANAGEMENT_SECRET=$management_secret
OPENHEALTH_DATA_KEY=$data_key
OIDC_ADMIN_SUB=$admin_sub
ADMIN_PASSWORD=$admin
OPENHEALTH_PORT=${OPENHEALTH_PORT:-3000}
KEYCLOAK_PORT=${KEYCLOAK_PORT:-8080}
SEED_DEMO=$demo
OPENHEALTH_IDLE_SECONDS=300
EOF
echo "$output erstellt. Das Startkennwort für admin@openhealth.local steht unter ADMIN_PASSWORD."
