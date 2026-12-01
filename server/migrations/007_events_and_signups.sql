-- 007_events_and_signups.sql
-- Events and event signups tables

CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  event_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  venue VARCHAR(200) NOT NULL,
  hours_credit NUMERIC(5,2) NOT NULL CHECK (hours_credit > 0),
  unit_number VARCHAR(20) DEFAULT NULL,
  qr_secret VARCHAR(128) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'live', 'closed', 'cancelled')),
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS events_date_idx ON events (event_date);
CREATE INDEX IF NOT EXISTS events_unit_idx ON events (unit_number);
CREATE INDEX IF NOT EXISTS events_status_idx ON events (status);

CREATE TABLE IF NOT EXISTS event_signups (
  id SERIAL PRIMARY KEY,
  event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  volunteer_id INT NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (event_id, volunteer_id)
);

CREATE INDEX IF NOT EXISTS event_signups_event_idx ON event_signups (event_id);
CREATE INDEX IF NOT EXISTS event_signups_volunteer_idx ON event_signups (volunteer_id);
