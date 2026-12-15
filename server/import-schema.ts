// Source identifiers, fingerprints and review notes stay in the encrypted
// payload. The same source can be checked again after a data key change.
export const importMigration = `
  CREATE TABLE import_records (
    id uuid PRIMARY KEY,
    run_id uuid NOT NULL,
    row_number integer NOT NULL CHECK (row_number > 0),
    actor_id uuid NOT NULL REFERENCES users,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    kind text NOT NULL CHECK(kind IN ('patient','appointment','entry','document','module','unknown')),
    target_id uuid,
    patient_id uuid REFERENCES patients,
    protected_data bytea NOT NULL,
    UNIQUE (run_id,row_number),
    CHECK ((target_id IS NULL) = (patient_id IS NULL))
  );
  CREATE INDEX import_records_target ON import_records(target_id);
  CREATE INDEX import_records_patient ON import_records(patient_id);
`
