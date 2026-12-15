// Fixed filter fields only. No patient IDs, searches or free-text labels.
export const deskMigration = `
  CREATE TABLE desk_settings (
    user_id uuid PRIMARY KEY REFERENCES users,
    settings jsonb NOT NULL,
    revision integer NOT NULL CHECK (revision > 0)
  );
  ALTER TABLE workflow_tasks ADD COLUMN revision integer NOT NULL DEFAULT 1;
  CREATE TABLE task_handovers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id uuid NOT NULL REFERENCES workflow_tasks,
    previous_owner uuid NOT NULL REFERENCES users,
    next_owner uuid NOT NULL REFERENCES users,
    actor_id uuid NOT NULL REFERENCES users,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    revision integer NOT NULL CHECK (revision > 1),
    CHECK (previous_owner <> next_owner),
    UNIQUE(task_id,revision)
  );
`
