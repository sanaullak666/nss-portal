const db = require('../config/database');

class NotificationModel {
  static async upsertSubscription({ userId, endpoint, p256dh, auth, userAgent = null }) {
    const [result] = await db.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, updated_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT (endpoint) DO UPDATE
         SET user_id = EXCLUDED.user_id,
             p256dh = EXCLUDED.p256dh,
             auth = EXCLUDED.auth,
             user_agent = EXCLUDED.user_agent,
             updated_at = CURRENT_TIMESTAMP
       RETURNING id`,
      [userId, endpoint, p256dh, auth, userAgent ? String(userAgent).slice(0, 300) : null]
    );
    return result?.insertId || null;
  }

  static async deleteSubscriptionByEndpoint(userId, endpoint) {
    const [result] = await db.query(
      'DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?',
      [userId, endpoint]
    );
    return result.affectedRows > 0;
  }

  static async deleteSubscriptionsByEndpoints(endpoints = []) {
    if (!Array.isArray(endpoints) || endpoints.length === 0) return 0;
    const [result] = await db.query(
      'DELETE FROM push_subscriptions WHERE endpoint = ANY(?::text[])',
      [endpoints]
    );
    return result.affectedRows || 0;
  }

  static async getSubscriptionsForUserIds(userIds = []) {
    const ids = Array.from(new Set(userIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)));
    if (ids.length === 0) return [];
    const [rows] = await db.query(
      'SELECT id, user_id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ANY(?::int[])',
      [ids]
    );
    return rows;
  }

  static async createMany(userIds, { category = 'general', title, body, url = '/', dedupKey = null }) {
    const ids = Array.from(new Set((userIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 0)));
    if (ids.length === 0) return [];

    const cleanTitle = String(title || '').trim().slice(0, 180);
    const cleanBody = String(body || '').trim().slice(0, 1000);
    const cleanUrl = String(url || '/').trim().slice(0, 255) || '/';
    const cleanCategory = String(category || 'general').trim().slice(0, 40) || 'general';
    const cleanDedup = dedupKey ? String(dedupKey).trim().slice(0, 120) : null;

    if (!cleanTitle || !cleanBody) return [];

    try {
      if (cleanDedup) {
        const { rows } = await db.pool.query(
          `INSERT INTO notifications (user_id, category, title, body, url, dedup_key)
           SELECT u_id, $2, $3, $4, $5, $6
           FROM UNNEST($1::int[]) AS u_id
           ON CONFLICT (user_id, dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING
           RETURNING user_id`,
          [ids, cleanCategory, cleanTitle, cleanBody, cleanUrl, cleanDedup]
        );
        return rows.map((r) => r.user_id);
      }

      const { rows } = await db.pool.query(
        `INSERT INTO notifications (user_id, category, title, body, url)
         SELECT u_id, $2, $3, $4, $5
         FROM UNNEST($1::int[]) AS u_id
         RETURNING user_id`,
        [ids, cleanCategory, cleanTitle, cleanBody, cleanUrl]
      );
      return rows.map((r) => r.user_id);
    } catch (err) {
      console.error('Insert notification batch error:', err.message);
      return [];
    }
  }

  static async hasSubscriptionForUser(userId) {
    const [rows] = await db.query(
      'SELECT 1 FROM push_subscriptions WHERE user_id = ? LIMIT 1',
      [userId]
    );
    return rows.length > 0;
  }

  static async getSubscriptionsDetailedForUser(userId) {
    const [rows] = await db.query(
      `SELECT id, endpoint, user_agent, updated_at
       FROM push_subscriptions
       WHERE user_id = ?
       ORDER BY updated_at DESC, id DESC`,
      [userId]
    );
    return rows;
  }

  static async getTelegramLinkedUsers(userIds = []) {
    const ids = Array.from(new Set(userIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)));
    if (ids.length === 0) return [];
    const [rows] = await db.query(
      `SELECT id, telegram_chat_id, telegram_username
       FROM users
       WHERE id = ANY(?::int[])
         AND telegram_chat_id IS NOT NULL
         AND status = 'active'`,
      [ids]
    );
    return rows;
  }

  static async getTelegramStatusForUser(userId) {
    const [rows] = await db.query(
      `SELECT id, name, role, telegram_chat_id, telegram_username, telegram_linked_at
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [userId]
    );
    const row = rows[0];
    return {
      linked: Boolean(row?.telegram_chat_id),
      chatId: row?.telegram_chat_id || null,
      telegramUsername: row?.telegram_username || null,
      linkedAt: row?.telegram_linked_at || null,
      userName: row?.name || null,
      userRole: row?.role || null
    };
  }

