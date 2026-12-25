const db = require('../config/database');

class UserModel {
  static async findByIdentifier(identifier) {
    if (!identifier) return null;
    const clean = identifier.trim();
    const [rows] = await db.query(
      'SELECT * FROM users WHERE username = ? OR LOWER(email) = LOWER(?) LIMIT 1',
      [clean, clean]
    );
    return rows[0] || null;
  }

  static async findByEmail(email) {
    if (!email) return null;
    const clean = email.trim().toLowerCase();
    const [rows] = await db.query('SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1', [clean]);
    return rows[0] || null;
  }

  static async findById(id) {
    if (!id) return null;
    const [rows] = await db.query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
    return rows[0] || null;
  }

  static async create({
    name,
    email,
    username = null,
    position = null,
    password_hash,
    role,
    unit_number = null,
    status = 'active',
    must_change_password = true
  }) {
    const [result] = await db.query(
      `INSERT INTO users (name, email, username, position, password_hash, role, unit_number, status, must_change_password)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name.trim(),
        email.trim().toLowerCase(),
        username ? username.trim() : null,
        position ? String(position).trim() : null,
        password_hash,
        role,
        unit_number || null,
        status,
        !!must_change_password
      ]
    );
    return result.insertId;
  }

  static async updateLastLogin(id) {
    await db.query('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [id]);
  }

  static async updatePassword(id, passwordHash, clearMustChange = true) {
    const [result] = await db.query(
      'UPDATE users SET password_hash = ?, must_change_password = ? WHERE id = ?',
      [passwordHash, !clearMustChange, id]
    );
    return result.affectedRows > 0;
  }

  static async setTempPassword(id, passwordHash) {
    const [result] = await db.query(
      'UPDATE users SET password_hash = ?, must_change_password = TRUE WHERE id = ?',
      [passwordHash, id]
    );
    return result.affectedRows > 0;
  }

  static async listCoordinators() {
    const [rows] = await db.query(
      `SELECT id, name, email, username, position, role, unit_number, status, must_change_password, last_login, created_at
       FROM users
       WHERE role = 'coordinator'
       ORDER BY unit_number ASC, created_at DESC`
    );
    return rows;
  }

  static async updateStatus(id, status) {
    if (!['active', 'inactive'].includes(status)) return false;
    const [result] = await db.query('UPDATE users SET status = ? WHERE id = ?', [status, id]);
    return result.affectedRows > 0;
  }

  static async updateCoordinator(id, { name, email, username = null, position = null, unit_number, status }) {
    const [result] = await db.query(
      `UPDATE users
       SET name = ?, email = ?, username = ?, position = ?, unit_number = ?, status = ?
       WHERE id = ? AND role = 'coordinator'`,
      [
        name.trim(),
        email.trim().toLowerCase(),
        username ? username.trim() : null,
        position ? String(position).trim() : null,
        unit_number,
        status,
        id
      ]
    );
    return result.affectedRows > 0;
  }

  static async deleteCoordinator(id) {
    const [result] = await db.query(
      "DELETE FROM users WHERE id = ? AND role = 'coordinator'",
      [id]
    );
    return result.affectedRows > 0;
  }

  static async invalidateOtherSessions(currentSid, userId) {
    if (!currentSid || !userId) return;
    try {
      await db.query(
        "DELETE FROM session WHERE sid != ? AND (sess::jsonb -> 'user' ->> 'id') = ?",
        [currentSid, String(userId)]
      );
    } catch (err) {
      // Do not wipe unrelated sessions on error
    }
  }
}

module.exports = UserModel;
