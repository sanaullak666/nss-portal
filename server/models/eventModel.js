const crypto = require('crypto');
const db = require('../config/database');
const {
  EVENT_STATUS_LABELS,
  computeEventScheduledStatus,
  formatIstParts
} = require('../utils/eventScheduleHelper');

function formatDateYMD(val) {
  if (!val) return '';
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

function sanitizeEvent(row, includeSecret = false) {
  if (!row) return null;
  const openParts = row.signup_opening_at
    ? formatIstParts(row.signup_opening_at)
    : { date: '', time: '', display: '' };
  const copy = {
    ...row,
    event_date: formatDateYMD(row.event_date),
    start_time: row.start_time ? String(row.start_time).slice(0, 5) : '',
    end_time: row.end_time ? String(row.end_time).slice(0, 5) : '',
    hours_credit: parseFloat(row.hours_credit),
    signup_opening_at: row.signup_opening_at || null,
    open_date: openParts.date,
    open_time: openParts.time,
    signup_opening_display: openParts.display,
    status_label: EVENT_STATUS_LABELS[row.status] || row.status,
    is_special: Boolean(row.is_special),
    geofence_enabled: Boolean(row.geofence_enabled),
    venue_lat:
      row.venue_lat !== null && row.venue_lat !== undefined ? Number(row.venue_lat) : null,
    venue_lng:
      row.venue_lng !== null && row.venue_lng !== undefined ? Number(row.venue_lng) : null,
    geofence_radius_m:
      row.geofence_radius_m !== null && row.geofence_radius_m !== undefined
        ? Number(row.geofence_radius_m)
        : 150
  };
  if (!includeSecret) {
    delete copy.qr_secret;
  }
  return copy;
}

class EventModel {
  static async syncScheduledStatuses(now = new Date()) {
    const [activeRows] = await db.query(
      `SELECT id, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date,
              start_time, end_time, signup_opening_at, status
       FROM events
       WHERE status IN ('scheduled', 'open', 'live')`
    );

    let updatedCount = 0;
    for (const row of activeRows) {
      const nextStatus = computeEventScheduledStatus(row, now);
      if (nextStatus && nextStatus !== row.status) {
        await db.query('UPDATE events SET status = ? WHERE id = ?', [nextStatus, row.id]);
        updatedCount++;
      }
    }
    if (updatedCount > 0) {
      const { cacheBumpVersion } = require('../config/redis');
      const { bumpSyncVersion } = require('../utils/syncState');
      await Promise.allSettled([
        cacheBumpVersion('events'),
        cacheBumpVersion('cal'),
        cacheBumpVersion('dash')
      ]);
      await bumpSyncVersion().catch(() => {});
    }
    return updatedCount;
  }

  static async create({
    title,
    description,
    event_date,
    start_time,
    end_time,
    venue,
    hours_credit,
    unit_number = null,
    signup_opening_at = null,
    status = 'draft',
    is_special = false,
    geofence_enabled = false,
    venue_lat = null,
    venue_lng = null,
    geofence_radius_m = 150,
    created_by
  }) {
    const qrSecret = crypto.randomBytes(32).toString('hex');
    const [result] = await db.query(
      `INSERT INTO events (title, description, event_date, start_time, end_time, venue, hours_credit, unit_number, signup_opening_at, qr_secret, status, is_special, geofence_enabled, venue_lat, venue_lng, geofence_radius_m, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title.trim(),
        description ? description.trim() : null,
        event_date,
        start_time,
        end_time,
        venue.trim(),
        hours_credit,
        unit_number || null,
        signup_opening_at || null,
        qrSecret,
        status,
        Boolean(is_special),
        Boolean(geofence_enabled),
        venue_lat !== null && venue_lat !== undefined ? venue_lat : null,
        venue_lng !== null && venue_lng !== undefined ? venue_lng : null,
        geofence_radius_m || 150,
        created_by
      ]
    );
    return result.insertId;
  }

  static async findById(id, { includeSecret = false, skipSync = false } = {}) {
    if (!skipSync) {
      await EventModel.syncScheduledStatuses();
    }
    const [rows] = await db.query(
      `SELECT e.*, u.name AS creator_name
       FROM events e
       LEFT JOIN users u ON u.id = e.created_by
       WHERE e.id = ? LIMIT 1`,
      [id]
    );
    return sanitizeEvent(rows[0] || null, includeSecret);
  }

  static async listForManager({ scopedUnit = null, status = '', unit = '' }) {
    await EventModel.syncScheduledStatuses();
    const where = [];
    const params = [];

    if (scopedUnit) {
      where.push('(e.unit_number = ? OR e.unit_number IS NULL)');
      params.push(scopedUnit);
    } else if (unit) {
      if (unit === 'ALL') {
        where.push('e.unit_number IS NULL');
      } else {
        where.push('e.unit_number = ?');
        params.push(unit);
      }
    }

    if (status) {
      where.push('e.status = ?');
      params.push(status);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [rows] = await db.query(
      `SELECT e.*, u.name AS creator_name,
              (SELECT COUNT(*)::int FROM event_signups s WHERE s.event_id = e.id) AS total_signups,
              (SELECT COUNT(*)::int FROM event_signups s WHERE s.event_id = e.id AND s.status = 'pending') AS pending_signups,
              (SELECT COUNT(*)::int FROM event_signups s WHERE s.event_id = e.id AND s.status = 'approved') AS approved_signups
       FROM events e
       LEFT JOIN users u ON u.id = e.created_by
       ${whereSql}
       ORDER BY e.event_date DESC, e.start_time DESC`,
      params
    );
    return rows.map((r) => sanitizeEvent(r, false));
  }

  static async update(id, data) {
    const nextStatus = data.status;
    const resetOpen = ['draft', 'scheduled'].includes(nextStatus);
    const resetLive = ['draft', 'scheduled', 'open'].includes(nextStatus);
    const [result] = await db.query(
      `UPDATE events
       SET title = ?, description = ?, event_date = ?, start_time = ?, end_time = ?,
           venue = ?, hours_credit = ?, unit_number = ?, signup_opening_at = ?, status = ?,
           is_special = ?, geofence_enabled = ?, venue_lat = ?, venue_lng = ?, geofence_radius_m = ?,
           open_notified_at = CASE WHEN ? THEN NULL ELSE open_notified_at END,
           live_notified_at = CASE WHEN ? THEN NULL ELSE live_notified_at END
       WHERE id = ?`,
      [
        data.title.trim(),
        data.description ? data.description.trim() : null,
        data.event_date,
        data.start_time,
        data.end_time,
        data.venue.trim(),
        data.hours_credit,
        data.unit_number || null,
        data.signup_opening_at || null,
        data.status,
        Boolean(data.is_special),
        Boolean(data.geofence_enabled),
        data.venue_lat !== null && data.venue_lat !== undefined ? data.venue_lat : null,
        data.venue_lng !== null && data.venue_lng !== undefined ? data.venue_lng : null,
        data.geofence_radius_m || 150,
        resetOpen,
        resetLive,
        id
      ]
    );
    return result.affectedRows > 0;
  }

  static async updateStatus(id, status, { resetOpenNotification = false, resetLiveNotification = false } = {}) {
    const [result] = await db.query(
      `UPDATE events
       SET status = ?,
           open_notified_at = CASE WHEN ? THEN NULL ELSE open_notified_at END,
           live_notified_at = CASE WHEN ? THEN NULL ELSE live_notified_at END
       WHERE id = ?`,
      [status, Boolean(resetOpenNotification), Boolean(resetLiveNotification), id]
    );
    return result.affectedRows > 0;
  }

  static async remove(id) {
    const [result] = await db.query('DELETE FROM events WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async listSignups(eventId) {
    const [rows] = await db.query(
      `SELECT s.id, s.event_id, s.volunteer_id, s.status, s.created_at,
              v.unit_number, v.department, v.year_of_study, v.total_hours,
              u.name AS volunteer_name, u.email AS volunteer_email,
              r.registration_id AS reg_code, r.univ_reg_no
       FROM event_signups s
       JOIN volunteers v ON v.id = s.volunteer_id
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       WHERE s.event_id = ?
       ORDER BY s.created_at ASC`,
      [eventId]
    );
    return rows;
  }

  static async updateSignupStatus(eventId, signupId, status) {
    const [result] = await db.query(
      'UPDATE event_signups SET status = ? WHERE id = ? AND event_id = ?',
      [status, signupId, eventId]
    );
    return result.affectedRows > 0;
  }

  static async bulkUpdateSignupStatus(eventId, signupIds, status) {
    if (!Array.isArray(signupIds) || signupIds.length === 0) return 0;
    const placeholders = signupIds.map(() => '?').join(',');
    const [result] = await db.query(
      `UPDATE event_signups SET status = ? WHERE event_id = ? AND id IN (${placeholders})`,
      [status, eventId, ...signupIds]
    );
    return result.affectedRows;
  }

  static async listForVolunteer(volunteer) {
    await EventModel.syncScheduledStatuses();
    const [rows] = await db.query(
      `SELECT e.id, e.title, e.description, e.event_date, e.start_time, e.end_time,
              e.venue, e.hours_credit, e.unit_number, e.signup_opening_at, e.status, e.created_at,
              e.geofence_enabled, e.venue_lat, e.venue_lng, e.geofence_radius_m,
              s.id AS signup_id, s.status AS signup_status, s.created_at AS signup_created_at,
              a.id AS attendance_id, a.verified AS attendance_verified
       FROM events e
       LEFT JOIN event_signups s ON s.event_id = e.id AND s.volunteer_id = ?
       LEFT JOIN attendance a ON a.event_id = e.id AND a.volunteer_id = ?
       WHERE e.status != 'draft'
         AND (e.unit_number IS NULL OR e.unit_number = ?)
       ORDER BY e.event_date DESC, e.start_time DESC, e.id DESC`,
      [volunteer.id, volunteer.id, volunteer.unit_number]
    );
    return rows.map((r) => sanitizeEvent(r, false));
  }

  static async findSignup(eventId, volunteerId) {
    const [rows] = await db.query(
      'SELECT * FROM event_signups WHERE event_id = ? AND volunteer_id = ? LIMIT 1',
      [eventId, volunteerId]
    );
    return rows[0] || null;
  }

  static async createSignup(eventId, volunteerId) {
    const [result] = await db.query(
      "INSERT INTO event_signups (event_id, volunteer_id, status) VALUES (?, ?, 'pending')",
      [eventId, volunteerId]
    );
    return result.insertId;
  }

  static async cancelSignup(eventId, volunteerId) {
    const [result] = await db.query(
      'DELETE FROM event_signups WHERE event_id = ? AND volunteer_id = ?',
      [eventId, volunteerId]
    );
    return result.affectedRows > 0;
  }
}

module.exports = EventModel;
