-- 015_nss_calendar_holidays.sql
-- Shared NSS Holidays & Special Calendar Observances managed by Admin

CREATE TABLE IF NOT EXISTS nss_holidays (
  id SERIAL PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  holiday_date DATE NOT NULL,
  category VARCHAR(30) NOT NULL DEFAULT 'holiday' CHECK (category IN ('holiday', 'observance', 'special')),
  unit_number VARCHAR(20) DEFAULT NULL,
  description TEXT,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS nss_holidays_date_idx ON nss_holidays (holiday_date);
