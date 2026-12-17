// SPDX-License-Identifier: AGPL-3.0-only
export const videoSchema = `
  ALTER TABLE appointments ADD COLUMN video_entry_id uuid UNIQUE,
    ADD FOREIGN KEY (patient_id,video_entry_id) REFERENCES chart_entries(patient_id,id),
    ADD CONSTRAINT video_documented CHECK (video_entry_id IS NULL OR
      (status='completed' AND cancelled_at IS NULL AND session_id IS NULL AND series_id IS NULL));

  CREATE TABLE video_service (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    enabled boolean NOT NULL DEFAULT false
  );
  INSERT INTO video_service DEFAULT VALUES;

  CREATE TABLE video_rooms (
    appointment_id uuid PRIMARY KEY REFERENCES appointments(id) ON DELETE CASCADE,
    appointment_revision integer NOT NULL,
    id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    token_hash text NOT NULL UNIQUE,
    expires_at timestamptz NOT NULL DEFAULT clock_timestamp() + interval '24 hours',
    state text NOT NULL DEFAULT 'invited' CHECK (state IN ('invited','waiting','admitted','paused')),
    generation uuid NOT NULL DEFAULT gen_random_uuid(),
    guest_hash text,
    host_hash text,
    guest_ready boolean NOT NULL DEFAULT false,
    host_ready boolean NOT NULL DEFAULT false,
    CHECK ((state IN ('waiting','admitted')) = (guest_hash IS NOT NULL)),
    CHECK ((state = 'admitted') = (host_hash IS NOT NULL))
  );

  -- Cover calendar edits, portal moves and cancellations in the same commit.
  CREATE FUNCTION withdraw_video_invitation() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    DELETE FROM video_rooms WHERE appointment_id = NEW.id;
    RETURN NEW;
  END $$;
  CREATE TRIGGER video_appointment_changed AFTER UPDATE OF revision ON appointments
    FOR EACH ROW WHEN (OLD.revision IS DISTINCT FROM NEW.revision)
    EXECUTE FUNCTION withdraw_video_invitation();
`
