-- 006_volunteers_table.sql
-- Volunteers table linked to users and registrations

CREATE TABLE IF NOT EXISTS volunteers (
  id SERIAL PRIMARY KEY,
  user_id INT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  registration_id INT UNIQUE NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  unit_number VARCHAR(20) NOT NULL,
  department VARCHAR(150) NOT NULL,
  year_of_study VARCHAR(30) NOT NULL,
  total_hours NUMERIC(8,2) NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'completed')),
  credentials_email_sent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS volunteers_unit_number_idx ON volunteers (unit_number);
CREATE INDEX IF NOT EXISTS volunteers_status_idx ON volunteers (status);
