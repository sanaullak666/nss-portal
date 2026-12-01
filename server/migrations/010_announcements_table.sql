-- 010_announcements_table.sql
-- Announcements table with sent/failed batch counters

CREATE TABLE IF NOT EXISTS announcements (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  unit_number VARCHAR(20) DEFAULT NULL,
  sent_count INT NOT NULL DEFAULT 0,
  failed_count INT NOT NULL DEFAULT 0,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS announcements_unit_idx ON announcements (unit_number);
CREATE INDEX IF NOT EXISTS announcements_created_idx ON announcements (created_at DESC);
