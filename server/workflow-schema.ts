// Configuration history never stores task titles, free text, event IDs or
// patient references. Old tasks cannot reliably be assigned a rule revision.
export const workflowMigration = `
  ALTER TABLE workflow_rules
    ADD COLUMN only_actor uuid REFERENCES users,
    ADD COLUMN notify boolean NOT NULL DEFAULT false,
    ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK (revision>0);

  CREATE TABLE workflow_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    original_rule uuid NOT NULL,
    revision integer NOT NULL CHECK (revision>0),
    event text NOT NULL,
    active boolean NOT NULL,
    delay integer NOT NULL CHECK (delay BETWEEN 0 AND 365),
    assignee uuid REFERENCES users,
    only_actor uuid REFERENCES users,
    notify boolean NOT NULL,
    action text NOT NULL CHECK (action IN ('created','updated','deleted','migrated')),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    actor_id uuid REFERENCES users,
    CHECK ((actor_id IS NULL) = (action='migrated')),
    UNIQUE (original_rule,revision)
  );
  INSERT INTO workflow_versions(original_rule,revision,event,active,delay,assignee,only_actor,notify,action)
    SELECT id,revision,event,active,delay,assignee,only_actor,notify,'migrated' FROM workflow_rules;

  ALTER TABLE workflow_tasks
    ADD COLUMN version_id uuid REFERENCES workflow_versions,
    ADD COLUMN notify boolean NOT NULL DEFAULT false;
  CREATE INDEX workflow_active_events ON workflow_rules(event) WHERE active;
  CREATE INDEX workflow_open_tasks ON workflow_tasks(owner_id,due) WHERE NOT done;

  -- Retain unresolved work when a recipient loses access. The ordinary task
  -- views enforce live rights. Only the owner can review and reassign it.
  -- No rule, notification or task action can retrigger this allowlist.
  CREATE OR REPLACE FUNCTION assign_followup() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    IF NEW.action IN ('patient.created','appointment.created','appointment.deleted',
      'appointment.cancelled','chart.entry.created','document.created','module.entry.created') THEN
      INSERT INTO workflow_tasks(rule_id,version_id,source,event_id,patient_id,owner_id,title,due,notify)
      SELECT r.id,v.id,r.name,NEW.id,NEW.patient_id,coalesce(r.assignee,NEW.user_id),r.title,
             (NEW.created_at AT TIME ZONE 'Europe/Berlin')::date + r.delay,r.notify
        FROM workflow_rules r JOIN workflow_versions v ON v.original_rule=r.id AND v.revision=r.revision
       WHERE r.active AND r.event=NEW.action AND (r.only_actor IS NULL OR r.only_actor=NEW.user_id)
      ON CONFLICT (rule_id,event_id) DO NOTHING;
    END IF;
    RETURN NEW;
  END;
  $$;
`
