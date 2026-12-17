import { importMigration } from './import-schema.js'
import { deskMigration } from './desk-schema.js'
import { practiceSchema } from './practice-schema.js'
import { workflowMigration } from './workflow-schema.js'

export const accessSchema = `
  ALTER TABLE users DROP CONSTRAINT users_role_check;
  ALTER TABLE users
    ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'practitioner', 'reception', 'technical', 'custom')),
    ADD COLUMN managed boolean NOT NULL DEFAULT false,
    ADD COLUMN login_email text,
    ADD CONSTRAINT managed_identity CHECK (NOT managed OR (oidc_sub IS NOT NULL AND login_email IS NOT NULL));

  CREATE TABLE access_roles (
    id text PRIMARY KEY,
    name text NOT NULL,
    permissions text[] NOT NULL,
    built_in boolean NOT NULL DEFAULT false
  );
  CREATE UNIQUE INDEX access_roles_name ON access_roles (lower(name));
  CREATE TABLE user_roles (
    user_id uuid REFERENCES users(id) ON DELETE CASCADE,
    role_id text REFERENCES access_roles(id),
    PRIMARY KEY (user_id, role_id)
  );
  CREATE INDEX user_roles_by_role ON user_roles (role_id);

  ALTER TABLE sessions
    ADD COLUMN device text NOT NULL DEFAULT 'Unbekanntes Gerät',
    ADD COLUMN last_activity timestamptz NOT NULL DEFAULT now();
`

