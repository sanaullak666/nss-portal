-- 016_event_geofencing.sql
-- Add optional campus geo-fencing configuration to events and GPS verification telemetry to attendance

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS geofence_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS venue_lat DOUBLE PRECISION DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS venue_lng DOUBLE PRECISION DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS geofence_radius_m INTEGER NOT NULL DEFAULT 150;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'events'::regclass
      AND conname = 'events_geofence_radius_check'
  ) THEN
    ALTER TABLE events
      ADD CONSTRAINT events_geofence_radius_check
      CHECK (geofence_radius_m BETWEEN 30 AND 5000);
  END IF;
END $$;

ALTER TABLE attendance
  ADD COLUMN IF NOT EXISTS checkin_lat DOUBLE PRECISION DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS checkin_lng DOUBLE PRECISION DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS checkin_distance_m INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS geofence_verified BOOLEAN NOT NULL DEFAULT FALSE;
