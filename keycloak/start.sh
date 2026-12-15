#!/bin/bash
set -euo pipefail

if [[ -z "${KC_PROXY_HEADERS:-}" ]]; then
    unset KC_PROXY_HEADERS
fi

# The local handover tool writes this marker only after retirement.
if [[ "${KC_BOOTSTRAP_ADMIN_PASSWORD:-}" == retired ]]; then
    unset KC_BOOTSTRAP_ADMIN_USERNAME KC_BOOTSTRAP_ADMIN_PASSWORD
fi

# Keycloak expands the secret and URL placeholders during import. The only
# template change for demos removes the initial password change action.
realm=$(< /opt/keycloak/openhealth-realm.json)
export OPENHEALTH_OTP_REQUIREMENT=REQUIRED
if [[ "$SEED_DEMO" == true ]]; then
    realm=${realm//\"UPDATE_PASSWORD\"/}
    export OPENHEALTH_OTP_REQUIREMENT=DISABLED
fi
mkdir -p /opt/keycloak/data/import
printf '%s\n' "$realm" >/opt/keycloak/data/import/openhealth-realm.json
exec /opt/keycloak/bin/kc.sh start --import-realm
