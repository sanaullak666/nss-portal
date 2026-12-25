const db = require('../config/database');
const EventModel = require('./eventModel');
const { UNITS } = require('../config/constants');
const { computeAttendanceReport } = require('../utils/attendanceReportHelper');

class AttendanceReportModel {
  static async fetchRawReportInputs({ scopedUnit = null, volunteerId = null } = {}) {
    await EventModel.syncScheduledStatuses();
    const volWhere = [];
    const volParams = [];
    if (scopedUnit) {
      volWhere.push('v.unit_number = ?');
      volParams.push(scopedUnit);
    }
    if (volunteerId) {
      volWhere.push('v.id = ?');
      volParams.push(Number(volunteerId));
    }
    const volWhereSql = volWhere.length ? `WHERE ${volWhere.join(' AND ')}` : '';

    const evWhere = scopedUnit ? 'WHERE (e.unit_number = ? OR e.unit_number IS NULL)' : '';
    const evParams = scopedUnit ? [scopedUnit] : [];

    const [[volunteers], [events], [attendanceRows], [signupRows]] = await Promise.all([
      db.query(
        `SELECT v.id, v.user_id, v.unit_number, v.department, v.year_of_study, v.total_hours, v.status,
                TO_CHAR((v.created_at AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD') AS enrolled_date_ymd,
                u.name, u.email, r.registration_id AS reg_code, r.univ_reg_no,
                lv.uid AS legacy_uid,
                lv.mandatory_attended AS legacy_mandatory_attended,
                lv.mandatory_conducted AS legacy_mandatory_conducted,
                lv.special_attended AS legacy_special_attended,
                lv.bonus_pct AS legacy_bonus_pct
         FROM volunteers v
         JOIN users u ON u.id = v.user_id
         JOIN registrations r ON r.id = v.registration_id
         LEFT JOIN legacy_volunteers lv ON lv.uid = r.registration_id
         ${volWhereSql}
         ORDER BY u.name ASC`,
        volParams
      ),
      db.query(
        `SELECT e.id, e.title, e.venue, e.start_time, e.end_time, e.hours_credit, e.unit_number, e.status,
                COALESCE(e.is_special, FALSE) AS is_special,
                TO_CHAR(e.event_date, 'YYYY-MM-DD') AS event_date_ymd
         FROM events e
         ${evWhere}
         ORDER BY e.event_date DESC, e.id DESC`,
        evParams
      ),
      db.query(
        `SELECT a.event_id, a.volunteer_id, a.method, a.verified, a.checkin_time
         FROM attendance a`
      ),
      db.query(
        `SELECT s.event_id, s.volunteer_id, s.status
         FROM event_signups s`
      )
    ]);

    return { volunteers, events, attendanceRows, signupRows };
  }

  static async buildReport(filters = {}, { includeHistory = false } = {}) {
    const raw = await AttendanceReportModel.fetchRawReportInputs({
      scopedUnit: filters.scopedUnit || null,
      volunteerId: filters.singleVolunteerScopeId || null
    });

    return computeAttendanceReport({
      ...raw,
      unitsList: UNITS,
      filters,
      includeHistory: includeHistory || Boolean(filters.volunteerId || filters.singleVolunteerScopeId)
    });
  }
}

module.exports = AttendanceReportModel;
