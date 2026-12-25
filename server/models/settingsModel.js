const db = require('../config/database');

class SettingsModel {
  static async getSetting(key, defaultValue = null) {
    try {
      const [rows] = await db.query('SELECT value FROM portal_settings WHERE key = ? LIMIT 1', [key]);
      if (rows && rows.length > 0) {
        return rows[0].value;
      }
      return defaultValue;
    } catch (err) {
      console.error('Get setting DB error:', err.message);
      return defaultValue;
    }
  }

  static async setSetting(key, value) {
    const valStr = String(value);
    try {
      const [result] = await db.query(
        'UPDATE portal_settings SET value = ?, updated_at = CURRENT_TIMESTAMP WHERE key = ?',
        [valStr, key]
      );
      if (!result || result.affectedRows === 0) {
        await db.query('INSERT INTO portal_settings (key, value) VALUES (?, ?)', [key, valStr]);
      }
      return true;
    } catch (err) {
      console.error('Failed to set portal setting:', err.message);
      return false;
    }
  }

  static async isAcceptingRegistrations() {
    const val = await this.getSetting('accepting_registrations', 'true');
    return val === 'true' || val === '1' || val === true;
  }

  static async setAcceptingRegistrations(status) {
    const boolVal = status === true || status === 'true' || status === '1' || status === 1;
    return await this.setSetting('accepting_registrations', boolVal ? 'true' : 'false');
  }

  static getDefaultIstYear() {
    const yearStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric'
    }).format(new Date());
    return parseInt(yearStr, 10) || new Date().getFullYear();
  }

  static async getRegistrationStartYear() {
    const fallback = this.getDefaultIstYear();
    const raw = await this.getSetting('registration_start_year', String(fallback));
    const parsed = parseInt(String(raw || '').trim(), 10);
    if (!Number.isInteger(parsed) || parsed < 2020 || parsed > 2099) {
      return fallback;
    }
    return parsed;
  }

  static async setRegistrationStartYear(year) {
    const parsed = parseInt(String(year || '').trim(), 10);
    if (!Number.isInteger(parsed) || parsed < 2020 || parsed > 2099) {
      return false;
    }
    return await this.setSetting('registration_start_year', String(parsed));
  }
}

module.exports = SettingsModel;
