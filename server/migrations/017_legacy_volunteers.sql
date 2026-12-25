-- 017_legacy_volunteers.sql
-- Legacy 2026-2028 volunteer UID table and special-event flag on events

CREATE TABLE IF NOT EXISTS legacy_volunteers (
  uid VARCHAR(50) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  unit_number VARCHAR(20) NOT NULL,
  department VARCHAR(150) NOT NULL,
  mandatory_attended INT NOT NULL DEFAULT 0,
  mandatory_conducted INT NOT NULL DEFAULT 0,
  special_attended INT NOT NULL DEFAULT 0,
  bonus_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  claimed_at TIMESTAMP DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS legacy_volunteers_unit_idx ON legacy_volunteers (unit_number);

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS is_special BOOLEAN NOT NULL DEFAULT FALSE;
