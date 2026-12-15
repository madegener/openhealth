#!/bin/sh
# Only the PostgreSQL entrypoint runs this, once on a new volume.
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv app_password APP_DB_PASSWORD
CREATE ROLE openhealth LOGIN PASSWORD :'app_password';
ALTER DATABASE openhealth OWNER TO openhealth;
REVOKE ALL ON DATABASE openhealth FROM PUBLIC;
SQL
