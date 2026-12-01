-- 001_initial_schema.sql
-- Baseline PostgreSQL schema for PU NSS Portal (idempotent on existing DBs)

CREATE TABLE IF NOT EXISTS registrations (
  id SERIAL PRIMARY KEY,
  registration_id VARCHAR(50) UNIQUE NOT NULL,
  unit_number VARCHAR(20) NOT NULL,
  department VARCHAR(150) NOT NULL,
  course VARCHAR(100) NOT NULL,
  year_of_study VARCHAR(30) NOT NULL,
  applicant_name VARCHAR(150) NOT NULL,
  univ_reg_no VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  contact_number VARCHAR(15) NOT NULL,
  alt_contact_number VARCHAR(15) DEFAULT NULL,
  gender VARCHAR(30) NOT NULL,
  dob DATE NOT NULL,
  age INT NOT NULL,
  blood_group VARCHAR(30) NOT NULL,
  aadhaar_number TEXT NOT NULL,
  native_state VARCHAR(100) NOT NULL,
  present_address TEXT NOT NULL,
  permanent_address TEXT NOT NULL,
  is_same_address SMALLINT DEFAULT 0,
  languages_spoken TEXT NOT NULL,
  is_previous_volunteer VARCHAR(10) NOT NULL,
  certificate_path VARCHAR(255) DEFAULT NULL,
  certificate_data BYTEA DEFAULT NULL,
  certificate_mimetype VARCHAR(100) DEFAULT NULL,
  interested_in_media VARCHAR(10) NOT NULL DEFAULT 'No',
  media_roles TEXT DEFAULT NULL,
  extra_curricular_skills TEXT DEFAULT NULL,
  interested_in_leadership VARCHAR(10) NOT NULL DEFAULT 'No',
  declaration_accepted SMALLINT NOT NULL DEFAULT 1,
  status VARCHAR(20) NOT NULL DEFAULT 'Active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  action VARCHAR(50) NOT NULL,
  performed_by VARCHAR(100) NOT NULL,
  details TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admins (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(100) NOT NULL DEFAULT 'PU NSS Super Administrator',
  email VARCHAR(150) UNIQUE NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'superadmin',
  last_login TIMESTAMP DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admin_otps (
  id SERIAL PRIMARY KEY,
  admin_id INT NOT NULL,
  email VARCHAR(150) NOT NULL,
  otp_code VARCHAR(10) NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  used SMALLINT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS trusted_devices (
  id SERIAL PRIMARY KEY,
  admin_id INT NOT NULL,
  device_token VARCHAR(255) NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS portal_settings (
  id SERIAL,
  key VARCHAR(50) PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE portal_settings ADD COLUMN IF NOT EXISTS id SERIAL;

INSERT INTO portal_settings (key, value)
VALUES ('accepting_registrations', 'true')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS session (
  sid VARCHAR NOT NULL COLLATE "default",
  sess JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL,
  CONSTRAINT session_pkey PRIMARY KEY (sid)
);

CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON session (expire);
