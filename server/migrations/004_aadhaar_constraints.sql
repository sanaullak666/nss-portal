-- 004_aadhaar_constraints.sql
-- Enforce NOT NULL and uniqueness on aadhaar_hash after backfill

ALTER TABLE registrations
  ALTER COLUMN aadhaar_hash SET NOT NULL,
  ALTER COLUMN aadhaar_last4 SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS registrations_aadhaar_hash_uidx
  ON registrations (aadhaar_hash);
