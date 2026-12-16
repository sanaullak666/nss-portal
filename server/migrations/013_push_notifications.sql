-- 013_push_notifications.sql
-- Web Push subscriptions, persistent in-app notification inbox, and atomic schedule dispatch markers

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions (user_id);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category VARCHAR(40) NOT NULL DEFAULT 'general',
  title VARCHAR(180) NOT NULL,
  body TEXT NOT NULL,
  url VARCHAR(255) NOT NULL DEFAULT '/',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  dedup_key VARCHAR(120) DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_user_unread_idx ON notifications (user_id, is_read);
CREATE UNIQUE INDEX IF NOT EXISTS notifications_user_dedup_idx
  ON notifications (user_id, dedup_key)
  WHERE dedup_key IS NOT NULL;

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS open_notified_at TIMESTAMPTZ DEFAULT NULL;

ALTER TABLE events
  ADD COLUMN IF NOT EXISTS live_notified_at TIMESTAMPTZ DEFAULT NULL;

ALTER TABLE od_windows
  ADD COLUMN IF NOT EXISTS open_notified_at TIMESTAMPTZ DEFAULT NULL;
