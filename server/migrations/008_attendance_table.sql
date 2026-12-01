-- 008_attendance_table.sql
-- Attendance tracking per event and volunteer

CREATE TABLE IF NOT EXISTS attendance (
  id SERIAL PRIMARY KEY,
  event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  volunteer_id INT NOT NULL REFERENCES volunteers(id) ON DELETE CASCADE,
  checkin_time TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  method VARCHAR(20) NOT NULL CHECK (method IN ('qr', 'manual')),
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by INT REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (event_id, volunteer_id)
);

CREATE INDEX IF NOT EXISTS attendance_event_idx ON attendance (event_id);
CREATE INDEX IF NOT EXISTS attendance_volunteer_idx ON attendance (volunteer_id);
