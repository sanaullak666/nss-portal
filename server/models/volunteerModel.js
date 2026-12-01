const db = require('../config/database');

class VolunteerModel {
  static async findByRegistrationId(registrationRowId) {
    const [rows] = await db.query('SELECT * FROM volunteers WHERE registration_id = ? LIMIT 1', [
      registrationRowId
    ]);
    return rows[0] || null;
  }

  static async findByUserId(userId) {
    const [rows] = await db.query(
      `SELECT v.*, u.name, u.email, u.status AS user_status, u.must_change_password,
              r.registration_id AS reg_code, r.univ_reg_no, r.course, r.contact_number,
              r.gender, r.blood_group, r.native_state, r.interested_in_media, r.media_roles,
              r.interested_in_leadership, r.extra_curricular_skills
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       WHERE v.user_id = ?
       LIMIT 1`,
      [userId]
    );
    return rows[0] || null;
  }

  static async findById(id) {
    const [rows] = await db.query(
      `SELECT v.*, u.name, u.email, r.registration_id AS reg_code, r.univ_reg_no
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       WHERE v.id = ?
       LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  }

  static async markCredentialsEmailSent(volunteerId, sent = true) {
    await db.query('UPDATE volunteers SET credentials_email_sent = ? WHERE id = ?', [
      !!sent,
      volunteerId
    ]);
  }
}

module.exports = VolunteerModel;
