-- 019_coordinator_position.sql
-- Add optional position / designation title for Unit Leaders (coordinators)

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS position VARCHAR(120) DEFAULT NULL;
