-- 014_telegram_notifications.sql
-- Per-user Telegram Bot chat linking for instant notifications & 2FA OTP delivery

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS telegram_chat_id BIGINT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS telegram_username VARCHAR(120) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS telegram_linked_at TIMESTAMPTZ DEFAULT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_telegram_chat_id_unique_idx
  ON users (telegram_chat_id)
  WHERE telegram_chat_id IS NOT NULL;