  static async findActiveVolunteerUserByPhone(rawPhone) {
    const digits = String(rawPhone || '').replace(/\D/g, '');
    if (digits.length < 10) return null;
    const last10 = digits.slice(-10);

    const [rows] = await db.query(
      `SELECT u.id, u.name, u.role, v.unit_number
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       WHERE v.status = 'active'
         AND u.status = 'active'
         AND RIGHT(REGEXP_REPLACE(COALESCE(r.contact_number, ''), '[^0-9]', '', 'g'), 10) = ?
       ORDER BY v.id DESC
       LIMIT 1`,
      [last10]
    );
    return rows && rows[0] ? rows[0] : null;
  }

  static async linkTelegramChat(userId, { chatId, username = null }) {
    const cleanChatId = Number(chatId);
    if (!Number.isFinite(cleanChatId) || cleanChatId === 0) return false;

    const cleanUsername = username ? String(username).trim().replace(/^@+/, '').slice(0, 120) : null;
    await db.query(
      `UPDATE users
       SET telegram_chat_id = NULL, telegram_username = NULL, telegram_linked_at = NULL
       WHERE telegram_chat_id = ? AND id <> ?`,
      [cleanChatId, userId]
    );
    const [result] = await db.query(
      `UPDATE users
       SET telegram_chat_id = ?, telegram_username = ?, telegram_linked_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [cleanChatId, cleanUsername, userId]
    );
    return (result?.affectedRows || 0) > 0;
  }

  static async unlinkTelegramForUser(userId) {
    const [result] = await db.query(
      `UPDATE users
       SET telegram_chat_id = NULL, telegram_username = NULL, telegram_linked_at = NULL
       WHERE id = ?`,
      [userId]
    );
    return (result?.affectedRows || 0) > 0;
  }

  static async unlinkTelegramByChatIds(chatIds = []) {
    const ids = Array.from(new Set(chatIds.map(Number).filter((n) => Number.isFinite(n) && n !== 0)));
    if (ids.length === 0) return 0;
    const [result] = await db.query(
      `UPDATE users
       SET telegram_chat_id = NULL, telegram_username = NULL, telegram_linked_at = NULL
       WHERE telegram_chat_id = ANY(?::bigint[])`,
      [ids]
    );
    return result?.affectedRows || 0;
  }

  static async listForUser(userId, limit = 30) {
    const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
    const [rows] = await db.query(
      `SELECT id, category, title, body, url, is_read, created_at
       FROM notifications
       WHERE user_id = ?
         AND created_at >= CURRENT_TIMESTAMP - INTERVAL '48 hours'
       ORDER BY created_at DESC, id DESC
       LIMIT ?`,
      [userId, safeLimit]
    );
    return rows;
  }

  static async getUnreadCount(userId) {
    const [rows] = await db.query(
      `SELECT COUNT(*)::int AS count
       FROM notifications
       WHERE user_id = ?
         AND is_read = FALSE
         AND created_at >= CURRENT_TIMESTAMP - INTERVAL '48 hours'`,
      [userId]
    );
    return rows[0]?.count || 0;
  }

  static async purgeExpiredNotifications(maxAgeHours = 48) {
    const safeHours = Math.max(1, Math.min(Number(maxAgeHours) || 48, 24 * 30));
    const result = await db.pool.query(
      `DELETE FROM notifications
       WHERE created_at < CURRENT_TIMESTAMP - ($1::int * INTERVAL '1 hour')`,
      [safeHours]
    );
    return result.rowCount || 0;
  }

  static async markRead(userId, id) {
    const [result] = await db.query(
      'UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ?',
      [id, userId]
    );
    return result.affectedRows > 0;
  }

  static async markAllRead(userId) {
    const [result] = await db.query(
      'UPDATE notifications SET is_read = TRUE WHERE user_id = ? AND is_read = FALSE',
      [userId]
    );
    return result.affectedRows || 0;
  }

  static async getActiveVolunteerUserIds(unitNumber = null) {
    const sql = unitNumber
      ? `SELECT DISTINCT u.id
         FROM volunteers v
         JOIN users u ON u.id = v.user_id
         WHERE v.status = 'active' AND u.status = 'active' AND v.unit_number = ?`
      : `SELECT DISTINCT u.id
         FROM volunteers v
         JOIN users u ON u.id = v.user_id
         WHERE v.status = 'active' AND u.status = 'active'`;
    const [rows] = await db.query(sql, unitNumber ? [unitNumber] : []);
    return rows.map((r) => r.id);
  }

  static async getApprovedSignupVolunteerUserIds(eventId) {
    const [rows] = await db.query(
      `SELECT DISTINCT u.id
       FROM event_signups s
       JOIN volunteers v ON v.id = s.volunteer_id
       JOIN users u ON u.id = v.user_id
       WHERE s.event_id = ? AND s.status = 'approved' AND v.status = 'active' AND u.status = 'active'`,
      [eventId]
    );
    return rows.map((r) => r.id);
  }

  static async getPresentOdEligibleUserIds(eventId, unitNumber = null) {
    const unitSql = unitNumber ? 'AND v.unit_number = ?' : '';
    const params = unitNumber ? [eventId, unitNumber] : [eventId];
    const [rows] = await db.query(
      `SELECT DISTINCT u.id
       FROM attendance a
       JOIN volunteers v ON v.id = a.volunteer_id
       JOIN users u ON u.id = v.user_id
       LEFT JOIN od_applications app ON app.event_id = a.event_id AND app.volunteer_id = a.volunteer_id
       WHERE a.event_id = ?
         AND a.verified = TRUE
         AND v.status = 'active'
         AND u.status = 'active'
         AND app.id IS NULL
         ${unitSql}`,
      params
    );
    return rows.map((r) => r.id);
  }

  static async getAdminUserIds() {
    const [rows] = await db.query(
      "SELECT id FROM users WHERE role = 'admin' AND status = 'active'"
    );
    return rows.map((r) => r.id);
  }

  static async getUnitLeaderUserIds(unitNumber) {
    if (!unitNumber) return [];
    const [rows] = await db.query(
      "SELECT id FROM users WHERE role = 'coordinator' AND status = 'active' AND unit_number = ?",
      [unitNumber]
    );
    return rows.map((r) => r.id);
  }

  static async getVolunteerUserIdByVolunteerId(volunteerId) {
    const [rows] = await db.query('SELECT user_id FROM volunteers WHERE id = ? LIMIT 1', [volunteerId]);
    return rows[0]?.user_id || null;
  }

  static async getVolunteerUserIdsByIds(volunteerIds = []) {
    const ids = Array.from(new Set(volunteerIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)));
    if (ids.length === 0) return [];
    const [rows] = await db.query(
      'SELECT DISTINCT user_id FROM volunteers WHERE id = ANY(?::int[])',
      [ids]
    );
    return rows.map((r) => r.user_id);
  }

  static async getUserIdBySignupId(signupId) {
    const [rows] = await db.query(
      `SELECT v.user_id
       FROM event_signups s
       JOIN volunteers v ON v.id = s.volunteer_id
       WHERE s.id = ?
       LIMIT 1`,
      [signupId]
    );
    return rows[0]?.user_id || null;
  }

  static async getUserIdsBySignupIds(signupIds = []) {
    const ids = Array.from(new Set(signupIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)));
    if (ids.length === 0) return [];
    const [rows] = await db.query(
      `SELECT DISTINCT v.user_id
       FROM event_signups s
       JOIN volunteers v ON v.id = s.volunteer_id
       WHERE s.id = ANY(?::int[])`,
      [ids]
    );
    return rows.map((r) => r.user_id);
  }

  static async getUserIdByOdApplicationId(appId) {
    const [rows] = await db.query(
      `SELECT v.user_id
       FROM od_applications app
       JOIN volunteers v ON v.id = app.volunteer_id
       WHERE app.id = ?
       LIMIT 1`,
      [appId]
    );
    return rows[0]?.user_id || null;
  }

  static async getUserIdsByOdApplicationIds(appIds = []) {
    const ids = Array.from(new Set(appIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)));
    if (ids.length === 0) return [];
    const [rows] = await db.query(
      `SELECT DISTINCT v.user_id
       FROM od_applications app
       JOIN volunteers v ON v.id = app.volunteer_id
       WHERE app.id = ANY(?::int[])`,
      [ids]
    );
    return rows.map((r) => r.user_id);
  }
}

module.exports = NotificationModel;
