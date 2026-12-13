const db = require('../config/database');
const AuditModel = require('../models/auditModel');
const SettingsModel = require('../models/settingsModel');
const VolunteerModel = require('../models/volunteerModel');
const OdModel = require('../models/odModel');
const { UNITS } = require('../config/constants');
const {
  exportVolunteerHoursToExcel,
  exportUnitReportToExcel
} = require('../utils/excelExporter');
const { logAudit } = require('../utils/auditLogger');

async function buildAnalyticsPayload(scopedUnit = null) {
  const regWhere = scopedUnit ? 'WHERE unit_number = ?' : '';
  const regParams = scopedUnit ? [scopedUnit] : [];

  const [regCounts] = await db.query(
    `SELECT
       COUNT(*)::int AS total_registrations,
       COUNT(*) FILTER (WHERE DATE(created_at) = CURRENT_DATE)::int AS today_registrations,
       COUNT(*) FILTER (WHERE status = 'Active')::int AS active_count,
       COUNT(*) FILTER (WHERE status = 'Selected')::int AS selected_count,
       COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected_count
     FROM registrations ${regWhere}`,
    regParams
  );

  const [regPerUnitRows] = await db.query(
    `SELECT unit_number, COUNT(*)::int AS count
     FROM registrations
     ${regWhere}
     GROUP BY unit_number
     ORDER BY unit_number ASC`,
    regParams
  );

  const volWhere = scopedUnit ? 'WHERE v.unit_number = ?' : '';
  const volParams = scopedUnit ? [scopedUnit] : [];

  const [volSummary] = await db.query(
    `SELECT
       COUNT(*)::int AS total_volunteers,
       COALESCE(SUM(v.total_hours), 0)::numeric(10,2) AS total_hours
     FROM volunteers v ${volWhere}`,
    volParams
  );

  const [hoursPerUnitRows] = await db.query(
    `SELECT v.unit_number,
            COUNT(*)::int AS volunteers,
            COALESCE(SUM(v.total_hours), 0)::numeric(10,2) AS hours
     FROM volunteers v
     ${volWhere}
     GROUP BY v.unit_number
     ORDER BY v.unit_number ASC`,
    volParams
  );

  const evWhere = scopedUnit ? 'WHERE (unit_number = ? OR unit_number IS NULL)' : '';
  const evParams = scopedUnit ? [scopedUnit] : [];

  const [evSummary] = await db.query(
    `SELECT COUNT(*)::int AS total_events FROM events ${evWhere}`,
    evParams
  );

  const [eventsPerMonthRows] = await db.query(
    `SELECT TO_CHAR(event_date, 'YYYY-MM') AS month, COUNT(*)::int AS count
     FROM events
     ${evWhere}
     GROUP BY TO_CHAR(event_date, 'YYYY-MM')
     ORDER BY month ASC
     LIMIT 12`,
    evParams
  );

  const [topVolunteers] = await db.query(
    `SELECT v.id, v.unit_number, v.department, v.total_hours, v.status,
            u.name, r.registration_id AS reg_code
     FROM volunteers v
     JOIN users u ON u.id = v.user_id
     JOIN registrations r ON r.id = v.registration_id
     ${volWhere}
     ORDER BY v.total_hours DESC, u.name ASC
     LIMIT 10`,
    volParams
  );

  const [certCountRows] = await db.query(
    `SELECT COUNT(*)::int AS count
     FROM certificates c
     JOIN volunteers v ON v.id = c.volunteer_id
     ${volWhere}`,
    volParams
  );

  const rc = regCounts[0] || {};
  const vs = volSummary[0] || {};

  return {
    stats: {
      totalRegistrations: rc.total_registrations || 0,
      todayRegistrations: rc.today_registrations || 0,
      totalVolunteers: vs.total_volunteers || 0,
      totalHours: parseFloat(vs.total_hours || 0),
      totalEvents: evSummary[0]?.total_events || 0,
      totalCertificates: certCountRows[0]?.count || 0
    },
    registrationsPerUnit: regPerUnitRows,
    selectedVsRejected: [
      { name: 'Active', value: rc.active_count || 0 },
      { name: 'Selected', value: rc.selected_count || 0 },
      { name: 'Rejected', value: rc.rejected_count || 0 }
    ],
    hoursPerUnit: hoursPerUnitRows.map((r) => ({
      unit_number: r.unit_number,
      volunteers: r.volunteers,
      hours: parseFloat(r.hours || 0)
    })),
    eventsPerMonth: eventsPerMonthRows,
    topVolunteers: topVolunteers.map((v) => ({
      ...v,
      total_hours: parseFloat(v.total_hours || 0)
    }))
  };
}

exports.getAdminDashboard = async (req, res) => {
  try {
    const analytics = await buildAnalyticsPayload(null);
    const recentAuditLogs = await AuditModel.getRecentLogs(15);
    const acceptingRegistrations = await SettingsModel.isAcceptingRegistrations();
    const requiredHours = parseFloat(await SettingsModel.getSetting('required_hours', '120')) || 120;
    const odSummary = await OdModel.getAdminSummaryStats();

    return res.json({
      success: true,
      ...analytics,
      recentAuditLogs,
      acceptingRegistrations,
      requiredHours,
      odSummary
    });
  } catch (err) {
    console.error('Admin Dashboard Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load admin analytics.' });
  }
};

exports.getCoordinatorDashboard = async (req, res) => {
  try {
    const analytics = await buildAnalyticsPayload(req.scopedUnit);
    const acceptingRegistrations = await SettingsModel.isAcceptingRegistrations();
    const requiredHours = parseFloat(await SettingsModel.getSetting('required_hours', '120')) || 120;

    return res.json({
      success: true,
      unit: req.scopedUnit,
      ...analytics,
      acceptingRegistrations,
      requiredHours
    });
  } catch (err) {
    console.error('Coordinator Dashboard Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load coordinator analytics.' });
  }
};

