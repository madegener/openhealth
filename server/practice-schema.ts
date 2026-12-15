export const practiceSchema = `
  CREATE TABLE practice_settings (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    settings jsonb NOT NULL,
    revision integer NOT NULL
  );
  CREATE TABLE chart_documents (
    id uuid PRIMARY KEY,
    patient_id uuid NOT NULL REFERENCES patients,
    author_id uuid NOT NULL REFERENCES users,
    created_at timestamptz NOT NULL DEFAULT now(),
    mime text NOT NULL,
    bytes integer NOT NULL,
    encrypted bytea NOT NULL
  );
  CREATE INDEX document_patient ON chart_documents(patient_id, created_at DESC);
  CREATE TABLE chart_drafts (
    author_id uuid NOT NULL REFERENCES users,
    patient_id uuid NOT NULL REFERENCES patients,
    encrypted bytea,
    revision integer NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (author_id, patient_id)
  );
  CREATE TABLE workflow_rules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    event text NOT NULL,
    title text NOT NULL,
    active boolean NOT NULL,
    delay integer NOT NULL,
    assignee uuid REFERENCES users
  );
  CREATE TABLE workflow_tasks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id uuid REFERENCES workflow_rules ON DELETE SET NULL,
    source text NOT NULL,
    event_id bigint NOT NULL REFERENCES audit_log,
    patient_id uuid NOT NULL REFERENCES patients,
    owner_id uuid NOT NULL REFERENCES users,
    title text NOT NULL,
    due date NOT NULL,
    done boolean NOT NULL DEFAULT false,
    UNIQUE (rule_id, event_id)
  );
  CREATE INDEX tasks_by_owner ON workflow_tasks(owner_id, done, due);
  -- Materialize follow-up work atomically with the triggering action. Only
  -- allowlisted actions are configurable; no arbitrary script is evaluated.
  CREATE FUNCTION assign_followup() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    INSERT INTO workflow_tasks(rule_id, source, event_id, patient_id, owner_id, title, due)
    SELECT r.id, r.name, NEW.id, NEW.patient_id, u.id, r.title,
           (NEW.created_at AT TIME ZONE 'Europe/Berlin')::date + r.delay
    FROM workflow_rules r JOIN users u ON u.id = coalesce(r.assignee, NEW.user_id)
    WHERE r.active AND u.active AND r.event = NEW.action;
    RETURN NEW;
  END;
  $$;
  CREATE TRIGGER followups AFTER INSERT ON audit_log FOR EACH ROW
    WHEN (NEW.patient_id IS NOT NULL) EXECUTE FUNCTION assign_followup();
`
