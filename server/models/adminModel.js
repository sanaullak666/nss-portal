const db = require('../config/database');

class AdminModel {
  static async findByUsernameOrEmail(identifier) {
    const clean = identifier.trim();
    const [rows] = await db.query(
      `SELECT *, name AS full_name FROM users
       WHERE role IN ('admin', 'coordinator')
         AND status = 'active'
         AND (username = ? OR LOWER(email) = LOWER(?))
       LIMIT 1`,
      [clean, clean]
    );
    return rows[0] || null;
  }

  static async findByEmail(email) {
    if (!email) return null;
    const clean = email.trim().toLowerCase();
    const [rows] = await db.query(
      `SELECT *, name AS full_name FROM users
       WHERE role IN ('admin', 'coordinator')
         AND status = 'active'
         AND LOWER(email) = ?
       LIMIT 1`,
      [clean]
    );
    return rows[0] || null;
  }

  static async updateLastLogin(id) {
    await db.query('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [id]);
  }

  static async create({ username, password_hash, full_name, email, role = 'admin', must_change_password = false }) {
    const query = `
      INSERT INTO users (username, password_hash, name, email, role, must_change_password)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await db.query(query, [
      username,
      password_hash,
      full_name,
      email.trim().toLowerCase(),
      role === 'superadmin' ? 'admin' : role,
      !!must_change_password
    ]);
    return result.insertId;
  }

  static async findById(id) {
    const [rows] = await db.query('SELECT *, name AS full_name FROM users WHERE id = ? LIMIT 1', [id]);
    return rows[0] || null;
  }

  static async saveOTP(adminId, email, otpCode, expiresAt) {
    try {
      await db.query('UPDATE admin_otps SET used = 1 WHERE email = ? AND used = 0', [email.trim().toLowerCase()]);
    } catch (e) {}

    const query = `
      INSERT INTO admin_otps (admin_id, email, otp_code, expires_at, used)
      VALUES (?, ?, ?, ?, 0)
    `;
    const [result] = await db.query(query, [adminId, email.trim().toLowerCase(), otpCode, expiresAt]);
    return result ? result.insertId : null;
  }

  static async verifyOTP(email, otpCode) {
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otpCode.trim();
    const [rows] = await db.query(
      `SELECT * FROM admin_otps 
       WHERE email = ? AND otp_code = ? AND used = 0 AND expires_at > CURRENT_TIMESTAMP 
       ORDER BY created_at DESC LIMIT 1`,
      [cleanEmail, cleanOtp]
    );
    return rows[0] || null;
  }

  static async markOTPUsed(otpId) {
    await db.query('UPDATE admin_otps SET used = 1 WHERE id = ?', [otpId]);
  }

  static async updatePassword(adminId, newPasswordHash) {
    const [result] = await db.query(
      'UPDATE users SET password_hash = ?, must_change_password = FALSE WHERE id = ?',
      [newPasswordHash, adminId]
    );
    return result.affectedRows > 0;
  }

  static async invalidateOtherSessions(currentSid, username) {
    if (!currentSid || !username) return;
    try {
      await db.query(
        "DELETE FROM session WHERE sid != ? AND ((sess::jsonb -> 'user' ->> 'username') = ? OR (sess::jsonb -> 'admin' ->> 'username') = ?)",
        [currentSid, String(username), String(username)]
      );
    } catch (err) {}
  }

  static async saveTrustedDevice(adminId, deviceToken, expiresAt) {
    const query = `
      INSERT INTO trusted_devices (admin_id, device_token, expires_at)
      VALUES (?, ?, ?)
    `;
    const [result] = await db.query(query, [adminId, deviceToken, expiresAt]);
    return result ? result.insertId : null;
  }

  static async isDeviceTrusted(adminId, deviceToken) {
    if (!deviceToken) return false;
    try {
      const [rows] = await db.query(
        `SELECT * FROM trusted_devices 
         WHERE admin_id = ? AND device_token = ? AND expires_at > CURRENT_TIMESTAMP 
         ORDER BY created_at DESC LIMIT 1`,
        [adminId, deviceToken]
      );
      return rows && rows.length > 0;
    } catch (e) {
      return false;
    }
  }

  static async revokeTrustedDevice(deviceToken) {
    if (!deviceToken) return;
    try {
      await db.query('DELETE FROM trusted_devices WHERE device_token = ?', [deviceToken]);
    } catch (e) {
      console.error('Error revoking trusted device token:', e);
    }
  }
}

module.exports = AdminModel;
