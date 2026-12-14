-- 012_event_scheduling.sql
-- Add optional scheduled sign-up opening timestamp (TIMESTAMPTZ in UTC, entered/displayed in Asia/Kolkata IST)
-- and add 'scheduled' status to events alongside draft, open, live, closed, cancelled.

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS signup_opening_at TIMESTAMPTZ DEFAULT NULL;

DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'events'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE events DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE events
  ADD CONSTRAINT events_status_check
  CHECK (status IN ('draft', 'scheduled', 'open', 'live', 'closed', 'cancelled'));

CREATE INDEX IF NOT EXISTS events_signup_opening_idx ON events (signup_opening_at);
