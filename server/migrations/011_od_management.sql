-- 011_od_management.sql
-- On-Duty (OD) Application Windows & Applications tied strictly to existing events and volunteers

CREATE TABLE IF NOT EXISTS od_windows (
  id SERIAL PRIMARY KEY,
  event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  opening_at TIMESTAMPTZ NOT NULL,
  closing_at TIMESTAMPTZ NOT NULL,
  instructions TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'open', 'closed', 'manually_closed')),
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (event_id),
  CHECK (closing_at > opening_at)
);

CREATE INDEX IF NOT EXISTS od_windows_event_idx ON od_windows (event_id);
CREATE INDEX IF NOT EXISTS od_windows_status_idx ON od_windows (status);

CREATE TABLE IF NOT EXISTS od_applications (
  id SERIAL PRIMARY KEY,
  od_window_id INT NOT NULL REFERENCES od_windows(id) ON DELETE CASCADE,
  event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  volunteer_id INT NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  attendance_id INT REFERENCES attendance(id) ON DELETE SET NULL,
  reason TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_remarks TEXT,
  decided_by INT REFERENCES users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ DEFAULT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (od_window_id, volunteer_id)
);

CREATE INDEX IF NOT EXISTS od_applications_window_idx ON od_applications (od_window_id);
CREATE INDEX IF NOT EXISTS od_applications_event_idx ON od_applications (event_id);
CREATE INDEX IF NOT EXISTS od_applications_volunteer_idx ON od_applications (volunteer_id);
CREATE INDEX IF NOT EXISTS od_applications_status_idx ON od_applications (status);