// Migrations are append-only and run in order, within the startup transaction.
export const migrations = [`
  CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role text NOT NULL CHECK (role IN ('admin', 'practitioner', 'reception')),
    active boolean NOT NULL DEFAULT true
  );

  CREATE TABLE sessions (
    token_hash text PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
  );
  CREATE INDEX sessions_by_user ON sessions(user_id);
  CREATE INDEX sessions_by_expiry ON sessions(expires_at);

  CREATE TABLE patients (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name text NOT NULL,
    last_name text NOT NULL,
    birth_date date NOT NULL,
    phone text NOT NULL,
    email text NOT NULL,
    address text NOT NULL,
    insurance text NOT NULL
  );

  CREATE TABLE chart_entries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id uuid NOT NULL REFERENCES patients(id),
    author_id uuid NOT NULL REFERENCES users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    title text NOT NULL,
    content text NOT NULL
  );
  CREATE INDEX chart_by_patient ON chart_entries(patient_id, created_at DESC);

  -- Dates and times refer to the practice's local wall clock, independent of host timezone.
  CREATE TABLE appointments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id uuid NOT NULL REFERENCES patients(id),
    user_id uuid NOT NULL REFERENCES users(id),
    day date NOT NULL,
    starts_at time NOT NULL,
    ends_at time NOT NULL CHECK (ends_at > starts_at),
    type text NOT NULL,
    room text NOT NULL,
    notes text NOT NULL,
    status text NOT NULL CHECK (status IN ('planned', 'arrived', 'completed'))
  );
  CREATE INDEX appointments_by_day ON appointments(day, starts_at, ends_at);
  CREATE INDEX appointments_by_patient ON appointments(patient_id, day);

  CREATE TABLE audit_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    user_id uuid NOT NULL REFERENCES users(id),
    action text NOT NULL,
    entity_id text NOT NULL,
    patient_id uuid REFERENCES patients(id)
  );
  CREATE INDEX audit_by_patient ON audit_log(patient_id, id DESC);
`, `
  ALTER TABLE users
    DROP COLUMN password_hash,
    ADD COLUMN oidc_issuer text,
    ADD COLUMN oidc_sub text,
    ADD CONSTRAINT users_oidc_identity_pair CHECK ((oidc_issuer IS NULL) = (oidc_sub IS NULL)),
    ADD CONSTRAINT users_oidc_identity_key UNIQUE (oidc_issuer, oidc_sub);

  -- Local password sessions have no corresponding Keycloak session.
  DELETE FROM sessions;
  ALTER TABLE sessions
    ADD COLUMN oidc_issuer text NOT NULL,
    ADD COLUMN oidc_sid text NOT NULL,
    ADD COLUMN sealed_refresh text,
    ADD COLUMN checked_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN idle_until timestamptz NOT NULL,
    ADD COLUMN auth_at timestamptz NOT NULL,
    ADD COLUMN session_id uuid DEFAULT gen_random_uuid() UNIQUE NOT NULL;
  CREATE INDEX sessions_by_sid ON sessions (oidc_issuer, oidc_sid);
  CREATE INDEX sessions_by_idle ON sessions (idle_until);

  CREATE TABLE oidc_flows (
    token_hash text PRIMARY KEY,
    state text NOT NULL,
    nonce text NOT NULL,
    verifier text NOT NULL,
    expires_at timestamptz NOT NULL
  );
  CREATE INDEX oidc_flows_by_expiry ON oidc_flows(expires_at);
`, `
  ALTER TABLE sessions ALTER COLUMN sealed_refresh SET NOT NULL;
  CREATE TABLE oidc_logout_events (
    issuer text NOT NULL,
    event_hash text NOT NULL,
    expires_at timestamptz NOT NULL,
    PRIMARY KEY (issuer, event_hash)
  );
  CREATE INDEX oidc_logout_events_by_expiry ON oidc_logout_events(expires_at);
`, accessSchema, practiceSchema, `
  ALTER TABLE patients ADD COLUMN gdt_number bigint GENERATED ALWAYS AS IDENTITY (MAXVALUE 9999999999) UNIQUE;
`, `
  CREATE TABLE data_protection (id boolean PRIMARY KEY DEFAULT true CHECK (id), sentinel bytea NOT NULL);
`, `
  ALTER TABLE patients ADD COLUMN revision integer NOT NULL DEFAULT 1,
    ADD COLUMN search_terms text[];
  ALTER TABLE appointments ADD COLUMN revision integer NOT NULL DEFAULT 1;
  CREATE TABLE saved_operations (
    actor uuid NOT NULL REFERENCES users(id),
    operation uuid NOT NULL,
    session_id uuid NOT NULL,
    fingerprint bytea NOT NULL,
    result bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (actor, operation)
  );
  CREATE INDEX saved_operations_expiry ON saved_operations(created_at);
`, `
  CREATE TABLE patient_links (
    id uuid PRIMARY KEY,
    primary_id uuid NOT NULL REFERENCES patients,
    related_id uuid NOT NULL REFERENCES patients,
    created_by uuid NOT NULL REFERENCES users,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    reason bytea NOT NULL,
    removed_at timestamptz,
    removed_by uuid REFERENCES users,
    removal_reason bytea,
    CHECK (primary_id <> related_id),
    CHECK ((removed_at IS NULL) = (removed_by IS NULL) AND (removed_at IS NULL) = (removal_reason IS NULL))
  );
  CREATE UNIQUE INDEX current_link ON patient_links(related_id) WHERE removed_at IS NULL;
  CREATE INDEX primary_links ON patient_links(primary_id);
`, `
  ALTER TABLE schema_versions ADD COLUMN IF NOT EXISTS applied_at timestamptz NOT NULL DEFAULT now();
`, importMigration + deskMigration + `
  CREATE INDEX import_appointments ON import_records(target_id) WHERE kind='appointment';
  CREATE TABLE rehearsal_runs (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES users,
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    protected_data bytea NOT NULL
  );
`, `
  CREATE TABLE pilot_runs (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES users,
    rehearsal_id uuid REFERENCES rehearsal_runs,
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    phase text NOT NULL CHECK (phase IN ('draft','active','paused','closed')),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    protected_data bytea NOT NULL
  );
  CREATE UNIQUE INDEX pilot_in_progress ON pilot_runs ((true)) WHERE phase IN ('active','paused');
`, workflowMigration, `
  CREATE TABLE module_drafts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id uuid NOT NULL REFERENCES users,
    patient_id uuid NOT NULL REFERENCES patients,
    module_id text NOT NULL,
    parent_id uuid NOT NULL,
    form_id text NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    encrypted bytea,
    UNIQUE (author_id, parent_id, form_id)
  );
`, `
  CREATE INDEX personal_open_drafts ON module_drafts(author_id, module_id, patient_id) WHERE encrypted IS NOT NULL;
`, `
  CREATE TABLE extension_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    feature text NOT NULL CHECK (feature IN ('portal','exercises','voice','visits','sites','handover')),
    patient_id uuid REFERENCES patients,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    revision integer NOT NULL DEFAULT 1 CHECK (revision>0),
    encrypted bytea NOT NULL
  );
  CREATE INDEX extension_records_patient ON extension_records(feature,patient_id,created_at);
`, `
  ALTER TABLE extension_records DROP CONSTRAINT extension_records_feature_check;
  ALTER TABLE extension_records ADD CONSTRAINT extension_records_feature_check
    CHECK (feature IN ('portal','exercises','voice','visits','sites','handover',
      'planning','proxy','marketplace','devices','maintenance'));
`, `
  ALTER TABLE extension_records DROP CONSTRAINT extension_records_feature_check;
  ALTER TABLE extension_records ADD CONSTRAINT extension_records_feature_check
    CHECK (feature IN ('portal','exercises','voice','visits','sites','handover',
      'planning','proxy','marketplace','devices','maintenance','kim'));
`]
