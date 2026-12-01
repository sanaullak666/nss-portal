-- 002_phase0_security_columns.sql
-- Add forced password change flag and Aadhaar encryption/hash/last4 columns

ALTER TABLE admins
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS aadhaar_hash VARCHAR(64),
  ADD COLUMN IF NOT EXISTS aadhaar_last4 VARCHAR(4);

ALTER TABLE registrations
  ALTER COLUMN aadhaar_number TYPE TEXT;

ALTER TABLE registrations
  DROP CONSTRAINT IF EXISTS registrations_aadhaar_number_key;