exports.getVolunteerDashboard = async (req, res) => {
  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    const requiredHours = parseFloat(await SettingsModel.getSetting('required_hours', '120')) || 120;

    const [attendanceHistory] = await db.query(
      `SELECT a.id, a.checkin_time, a.method, a.verified,
              e.title, e.event_date, e.venue, e.hours_credit
       FROM attendance a
       JOIN events e ON e.id = a.event_id
       WHERE a.volunteer_id = ?
       ORDER BY a.checkin_time DESC
       LIMIT 10`,
      [volunteer.id]
    );

    const [upcomingEvents] = await db.query(
      `SELECT e.id, e.title, e.event_date, e.start_time, e.end_time, e.venue, e.hours_credit, e.unit_number, e.status,
              s.status AS signup_status
       FROM events e
       LEFT JOIN event_signups s ON s.event_id = e.id AND s.volunteer_id = ?
       WHERE e.status IN ('open', 'live')
         AND e.event_date >= CURRENT_DATE
         AND (e.unit_number IS NULL OR e.unit_number = ?)
       ORDER BY e.event_date ASC, e.start_time ASC
       LIMIT 6`,
      [volunteer.id, volunteer.unit_number]
    );

    const [certificates] = await db.query(
      `SELECT c.*, e.title AS event_title
       FROM certificates c
       LEFT JOIN events e ON e.id = c.event_id
       WHERE c.volunteer_id = ?
       ORDER BY c.issued_on DESC, c.id DESC`,
      [volunteer.id]
    );

    const [announcements] = await db.query(
      `SELECT a.id, a.title, a.body, a.unit_number, a.created_at, u.name AS author_name
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       WHERE a.unit_number IS NULL OR a.unit_number = ?
       ORDER BY a.created_at DESC
       LIMIT 10`,
      [volunteer.unit_number]
    );

    const odSummary = await OdModel.listVolunteerOpportunities(volunteer.id, volunteer.unit_number);

    return res.json({
      success: true,
      volunteer: {
        id: volunteer.id,
        name: volunteer.name,
        email: volunteer.email,
        reg_code: volunteer.reg_code,
        unit_number: volunteer.unit_number,
        department: volunteer.department,
        year_of_study: volunteer.year_of_study,
        total_hours: parseFloat(volunteer.total_hours || 0),
        status: volunteer.status
      },
      requiredHours,
      attendanceHistory,
      upcomingEvents,
      certificates,
      announcements,
      odSummary
    });
  } catch (err) {
    console.error('Volunteer Dashboard Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load volunteer dashboard.' });
  }
};

exports.exportVolunteerHours = async (req, res) => {
  try {
    const unit = req.scopedUnit || req.query.unit || null;
    const whereSql = unit ? 'WHERE v.unit_number = ?' : '';
    const params = unit ? [unit] : [];

    const [rows] = await db.query(
      `SELECT r.registration_id AS reg_code, r.univ_reg_no, u.name, u.email,
              v.unit_number, v.department, v.year_of_study, v.total_hours, v.status,
              (SELECT COUNT(*)::int FROM attendance a WHERE a.volunteer_id = v.id AND a.verified = TRUE) AS events_attended
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       ${whereSql}
       ORDER BY v.unit_number ASC, v.total_hours DESC, u.name ASC`,
      params
    );

    await exportVolunteerHoursToExcel(rows, res, unit);
    try {
      await logAudit(
        'EXPORT_VOLUNTEER_HOURS',
        req.user.username || req.user.email,
        `Exported volunteer hours Excel${unit ? ` (${unit})` : ''}`
      );
    } catch (e) {}
  } catch (err) {
    console.error('Export Volunteer Hours Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to export volunteer hours.' });
  }
};

exports.exportUnitReport = async (req, res) => {
  try {
    const unit = req.scopedUnit || req.query.unit || null;
    const targetUnits = unit ? [unit] : UNITS;

    const summaryRows = [];
    for (const u of targetUnits) {
      const [rStats] = await db.query(
        "SELECT COUNT(*) FILTER (WHERE status = 'Active')::int AS active_regs FROM registrations WHERE unit_number = ?",
        [u]
      );
      const [vStats] = await db.query(
        'SELECT COUNT(*)::int AS selected_vols, COALESCE(SUM(total_hours), 0)::numeric(10,2) AS total_hours FROM volunteers WHERE unit_number = ?',
        [u]
      );
      const [eStats] = await db.query(
        'SELECT COUNT(*)::int AS events_count FROM events WHERE unit_number = ? OR unit_number IS NULL',
        [u]
      );

      summaryRows.push({
        unit_number: u,
        active_regs: rStats[0]?.active_regs || 0,
        selected_vols: vStats[0]?.selected_vols || 0,
        total_hours: parseFloat(vStats[0]?.total_hours || 0),
        events_count: eStats[0]?.events_count || 0
      });
    }

    const whereSql = unit ? 'WHERE v.unit_number = ?' : '';
    const params = unit ? [unit] : [];
    const [volunteers] = await db.query(
      `SELECT r.registration_id AS reg_code, u.name, v.unit_number, v.department, v.total_hours, v.status
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       ${whereSql}
       ORDER BY v.unit_number ASC, v.total_hours DESC`,
      params
    );

    await exportUnitReportToExcel(summaryRows, volunteers, res, unit);
    try {
      await logAudit(
        'EXPORT_UNIT_REPORT',
        req.user.username || req.user.email,
        `Exported unit report Excel${unit ? ` (${unit})` : ''}`
      );
    } catch (e) {}
  } catch (err) {
    console.error('Export Unit Report Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to export unit report.' });
  }
};
