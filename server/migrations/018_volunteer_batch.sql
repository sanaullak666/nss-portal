-- 018_volunteer_batch.sql
-- Track volunteer batch (e.g. '2026-2028', '2027-2029') on registrations and volunteers

ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS batch VARCHAR(20) DEFAULT NULL;

ALTER TABLE volunteers
  ADD COLUMN IF NOT EXISTS batch VARCHAR(20) DEFAULT NULL;

CREATE INDEX IF NOT EXISTS registrations_batch_idx ON registrations (batch);
CREATE INDEX IF NOT EXISTS volunteers_batch_idx ON volunteers (batch);

-- Tag all legacy UID registrations & volunteers as 2026-2028
UPDATE registrations r
SET batch = '2026-2028'
WHERE r.batch IS NULL
  AND EXISTS (SELECT 1 FROM legacy_volunteers lv WHERE lv.uid = r.registration_id);

UPDATE volunteers v
SET batch = '2026-2028'
FROM registrations r
WHERE v.registration_id = r.id
  AND v.batch IS NULL
  AND EXISTS (SELECT 1 FROM legacy_volunteers lv WHERE lv.uid = r.registration_id);

-- Backfill non-legacy registrations & volunteers by IST enrollment year: e.g. 2027 -> 2027-2029
UPDATE registrations r
SET batch = (
  EXTRACT(YEAR FROM (COALESCE(r.created_at, CURRENT_TIMESTAMP) AT TIME ZONE 'Asia/Kolkata'))::int::text
  || '-' ||
  (EXTRACT(YEAR FROM (COALESCE(r.created_at, CURRENT_TIMESTAMP) AT TIME ZONE 'Asia/Kolkata'))::int + 2)::text
)
WHERE r.batch IS NULL;

UPDATE volunteers v
SET batch = r.batch
FROM registrations r
WHERE v.registration_id = r.id
  AND v.batch IS NULL
  AND r.batch IS NOT NULL;
