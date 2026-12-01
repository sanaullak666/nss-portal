-- 009_certificates_and_required_hours.sql
-- Certificates table and configurable required_hours setting

CREATE TABLE IF NOT EXISTS certificates (
  id SERIAL PRIMARY KEY,
  volunteer_id INT NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  event_id INT DEFAULT NULL REFERENCES events(id) ON DELETE CASCADE,
  type VARCHAR(20) NOT NULL CHECK (type IN ('event', 'completion')),
  verification_code VARCHAR(64) UNIQUE NOT NULL,
  issued_on DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE UNIQUE INDEX IF NOT EXISTS cert_event_uidx
  ON certificates (volunteer_id, event_id)
  WHERE type = 'event';

CREATE UNIQUE INDEX IF NOT EXISTS cert_completion_uidx
  ON certificates (volunteer_id)
  WHERE type = 'completion';

INSERT INTO portal_settings (key, value)
VALUES ('required_hours', '120')
ON CONFLICT (key) DO NOTHING;
