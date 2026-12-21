const db = require('../config/database');
const EventModel = require('./eventModel');
const {
  STATUS_LABELS,
  computeWindowState,
  determineAttendanceEligibility,
  formatIstParts
} = require('../utils/odHelper');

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

function enrichWindow(row, now = new Date()) {
  if (!row) return null;
  const openParts = formatIstParts(row.opening_at);
  const closeParts = formatIstParts(row.closing_at);
  const effectiveStatus = computeWindowState(row, now);

  return {
    id: row.id,
    event_id: row.event_id,
    event_title: row.event_title,
    event_description: row.event_description || '',
    event_date: formatDateYMD(row.event_date),
    event_start_time: row.event_start_time ? String(row.event_start_time).slice(0, 5) : '',
    event_end_time: row.event_end_time ? String(row.event_end_time).slice(0, 5) : '',
    event_venue: row.event_venue,
    event_hours_credit: row.event_hours_credit != null ? parseFloat(row.event_hours_credit) : null,
    event_unit_number: row.event_unit_number || null,
    event_status: row.event_status,
    opening_at: row.opening_at,
    closing_at: row.closing_at,
    open_date: openParts.date,
    open_time: openParts.time,
    opening_display: openParts.display,
    close_date: closeParts.date,
    close_time: closeParts.time,
    closing_display: closeParts.display,
    instructions: row.instructions || '',
    stored_status: row.status,
    effective_status: effectiveStatus,
    status_label: STATUS_LABELS[effectiveStatus] || effectiveStatus,
    present_count: Number(row.present_count || 0),
    unverified_count: Number(row.unverified_count || 0),
    total_applications: Number(row.total_applications || 0),
    pending_applications: Number(row.pending_applications || 0),
    approved_applications: Number(row.approved_applications || 0),
    rejected_applications: Number(row.rejected_applications || 0),
    created_by: row.created_by,
    creator_name: row.creator_name || null,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

class OdModel {
  static async listSelectableEvents({ search = '' } = {}) {
    await EventModel.syncScheduledStatuses();
    const where = ["e.status <> 'cancelled'"];
    const params = [];

    if (search && search.trim()) {
      where.push('(e.title ILIKE ? OR e.venue ILIKE ? OR COALESCE(e.unit_number, \'\') ILIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    const [rows] = await db.query(
      `SELECT e.id, e.title, e.description, e.event_date, e.start_time, e.end_time,
              e.venue, e.hours_credit, e.unit_number, e.status,
              w.id AS od_window_id, w.status AS od_window_status,
              w.opening_at AS od_opening_at, w.closing_at AS od_closing_at,
              (SELECT COUNT(*)::int FROM attendance a WHERE a.event_id = e.id AND a.verified = TRUE) AS present_count,
              (SELECT COUNT(*)::int FROM attendance a WHERE a.event_id = e.id AND a.verified = FALSE) AS unverified_count,
              (SELECT COUNT(*)::int FROM event_signups s WHERE s.event_id = e.id AND s.status = 'approved') AS approved_signup_count
       FROM events e
       LEFT JOIN od_windows w ON w.event_id = e.id
       WHERE ${where.join(' AND ')}
       ORDER BY e.event_date DESC, e.start_time DESC, e.id DESC`,
      params
    );

    const now = new Date();
    return rows.map((r) => {
      const existingEffective = r.od_window_id
        ? computeWindowState(
            {
              status: r.od_window_status,
              opening_at: r.od_opening_at,
              closing_at: r.od_closing_at
            },
            now
          )
        : null;
      return {
        id: r.id,
        title: r.title,
        description: r.description || '',
        event_date: formatDateYMD(r.event_date),
        start_time: r.start_time ? String(r.start_time).slice(0, 5) : '',
        end_time: r.end_time ? String(r.end_time).slice(0, 5) : '',
        venue: r.venue,
        hours_credit: parseFloat(r.hours_credit),
        unit_number: r.unit_number || null,
        status: r.status,
        present_count: Number(r.present_count || 0),
        unverified_count: Number(r.unverified_count || 0),
        approved_signup_count: Number(r.approved_signup_count || 0),
        od_window_id: r.od_window_id || null,
        od_window_status: existingEffective
      };
    });
  }

  static async getEventEligibilityDetails(eventId) {
    const [evRows] = await db.query(
      `SELECT e.*, w.id AS od_window_id, w.status AS od_window_status,
              w.opening_at AS od_opening_at, w.closing_at AS od_closing_at,
              w.instructions AS od_instructions
       FROM events e
       LEFT JOIN od_windows w ON w.event_id = e.id
       WHERE e.id = ?
       LIMIT 1`,
      [eventId]
    );
    const ev = evRows[0];
    if (!ev) return null;

    const [roster] = await db.query(
      `SELECT v.id AS volunteer_id, v.unit_number, v.department,
              u.name AS volunteer_name, u.email AS volunteer_email,
              r.registration_id AS reg_code, r.univ_reg_no,
              s.status AS signup_status,
              a.id AS attendance_id, a.checkin_time, a.method, a.verified
       FROM (
         SELECT event_id, volunteer_id FROM attendance WHERE event_id = ?
         UNION
         SELECT event_id, volunteer_id FROM event_signups WHERE event_id = ?
       ) p
       JOIN volunteers v ON v.id = p.volunteer_id
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       LEFT JOIN event_signups s ON s.event_id = p.event_id AND s.volunteer_id = p.volunteer_id
       LEFT JOIN attendance a ON a.event_id = p.event_id AND a.volunteer_id = p.volunteer_id
       ORDER BY (a.verified = TRUE) DESC NULLS LAST, u.name ASC`,
      [ev.id, ev.id]
    );

    let presentCount = 0;
    let unverifiedCount = 0;
    let absentCount = 0;

    const records = roster.map((row) => {
      const elig = determineAttendanceEligibility(
        row.attendance_id ? { id: row.attendance_id, verified: row.verified } : null,
        row.signup_status ? { signup_status: row.signup_status } : null
      );
      if (elig.attendance_status === 'PRESENT') presentCount++;
      else if (elig.attendance_status === 'UNVERIFIED') unverifiedCount++;
      else absentCount++;

      return {
        volunteer_id: row.volunteer_id,
        volunteer_name: row.volunteer_name,
        volunteer_email: row.volunteer_email,
        reg_code: row.reg_code,
        univ_reg_no: row.univ_reg_no,
        unit_number: row.unit_number,
        department: row.department,
        signup_status: row.signup_status || null,
        attendance_id: row.attendance_id || null,
        checkin_time: row.checkin_time || null,
        method: row.method || null,
        verified: Boolean(row.verified),
        eligible: elig.eligible,
        attendance_status: elig.attendance_status,
        attendance_label: elig.attendance_label
      };
    });

    const existingWindow = ev.od_window_id
      ? {
          id: ev.od_window_id,
          effective_status: computeWindowState({
            status: ev.od_window_status,
            opening_at: ev.od_opening_at,
            closing_at: ev.od_closing_at
          }),
          opening_display: formatIstParts(ev.od_opening_at).display,
          closing_display: formatIstParts(ev.od_closing_at).display
        }
      : null;

    return {
      event: {
        id: ev.id,
        title: ev.title,
        description: ev.description || '',
        event_date: formatDateYMD(ev.event_date),
        start_time: ev.start_time ? String(ev.start_time).slice(0, 5) : '',
        end_time: ev.end_time ? String(ev.end_time).slice(0, 5) : '',
        venue: ev.venue,
        hours_credit: parseFloat(ev.hours_credit),
        unit_number: ev.unit_number || null,
        status: ev.status
      },
      existingWindow,
      summary: {
        totalTracked: records.length,
        presentCount,
        unverifiedCount,
        absentCount
      },
      attendanceRecords: records
    };
  }

  static async listAdminWindows() {
    const [rows] = await db.query(
      `SELECT w.*, e.title AS event_title, e.description AS event_description,
              e.event_date, e.start_time AS event_start_time, e.end_time AS event_end_time,
              e.venue AS event_venue, e.hours_credit AS event_hours_credit,
              e.unit_number AS event_unit_number, e.status AS event_status,
              u.name AS creator_name,
              (SELECT COUNT(*)::int FROM attendance a WHERE a.event_id = e.id AND a.verified = TRUE) AS present_count,
              (SELECT COUNT(*)::int FROM attendance a WHERE a.event_id = e.id AND a.verified = FALSE) AS unverified_count,
              (SELECT COUNT(*)::int FROM od_applications app WHERE app.od_window_id = w.id) AS total_applications,
              (SELECT COUNT(*)::int FROM od_applications app WHERE app.od_window_id = w.id AND app.status = 'pending') AS pending_applications,
              (SELECT COUNT(*)::int FROM od_applications app WHERE app.od_window_id = w.id AND app.status = 'approved') AS approved_applications,
              (SELECT COUNT(*)::int FROM od_applications app WHERE app.od_window_id = w.id AND app.status = 'rejected') AS rejected_applications
       FROM od_windows w
       JOIN events e ON e.id = w.event_id
       LEFT JOIN users u ON u.id = w.created_by
       ORDER BY e.event_date DESC, w.id DESC`
    );
    const now = new Date();
    return rows.map((r) => enrichWindow(r, now));
  }

  static async findWindowById(windowId) {
    const [rows] = await db.query(
      `SELECT w.*, e.title AS event_title, e.description AS event_description,
              e.event_date, e.start_time AS event_start_time, e.end_time AS event_end_time,
              e.venue AS event_venue, e.hours_credit AS event_hours_credit,
              e.unit_number AS event_unit_number, e.status AS event_status,
              u.name AS creator_name
       FROM od_windows w
       JOIN events e ON e.id = w.event_id
       LEFT JOIN users u ON u.id = w.created_by
       WHERE w.id = ?
       LIMIT 1`,
      [windowId]
    );
    return rows[0] ? enrichWindow(rows[0], new Date()) : null;
  }

  static async findWindowByEventId(eventId) {
    const [rows] = await db.query('SELECT * FROM od_windows WHERE event_id = ? LIMIT 1', [eventId]);
    return rows[0] || null;
  }

  static async createWindow({ eventId, openingAt, closingAt, instructions, status, createdBy }) {
    const [res] = await db.query(
      `INSERT INTO od_windows (event_id, opening_at, closing_at, instructions, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        eventId,
        openingAt.toISOString(),
        closingAt.toISOString(),
        instructions ? instructions.trim() : null,
        status,
        createdBy
      ]
    );
    return res.insertId;
  }

  static async updateWindow(windowId, { openingAt, closingAt, instructions, status, resetOpenNotification = false }) {
    await db.query(
      `UPDATE od_windows
       SET opening_at = ?, closing_at = ?, instructions = ?, status = ?,
           open_notified_at = CASE WHEN ? THEN NULL ELSE open_notified_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        openingAt.toISOString(),
        closingAt.toISOString(),
        instructions ? instructions.trim() : null,
        status,
        Boolean(resetOpenNotification),
        windowId
      ]
    );
  }

  static async updateWindowStatus(windowId, status, { resetOpenNotification = false } = {}) {
    await db.query(
      `UPDATE od_windows
       SET status = ?,
           open_notified_at = CASE WHEN ? THEN NULL ELSE open_notified_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, Boolean(resetOpenNotification), windowId]
    );
  }

  static async deleteWindow(windowId) {
    const [result] = await db.query('DELETE FROM od_windows WHERE id = ?', [windowId]);
    return result.affectedRows || 0;
  }

  static async findVolunteerEligibilityForWindow(eventId, windowId, volunteerId) {
    const [rows] = await db.query(
      `SELECT v.id AS volunteer_id, v.unit_number, u.name AS volunteer_name,
              a.id AS attendance_id, a.verified AS attendance_verified,
              app.id AS existing_application_id
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       LEFT JOIN attendance a ON a.event_id = ? AND a.volunteer_id = v.id
       LEFT JOIN od_applications app ON app.od_window_id = ? AND app.volunteer_id = v.id
       WHERE v.id = ?
       LIMIT 1`,
      [eventId, windowId, volunteerId]
    );
    return rows[0] || null;
  }

  static async createAdminApplication({
    windowId,
    eventId,
    volunteerId,
    attendanceId,
    reason,
    status,
    adminRemarks,
    decidedBy
  }) {
    const isDecided = status === 'approved' || status === 'rejected';
    const [res] = await db.query(
      `INSERT INTO od_applications (
         od_window_id, event_id, volunteer_id, attendance_id,
         reason, status, admin_remarks, decided_by, decided_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${isDecided ? 'CURRENT_TIMESTAMP' : 'NULL'})`,
      [
        windowId,
        eventId,
        volunteerId,
        attendanceId,
        reason ? reason.trim() : null,
        status,
        adminRemarks ? adminRemarks.trim() : null,
        isDecided ? decidedBy : null
      ]
    );
    return res.insertId;
  }

  static async listAdminApplications({ eventId = '', status = '', search = '' } = {}) {
    const where = [];
    const params = [];

    if (eventId) {
      where.push('app.event_id = ?');
      params.push(Number(eventId));
    }
    if (status) {
      where.push('app.status = ?');
      params.push(status);
    }
    if (search && search.trim()) {
      where.push(
        '(u.name ILIKE ? OR u.email ILIKE ? OR r.registration_id ILIKE ? OR r.univ_reg_no ILIKE ? OR v.department ILIKE ? OR e.title ILIKE ?)'
      );
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term, term, term);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [rows] = await db.query(
      `SELECT app.*, w.opening_at, w.closing_at, w.status AS window_status,
              e.title AS event_title, e.event_date, e.start_time AS event_start_time,
              e.end_time AS event_end_time, e.venue AS event_venue, e.unit_number AS event_unit_number,
              v.unit_number AS volunteer_unit, v.department,
              u.name AS volunteer_name, u.email AS volunteer_email,
              r.registration_id AS reg_code, r.univ_reg_no, r.course, r.year_of_study,
              a.verified AS attendance_verified, a.method AS attendance_method, a.checkin_time,
              decider.name AS decided_by_name, decider.email AS decided_by_email
       FROM od_applications app
       JOIN od_windows w ON w.id = app.od_window_id
       JOIN events e ON e.id = app.event_id
       JOIN volunteers v ON v.id = app.volunteer_id
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       LEFT JOIN attendance a ON a.id = app.attendance_id
       LEFT JOIN users decider ON decider.id = app.decided_by
       ${whereSql}
       ORDER BY e.event_date DESC, app.applied_at DESC, app.id DESC`,
      params
    );

    const now = new Date();
    return rows.map((row) => ({
      ...row,
      event_date: formatDateYMD(row.event_date),
      event_start_time: row.event_start_time ? String(row.event_start_time).slice(0, 5) : '',
      event_end_time: row.event_end_time ? String(row.event_end_time).slice(0, 5) : '',
      effective_window_status: computeWindowState(
        { status: row.window_status, opening_at: row.opening_at, closing_at: row.closing_at },
        now
      ),
      closing_display: formatIstParts(row.closing_at).display
    }));
  }

  static async findApplicationById(appId) {
    const [rows] = await db.query(
      `SELECT oa.*, e.title AS event_title
       FROM od_applications oa
       LEFT JOIN events e ON e.id = oa.event_id
       WHERE oa.id = ?
       LIMIT 1`,
      [appId]
    );
    return rows[0] || null;
  }

  static async decideApplication(appId, { status, adminRemarks, decidedBy }) {
    await db.query(
      `UPDATE od_applications
       SET status = ?, admin_remarks = ?, decided_by = ?, decided_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, adminRemarks ? adminRemarks.trim() : null, decidedBy, appId]
    );
  }

  static async decideApplicationsBulk(appIds, { status, adminRemarks, decidedBy }) {
    const [result] = await db.query(
      `UPDATE od_applications
       SET status = ?, admin_remarks = ?, decided_by = ?, decided_at = CURRENT_TIMESTAMP
       WHERE id = ANY(?::int[])`,
      [status, adminRemarks ? adminRemarks.trim() : null, decidedBy, appIds]
    );
    return result.affectedRows || 0;
  }

  static async updateApplication(appId, { status, reason, adminRemarks, decidedBy }) {
    const isDecided = status === 'approved' || status === 'rejected';
    await db.query(
      `UPDATE od_applications
       SET status = ?,
           reason = ?,
           admin_remarks = ?,
           decided_by = ?,
           decided_at = ${isDecided ? 'CURRENT_TIMESTAMP' : 'NULL'}
       WHERE id = ?`,
      [
        status,
        reason != null && String(reason).trim() ? String(reason).trim() : null,
        adminRemarks != null && String(adminRemarks).trim() ? String(adminRemarks).trim() : null,
        isDecided ? decidedBy : null,
        appId
      ]
    );
  }

  static async deleteApplication(appId) {
    const [result] = await db.query('DELETE FROM od_applications WHERE id = ?', [appId]);
    return result.affectedRows || 0;
  }

  static async deleteApplicationsBulk(appIds) {
    const [result] = await db.query(
      'DELETE FROM od_applications WHERE id = ANY(?::int[])',
      [appIds]
    );
    return result.affectedRows || 0;
  }

  static async listVolunteerOpportunities(volunteerId, volunteerUnit = null) {
    const [rows] = await db.query(
      `SELECT w.*, e.title AS event_title, e.description AS event_description,
              e.event_date, e.start_time AS event_start_time, e.end_time AS event_end_time,
              e.venue AS event_venue, e.hours_credit AS event_hours_credit,
              e.unit_number AS event_unit_number, e.status AS event_status,
              a.id AS attendance_id, a.verified AS attendance_verified, a.checkin_time, a.method AS attendance_method,
              app.id AS application_id, app.status AS application_status, app.reason AS application_reason,
              app.admin_remarks, app.decided_at, app.applied_at,
              decider.name AS decided_by_name
       FROM od_windows w
       JOIN events e ON e.id = w.event_id
       LEFT JOIN attendance a ON a.event_id = e.id AND a.volunteer_id = ?
       LEFT JOIN od_applications app ON app.od_window_id = w.id AND app.volunteer_id = ?
       LEFT JOIN users decider ON decider.id = app.decided_by
       WHERE w.status <> 'draft'
         AND (e.unit_number IS NULL OR e.unit_number = ?)
       ORDER BY e.event_date DESC, w.opening_at DESC`,
      [volunteerId, volunteerId, volunteerUnit || '']
    );

    const now = new Date();
    const eligibleOpenWindows = [];
    const myApplications = [];

    for (const row of rows) {
      const effectiveStatus = computeWindowState(row, now);
      const openParts = formatIstParts(row.opening_at);
      const closeParts = formatIstParts(row.closing_at);
      const isPresent = Boolean(row.attendance_id && row.attendance_verified === true);

      const hasApplied = Boolean(row.application_id);
      const baseEventItem = {
        window_id: row.id,
        event_id: row.event_id,
        event_title: row.event_title,
        event_description: row.event_description || '',
        event_date: formatDateYMD(row.event_date),
        event_start_time: row.event_start_time ? String(row.event_start_time).slice(0, 5) : '',
        event_end_time: row.event_end_time ? String(row.event_end_time).slice(0, 5) : '',
        event_venue: row.event_venue,
        event_hours_credit: parseFloat(row.event_hours_credit),
        event_unit_number: row.event_unit_number || null,
        instructions: row.instructions || '',
        opening_display: openParts.display,
        closing_display: closeParts.display,
        opening_at: row.opening_at,
        closing_at: row.closing_at,
        window_status: effectiveStatus,
        window_status_label: STATUS_LABELS[effectiveStatus] || effectiveStatus,
        attendance_status: isPresent ? 'PRESENT' : row.attendance_id ? 'UNVERIFIED' : 'ABSENT',
        eligible: isPresent
      };

      const application = hasApplied
        ? {
            id: row.application_id,
            status: row.application_status,
            reason: row.application_reason || '',
            admin_remarks: row.admin_remarks || '',
            decided_by_name: row.decided_by_name || null,
            decided_at: row.decided_at || null,
            applied_at: row.applied_at
          }
        : null;

      // Volunteer Section strictly displays open published windows where logged-in volunteer has PRESENT attendance
      if (effectiveStatus === 'open' && isPresent) {
        eligibleOpenWindows.push({
          ...baseEventItem,
          application
        });
      }

      // Preserve submitted applications across all window states (including after window closes!)
      if (application) {
        myApplications.push({
          ...baseEventItem,
          application
        });
      }
    }

    return {
      eligibleOpenWindows,
      myApplications
    };
  }

  static async getAdminSummaryStats() {
    const [winRows] = await db.query(
      'SELECT id, status, opening_at, closing_at FROM od_windows'
    );
    const now = new Date();
    let openWindows = 0;
    let scheduledWindows = 0;
    for (const w of winRows) {
      const eff = computeWindowState(w, now);
      if (eff === 'open') openWindows++;
      else if (eff === 'scheduled') scheduledWindows++;
    }
    const [appRows] = await db.query(
      `SELECT COUNT(*)::int AS total_applications,
              COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_applications,
              COUNT(*) FILTER (WHERE status = 'approved')::int AS approved_applications,
              COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected_applications
       FROM od_applications`
    );
    const ac = appRows[0] || {};
    return {
      totalWindows: winRows.length,
      openWindows,
      scheduledWindows,
      totalApplications: ac.total_applications || 0,
      pendingApplications: ac.pending_applications || 0,
      approvedApplications: ac.approved_applications || 0,
      rejectedApplications: ac.rejected_applications || 0
    };
  }
}

module.exports = OdModel;
