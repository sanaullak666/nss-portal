-- 005_users_table.sql
-- Unified users table (admin, coordinator, volunteer) copying existing admins safely

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  username VARCHAR(80) UNIQUE DEFAULT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'coordinator', 'volunteer')),
  unit_number VARCHAR(20) DEFAULT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  last_login TIMESTAMP DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS users_role_idx ON users (role);
CREATE INDEX IF NOT EXISTS users_unit_number_idx ON users (unit_number);

-- Copy existing rows from admins into users with role = 'admin' (leave admins untouched)
INSERT INTO users (name, email, username, password_hash, role, unit_number, status, must_change_password, last_login, created_at)
SELECT
  COALESCE(full_name, username),
  LOWER(TRIM(email)),
  username,
  password_hash,
  'admin',
  NULL,
  'active',
  COALESCE(must_change_password, FALSE),
  last_login,
  COALESCE(created_at, CURRENT_TIMESTAMP)
FROM admins
ON CONFLICT (email) DO NOTHING;
