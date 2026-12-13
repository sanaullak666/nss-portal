const db = require('../config/database');
const AttendanceReportModel = require('../models/attendanceReportModel');
const SettingsModel = require('../models/settingsModel');
const OdModel = require('../models/odModel');
const { UNITS } = require('../config/constants');
const { computePercentage } = require('../utils/attendanceReportHelper');

const TOOL_DECLARATIONS = [
  {
    name: 'get_attendance_intelligence',
    description:
      'Retrieve percentage-based NSS attendance analytics (overall %, unit-wise comparison, academic-year summary, volunteers below a threshold, unfinalized events, and declining attendance trends). Uses finalized eligible event counts, NEVER credit hours.',
    parameters: {
      type: 'OBJECT',
      properties: {
        academicYear: {
          type: 'STRING',
          description: 'Optional Academic Year formatted YYYY-YY such as 2026-27 or 2025-26'
        },
        unit: {
          type: 'STRING',
          description: 'Optional NSS Unit filter: UNIT 1, UNIT 2, UNIT 5, or UNIT 6'
        },
        belowPercentage: {
          type: 'NUMBER',
          description: 'Optional percentage threshold (e.g. 50 or 75) to list volunteers strictly below this attendance %'
        },
        includeDeclining: {
          type: 'BOOLEAN',
          description: 'Set true when asked about volunteers whose attendance declined across recent events'
        },
        startDate: { type: 'STRING', description: 'Optional YYYY-MM-DD start date' },
        endDate: { type: 'STRING', description: 'Optional YYYY-MM-DD end date' }
      }
    }
  },
  {
    name: 'get_volunteer_intelligence',
    description:
      'Retrieve volunteer registration counts (Active, Selected, Rejected), active volunteers by unit and department, and engagement/inactivity alerts.',
    parameters: {
      type: 'OBJECT',
      properties: {
        unit: { type: 'STRING', description: 'Optional NSS Unit filter: UNIT 1, UNIT 2, UNIT 5, or UNIT 6' },
        department: { type: 'STRING', description: 'Optional department name fragment' },
        focus: {
          type: 'STRING',
          description: 'Optional focus: overview, inactive_recent, or by_department'
        }
      }
    }
  },
  {
    name: 'get_event_intelligence',
    description:
      'Retrieve NSS event counts by status (open, live, closed, cancelled), upcoming events, event-wise attendance percentages, low participation events, and events with pending/unfinalized attendance.',
    parameters: {
      type: 'OBJECT',
      properties: {
        unit: { type: 'STRING', description: 'Optional NSS Unit filter: UNIT 1, UNIT 2, UNIT 5, or UNIT 6' },
        academicYear: { type: 'STRING', description: 'Optional YYYY-YY Academic Year filter' },
        status: { type: 'STRING', description: 'Optional status filter: open, live, closed, cancelled, or unfinalized' }
      }
    }
  },
  {
    name: 'get_od_intelligence',
    description:
      'Retrieve On-Duty (OD) application window counts, pending/approved/rejected application totals, unit-wise & event-wise OD summaries, and requests awaiting admin review.',
    parameters: {
      type: 'OBJECT',
      properties: {
        unit: { type: 'STRING', description: 'Optional NSS Unit filter' },
        status: { type: 'STRING', description: 'Optional OD application status: pending, approved, or rejected' }
      }
    }
  },
  {
    name: 'get_certificate_intelligence',
    description:
      'Retrieve NSS certificate issuance statistics (event vs completion certificates), configured required_hours threshold, volunteers eligible for completion certificates, and volunteers not yet meeting requirements.',
    parameters: {
      type: 'OBJECT',
      properties: {
        unit: { type: 'STRING', description: 'Optional NSS Unit filter' }
      }
    }
  },
  {
    name: 'build_structured_report',
    description:
      'Build a structured numeric NSS activity report (annual, monthly, unit, attendance, volunteer_participation, od, or certificate) grounded in live database records.',
    parameters: {
      type: 'OBJECT',
      properties: {
        reportType: {
          type: 'STRING',
          description: 'One of: annual, monthly, unit, attendance, volunteer_participation, od, certificate'
        },
        academicYear: { type: 'STRING', description: 'Optional Academic Year YYYY-YY' },
        unit: { type: 'STRING', description: 'Optional NSS Unit filter' },
        startDate: { type: 'STRING', description: 'Optional YYYY-MM-DD start date' },
        endDate: { type: 'STRING', description: 'Optional YYYY-MM-DD end date' }
      }
    }
  }
];

function sanitizeUnit(unit) {
  const clean = String(unit || '').trim().toUpperCase();
  return UNITS.includes(clean) ? clean : '';
}

async function getAttendanceIntelligence(args = {}) {
  const academicYear = /^\d{4}-\d{2}$/.test(String(args.academicYear || ''))
    ? String(args.academicYear)
    : '';
  const unit = sanitizeUnit(args.unit);
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(args.startDate || '')) ? args.startDate : '';
  const endDate = /^\d{4}-\d{2}-\d{2}$/.test(String(args.endDate || '')) ? args.endDate : '';
  const threshold = Number(args.belowPercentage);
  const hasThreshold = Number.isFinite(threshold) && threshold > 0 && threshold <= 100;

  const report = await AttendanceReportModel.buildReport(
    {
      unit,
      academicYear,
      startDate,
      endDate
    },
    { includeHistory: Boolean(args.includeDeclining) }
  );

  const lowAttendanceVolunteers = hasThreshold
    ? report.volunteerReports
        .filter((v) => v.hasAttendanceData && v.attendancePercentage < threshold)
        .slice(0, 30)
        .map((v) => ({
          name: v.name,
          reg_code: v.reg_code,
          unit: v.unit_number,
          attended: v.attendedEvents,
          total_events: v.totalEvents,
          missed: v.missedEvents,
          attendance_pct: v.attendancePercentage
        }))
    : [];

  let decliningVolunteers = [];
  if (args.includeDeclining) {
    for (const v of report.volunteerReports) {
      const finalizedChron = (v.history || [])
        .filter((h) => h.attendanceStatus === 'present' || h.attendanceStatus === 'absent')
        .reverse();
      if (finalizedChron.length < 2) continue;
      const mid = Math.floor(finalizedChron.length / 2);
      const early = finalizedChron.slice(0, mid);
      const recent = finalizedChron.slice(mid);
      const earlyPct = computePercentage(
        early.filter((x) => x.attendanceStatus === 'present').length,
        early.length
      );
      const recentPct = computePercentage(
        recent.filter((x) => x.attendanceStatus === 'present').length,
        recent.length
      );
      if (earlyPct != null && recentPct != null && recentPct < earlyPct) {
        decliningVolunteers.push({
          name: v.name,
          reg_code: v.reg_code,
          unit: v.unit_number,
          early_pct: earlyPct,
          recent_pct: recentPct,
          overall_pct: v.attendancePercentage
        });
      }
    }
    decliningVolunteers = decliningVolunteers.slice(0, 25);
  }

  const unfinalizedEvents = report.eventReports
    .filter((e) => !e.isFinalized || e.notMarkedCount > 0)
    .slice(0, 20)
    .map((e) => ({
      title: e.title,
      event_date: e.event_date,
      unit: e.unit_number || 'ALL UNITS',
      status: e.status,
      eligible: e.expectedVolunteers,
      present: e.presentCount,
      not_marked: e.notMarkedCount
    }));

  const kpis = [
    {
      label: 'Overall Attendance',
      value: report.summary.hasAttendanceData ? `${report.summary.overallAttendancePercentage}%` : 'No data',
      tone:
        !report.summary.hasAttendanceData
          ? 'neutral'
          : report.summary.overallAttendancePercentage >= 75
          ? 'emerald'
          : report.summary.overallAttendancePercentage >= 50
          ? 'amber'
          : 'red'
    },
    { label: 'Events Conducted', value: String(report.summary.totalEventsConducted), tone: 'navy' },
    { label: 'Attended Instances', value: String(report.summary.totalAttendedInstances), tone: 'emerald' },
    { label: 'Missed Instances', value: String(report.summary.totalMissedInstances), tone: 'red' }
  ];

  let table = {
    title: 'Unit-Wise Attendance Summary',
    columns: ['NSS Unit', 'Volunteers', 'Conducted Events', 'Attended', 'Missed', 'Attendance %'],
    rows: report.unitComparisons.map((u) => [
      u.unit_number,
      u.volunteers,
      u.conductedEvents,
      u.attendedInstances,
      u.missedInstances,
      u.hasAttendanceData ? `${u.attendancePercentage}%` : 'No data'
    ])
  };

  if (hasThreshold) {
    table = {
      title: `Volunteers Below ${threshold}% Attendance (${lowAttendanceVolunteers.length})`,
      columns: ['Volunteer', 'Reg ID', 'Unit', 'Attended / Total', 'Missed', 'Attendance %'],
      rows: lowAttendanceVolunteers.map((v) => [
        v.name,
        v.reg_code,
        v.unit,
        `${v.attended} / ${v.total_events}`,
        v.missed,
        `${v.attendance_pct}%`
      ])
    };
  } else if (args.includeDeclining && decliningVolunteers.length > 0) {
    table = {
      title: `Volunteers with Declining Attendance (${decliningVolunteers.length})`,
      columns: ['Volunteer', 'Reg ID', 'Unit', 'Earlier %', 'Recent %', 'Overall %'],
      rows: decliningVolunteers.map((v) => [
        v.name,
        v.reg_code,
        v.unit,
        `${v.early_pct}%`,
        `${v.recent_pct}%`,
        `${v.overall_pct}%`
      ])
    };
  }

  const chart =
    report.unitComparisons.length > 0
      ? {
          type: 'bar',
          title: 'Unit-Wise Attendance %',
          xKey: 'unit_number',
          yKey: 'attendancePercentage',
          data: report.unitComparisons.map((u) => ({
            unit_number: u.unit_number,
            attendancePercentage: u.attendancePercentage
          }))
        }
      : null;

  return {
    toolData: {
      filtersApplied: { academicYear: academicYear || 'All', unit: unit || 'All', startDate, endDate },
      summary: report.summary,
      unitComparisons: report.unitComparisons,
      academicYearBreakdown: report.academicYearBreakdown,
      lowAttendanceVolunteers,
      decliningVolunteers,
      unfinalizedEventsCount: unfinalizedEvents.length,
      unfinalizedEvents
    },
    uiBlock: { kpis, table, chart }
  };
}

async function getVolunteerIntelligence(args = {}) {
  const unit = sanitizeUnit(args.unit);
  const regWhere = unit ? 'WHERE unit_number = ?' : '';
  const regParams = unit ? [unit] : [];

  const [regCounts] = await db.query(
    `SELECT COUNT(*)::int AS total_registrations,
            COUNT(*) FILTER (WHERE status = 'Active')::int AS pending_active,
            COUNT(*) FILTER (WHERE status = 'Selected')::int AS selected,
            COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected
     FROM registrations ${regWhere}`,
    regParams
  );

  const volWhere = unit ? 'WHERE v.unit_number = ?' : '';
  const [unitBreakdown] = await db.query(
    `SELECT v.unit_number,
            COUNT(*) FILTER (WHERE v.status = 'active')::int AS active_volunteers,
            COUNT(*)::int AS total_volunteers
     FROM volunteers v
     ${volWhere}
     GROUP BY v.unit_number
     ORDER BY v.unit_number ASC`,
    regParams
  );

  const deptWhereParts = ["v.status = 'active'"];
  const deptParams = [];
  if (unit) {
    deptWhereParts.push('v.unit_number = ?');
    deptParams.push(unit);
  }
  if (args.department) {
    deptWhereParts.push('v.department ILIKE ?');
    deptParams.push(`%${String(args.department).trim()}%`);
  }

  const [deptBreakdown] = await db.query(
    `SELECT v.department, COUNT(*)::int AS volunteers
     FROM volunteers v
     WHERE ${deptWhereParts.join(' AND ')}
     GROUP BY v.department
     ORDER BY volunteers DESC, v.department ASC
     LIMIT 12`,
    deptParams
  );

  const attReport = await AttendanceReportModel.buildReport({ unit }, { includeHistory: true });
  const recentMissingVolunteers = attReport.volunteerReports
    .map((v) => {
      const finalizedHistory = (v.history || []).filter(
        (h) => h.attendanceStatus === 'present' || h.attendanceStatus === 'absent'
      );
      const recentSlice = finalizedHistory.slice(0, 3);
      const recentAbsent = recentSlice.filter((h) => h.attendanceStatus === 'absent').length;
      return {
        name: v.name,
        reg_code: v.reg_code,
        unit: v.unit_number,
        department: v.department,
        recent_checked: recentSlice.length,
        recent_missed: recentAbsent,
        overall_pct: v.hasAttendanceData ? v.attendancePercentage : null
      };
    })
    .filter((x) => x.recent_checked > 0 && x.recent_missed === x.recent_checked)
    .slice(0, 20);

  const rc = regCounts[0] || {};
  const totalActiveVols = unitBreakdown.reduce((s, r) => s + r.active_volunteers, 0);

  const kpis = [
    { label: 'Total Registrations', value: String(rc.total_registrations || 0), tone: 'navy' },
    { label: 'Selected Volunteers', value: String(rc.selected || 0), tone: 'emerald' },
    { label: 'Pending Review', value: String(rc.pending_active || 0), tone: 'amber' },
    { label: 'Active Roster', value: String(totalActiveVols), tone: 'navy' }
  ];

  const table =
    args.focus === 'inactive_recent'
      ? {
          title: `Active Volunteers Missing Recent Finalized Events (${recentMissingVolunteers.length})`,
          columns: ['Volunteer', 'Reg ID', 'Unit', 'Department', 'Recent Missed', 'Overall %'],
          rows: recentMissingVolunteers.map((v) => [
            v.name,
            v.reg_code,
            v.unit,
            v.department,
            `${v.recent_missed}/${v.recent_checked}`,
            v.overall_pct != null ? `${v.overall_pct}%` : 'No data'
          ])
        }
      : args.focus === 'by_department'
      ? {
          title: 'Active Volunteers by Department (Top 12)',
          columns: ['Department', 'Active Volunteers'],
          rows: deptBreakdown.map((d) => [d.department, d.volunteers])
        }
      : {
          title: 'Volunteer Distribution by NSS Unit',
          columns: ['NSS Unit', 'Active Volunteers', 'Total Enrolled'],
          rows: unitBreakdown.map((u) => [u.unit_number, u.active_volunteers, u.total_volunteers])
        };

  return {
    toolData: {
      unitFilter: unit || 'All',
      registrations: rc,
      unitBreakdown,
      topDepartments: deptBreakdown,
      recentMissingVolunteers
    },
    uiBlock: { kpis, table, chart: null }
  };
}

async function getEventIntelligence(args = {}) {
  const unit = sanitizeUnit(args.unit);
  const academicYear = /^\d{4}-\d{2}$/.test(String(args.academicYear || ''))
    ? String(args.academicYear)
    : '';
  const where = unit ? 'WHERE (e.unit_number = ? OR e.unit_number IS NULL)' : '';
  const params = unit ? [unit] : [];

  const [statusRows] = await db.query(
    `SELECT COUNT(*)::int AS total_events,
            COUNT(*) FILTER (WHERE e.status = 'open')::int AS open_events,
            COUNT(*) FILTER (WHERE e.status = 'live')::int AS live_events,
            COUNT(*) FILTER (WHERE e.status = 'closed')::int AS closed_events,
            COUNT(*) FILTER (WHERE e.status = 'cancelled')::int AS cancelled_events,
            COUNT(*) FILTER (WHERE e.status = 'draft')::int AS draft_events
     FROM events e ${where}`,
    params
  );

  const [upcomingRows] = await db.query(
    `SELECT e.id, e.title, TO_CHAR(e.event_date, 'YYYY-MM-DD') AS event_date,
            e.venue, COALESCE(e.unit_number, 'ALL UNITS') AS unit_number, e.status
     FROM events e
     ${where ? `${where} AND` : 'WHERE'} e.event_date >= CURRENT_DATE AND e.status IN ('open', 'live')
     ORDER BY e.event_date ASC
     LIMIT 10`,
    params
  );

  const report = await AttendanceReportModel.buildReport({ unit, academicYear });
  const unfinalized = report.eventReports
    .filter((e) => !e.isFinalized || e.notMarkedCount > 0)
    .slice(0, 20);

  const sr = statusRows[0] || {};
  const kpis = [
    { label: 'Total Events', value: String(sr.total_events || 0), tone: 'navy' },
    { label: 'Conducted (Closed)', value: String(sr.closed_events || 0), tone: 'emerald' },
    { label: 'Open / Live', value: String((sr.open_events || 0) + (sr.live_events || 0)), tone: 'amber' },
    { label: 'Cancelled', value: String(sr.cancelled_events || 0), tone: 'red' }
  ];

  const rowsToShow =
    args.status === 'unfinalized'
      ? unfinalized
      : report.eventReports.slice(0, 15);

  const table = {
    title:
      args.status === 'unfinalized'
        ? `Events with Unfinalized / Unmarked Attendance (${unfinalized.length})`
        : 'Recent Event Participation & Attendance Summary',
    columns: ['Event', 'Date', 'Unit', 'Status', 'Present / Finalized', 'Unmarked', 'Attendance %'],
    rows: rowsToShow.map((e) => [
      e.title,
      e.event_date,
      e.unit_number || 'ALL UNITS',
      e.status,
      `${e.presentCount} / ${e.finalizedCount}`,
      e.notMarkedCount,
      e.hasAttendanceData ? `${e.attendancePercentage}%` : 'Pending'
    ])
  };

  return {
    toolData: {
      unitFilter: unit || 'All',
      academicYear: academicYear || 'All',
      eventStatusCounts: sr,
      upcomingEvents: upcomingRows,
      unfinalizedEventsCount: unfinalized.length,
      unfinalizedEvents: unfinalized.slice(0, 15),
      eventParticipation: report.eventReports.slice(0, 20)
    },
    uiBlock: { kpis, table, chart: null }
  };
}

async function getOdIntelligence(args = {}) {
  const unit = sanitizeUnit(args.unit);
  const statusFilter = ['pending', 'approved', 'rejected'].includes(args.status) ? args.status : '';

  const odSummary = await OdModel.getAdminSummaryStats();
  const windows = await OdModel.listAdminWindows();

  const whereParts = [];
  const params = [];
  if (unit) {
    whereParts.push('v.unit_number = ?');
    params.push(unit);
  }
  if (statusFilter) {
    whereParts.push('app.status = ?');
    params.push(statusFilter);
  }
  const whereSql = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';

  const [unitOdCounts] = await db.query(
    `SELECT v.unit_number,
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE app.status = 'pending')::int AS pending,
            COUNT(*) FILTER (WHERE app.status = 'approved')::int AS approved,
            COUNT(*) FILTER (WHERE app.status = 'rejected')::int AS rejected
     FROM od_applications app
     JOIN volunteers v ON v.id = app.volunteer_id
     ${unit ? 'WHERE v.unit_number = ?' : ''}
     GROUP BY v.unit_number
     ORDER BY v.unit_number ASC`,
    unit ? [unit] : []
  );

  const [sampleApps] = await db.query(
    `SELECT u.name AS volunteer_name, r.registration_id AS reg_code, v.unit_number,
            e.title AS event_title, TO_CHAR(e.event_date, 'YYYY-MM-DD') AS event_date,
            app.status, app.applied_at
     FROM od_applications app
     JOIN volunteers v ON v.id = app.volunteer_id
     JOIN users u ON u.id = v.user_id
     JOIN registrations r ON r.id = v.registration_id
     JOIN events e ON e.id = app.event_id
     ${whereSql}
     ORDER BY app.applied_at DESC
     LIMIT 20`,
    params
  );

  const kpis = [
    { label: 'Total OD Applications', value: String(odSummary.totalApplications), tone: 'navy' },
    { label: 'Pending Review', value: String(odSummary.pendingApplications), tone: 'amber' },
    { label: 'Approved ODs', value: String(odSummary.approvedApplications), tone: 'emerald' },
    { label: 'Open OD Windows', value: String(odSummary.openWindows), tone: 'navy' }
  ];

  const table =
    sampleApps.length > 0 && statusFilter === 'pending'
      ? {
          title: 'Pending OD Applications Awaiting Review',
          columns: ['Volunteer', 'Reg ID', 'Unit', 'Event', 'Event Date', 'Status'],
          rows: sampleApps.map((a) => [
            a.volunteer_name,
            a.reg_code,
            a.unit_number,
            a.event_title,
            a.event_date,
            a.status
          ])
        }
      : {
          title: 'OD Applications by Event Window',
          columns: ['Event Title', 'Date', 'Window State', 'Total', 'Pending', 'Approved'],
          rows: windows.slice(0, 15).map((w) => [
            w.event_title,
            w.event_date,
            w.status_label,
            w.total_applications,
            w.pending_applications,
            w.approved_applications
          ])
        };

  return {
    toolData: {
      summary: odSummary,
      unitBreakdown: unitOdCounts,
      eventWindows: windows.slice(0, 15).map((w) => ({
        event_title: w.event_title,
        event_date: w.event_date,
        status: w.status_label,
        total_applications: w.total_applications,
        pending: w.pending_applications,
        approved: w.approved_applications,
        rejected: w.rejected_applications
      })),
      recentApplications: sampleApps
    },
    uiBlock: { kpis, table, chart: null }
  };
}

async function getCertificateIntelligence(args = {}) {
  const unit = sanitizeUnit(args.unit);
  const rawReqHours = await SettingsModel.getSetting('required_hours', '120');
  const requiredHours = parseFloat(rawReqHours) || 120;

  const whereUnit = unit ? 'WHERE v.unit_number = ?' : '';
  const unitParams = unit ? [unit] : [];

  const [certCounts] = await db.query(
    `SELECT COUNT(*)::int AS total_issued,
            COUNT(*) FILTER (WHERE c.type = 'event')::int AS event_certificates,
            COUNT(*) FILTER (WHERE c.type = 'completion')::int AS completion_certificates
     FROM certificates c
     JOIN volunteers v ON v.id = c.volunteer_id
     ${whereUnit}`,
    unitParams
  );

  const [eligCounts] = await db.query(
    `SELECT COUNT(*) FILTER (WHERE v.total_hours >= ? AND c.id IS NULL)::int AS eligible_not_yet_issued,
            COUNT(*) FILTER (WHERE v.total_hours < ?)::int AS below_required_hours,
            COUNT(*) FILTER (WHERE v.total_hours >= ?)::int AS met_required_hours
     FROM volunteers v
     LEFT JOIN certificates c ON c.volunteer_id = v.id AND c.type = 'completion'
     WHERE v.status = 'active' ${unit ? 'AND v.unit_number = ?' : ''}`,
    unit ? [requiredHours, requiredHours, requiredHours, unit] : [requiredHours, requiredHours, requiredHours]
  );

  const [unitCerts] = await db.query(
    `SELECT v.unit_number,
            COUNT(*) FILTER (WHERE c.type = 'event')::int AS event_certs,
            COUNT(*) FILTER (WHERE c.type = 'completion')::int AS completion_certs,
            COUNT(*)::int AS total
     FROM certificates c
     JOIN volunteers v ON v.id = c.volunteer_id
     ${whereUnit}
     GROUP BY v.unit_number
     ORDER BY v.unit_number ASC`,
    unitParams
  );

  const cc = certCounts[0] || {};
  const ec = eligCounts[0] || {};

  const kpis = [
    { label: 'Total Issued', value: String(cc.total_issued || 0), tone: 'navy' },
    { label: 'Event Certificates', value: String(cc.event_certificates || 0), tone: 'emerald' },
    { label: 'Completion Certificates', value: String(cc.completion_certificates || 0), tone: 'navy' },
    { label: 'Pending Completion Eligible', value: String(ec.eligible_not_yet_issued || 0), tone: 'amber' }
  ];

  const table = {
    title: 'Certificate Issuance Summary by NSS Unit',
    columns: ['NSS Unit', 'Event Certificates', 'Completion Certificates', 'Total Issued'],
    rows: unitCerts.map((u) => [u.unit_number, u.event_certs, u.completion_certs, u.total])
  };

  return {
    toolData: {
      unitFilter: unit || 'All',
      requiredHours,
      issued: cc,
      eligibility: ec,
      byUnit: unitCerts
    },
    uiBlock: { kpis, table, chart: null }
  };
}

async function buildStructuredReport(args = {}) {
  const reportType = String(args.reportType || 'annual').toLowerCase();
  const academicYear = /^\d{4}-\d{2}$/.test(String(args.academicYear || '')) ? args.academicYear : '';
  const unit = sanitizeUnit(args.unit);
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(args.startDate || '')) ? args.startDate : '';
  const endDate = /^\d{4}-\d{2}-\d{2}$/.test(String(args.endDate || '')) ? args.endDate : '';

  const [attData, volData, evData, odData, certData] = await Promise.all([
    getAttendanceIntelligence({ academicYear, unit, startDate, endDate }),
    getVolunteerIntelligence({ unit }),
    getEventIntelligence({ unit, academicYear }),
    getOdIntelligence({ unit }),
    getCertificateIntelligence({ unit })
  ]);

  const attSummary = attData.toolData.summary;
  const regs = volData.toolData.registrations;
  const evCounts = evData.toolData.eventStatusCounts;
  const odSummary = odData.toolData.summary;
  const certs = certData.toolData.issued;

  const titles = {
    annual: 'Annual NSS Activity & Performance Report',
    monthly: 'Monthly NSS Activity Report',
    unit: 'NSS Unit-Wise Performance Report',
    attendance: 'Percentage-Based NSS Attendance Report',
    volunteer_participation: 'Volunteer Participation & Engagement Report',
    od: 'On-Duty (OD) Applications Summary Report',
    certificate: 'NSS Certificate Issuance & Eligibility Report'
  };

  const title = `${titles[reportType] || titles.annual}${academicYear ? ` (${academicYear})` : ''}${
    unit ? ` - ${unit}` : ''
  }`;

  const sections = [];

  if (['annual', 'monthly', 'unit', 'attendance'].includes(reportType)) {
    sections.push({
      heading: 'Unit-Wise Attendance Breakdown',
      columns: ['NSS Unit', 'Volunteers', 'Events Conducted', 'Attended', 'Missed', 'Attendance %'],
      rows: attData.toolData.unitComparisons.map((u) => [
        u.unit_number,
        u.volunteers,
        u.conductedEvents,
        u.attendedInstances,
        u.missedInstances,
        u.hasAttendanceData ? `${u.attendancePercentage}%` : 'No data'
      ])
    });
  }

  if (['annual', 'monthly', 'volunteer_participation'].includes(reportType)) {
    const rawReport = await AttendanceReportModel.buildReport({ unit, academicYear, startDate, endDate });
    sections.push({
      heading: 'Top Volunteer Participation Summary (Attendance %)',
      columns: ['Volunteer', 'Reg ID', 'Unit', 'Department', 'Attended / Total', 'Attendance %'],
      rows: rawReport.volunteerReports.slice(0, 25).map((v) => [
        v.name,
        v.reg_code,
        v.unit_number,
        v.department,
        `${v.attendedEvents} / ${v.totalEvents}`,
        v.hasAttendanceData ? `${v.attendancePercentage}%` : 'No data'
      ])
    });
  }

  if (['annual', 'monthly', 'attendance'].includes(reportType)) {
    sections.push({
      heading: 'Conducted & Active Event Summary',
      columns: ['Event', 'Date', 'Unit', 'Status', 'Present / Finalized', 'Attendance %'],
      rows: evData.toolData.eventParticipation.map((e) => [
        e.title,
        e.event_date,
        e.unit_number || 'ALL UNITS',
        e.status,
        `${e.presentCount} / ${e.finalizedCount}`,
        e.hasAttendanceData ? `${e.attendancePercentage}%` : 'Pending'
      ])
    });
  }

  if (['annual', 'od'].includes(reportType)) {
    sections.push({
      heading: 'On-Duty (OD) Applications Summary',
      columns: ['Event', 'Date', 'Window Status', 'Total Applied', 'Pending', 'Approved', 'Rejected'],
      rows: odData.toolData.eventWindows.map((w) => [
        w.event_title,
        w.event_date,
        w.status,
        w.total_applications,
        w.pending,
        w.approved,
        w.rejected
      ])
    });
  }

  if (['annual', 'certificate'].includes(reportType)) {
    sections.push({
      heading: 'Certificate Issuance Summary by Unit',
      columns: ['NSS Unit', 'Event Certificates', 'Completion Certificates', 'Total Issued'],
      rows: certData.toolData.byUnit.map((c) => [
        c.unit_number,
        c.event_certs,
        c.completion_certs,
        c.total
      ])
    });
  }

  const kpis = [
    {
      label: 'Overall Attendance',
      value: attSummary.hasAttendanceData ? `${attSummary.overallAttendancePercentage}%` : 'No data',
      tone: attSummary.overallAttendancePercentage >= 75 ? 'emerald' : 'navy'
    },
    { label: 'Active Volunteers', value: String(attSummary.totalVolunteers), tone: 'navy' },
    { label: 'Events Conducted', value: String(attSummary.totalEventsConducted), tone: 'navy' },
    { label: 'Approved / Pending ODs', value: `${odSummary.approvedApplications} / ${odSummary.pendingApplications}`, tone: 'amber' },
    { label: 'Certificates Issued', value: String(certs.total_issued || 0), tone: 'emerald' }
  ];

  const statsBundle = {
    title,
    reportType,
    filters: { academicYear: academicYear || 'All Academic Years', unit: unit || 'All Units', startDate, endDate },
    summaryMetrics: {
      attendance: attSummary,
      registrations: regs,
      events: evCounts,
      od: odSummary,
      certificates: certs
    },
    kpis,
    sections,
    chart: attData.uiBlock.chart
  };

  return {
    toolData: statsBundle,
    uiBlock: {
      kpis,
      table: sections[0]
        ? { title: sections[0].heading, columns: sections[0].columns, rows: sections[0].rows }
        : null,
      chart: attData.uiBlock.chart
    }
  };
}

async function executeTool(toolName, args = {}) {
  switch (toolName) {
    case 'get_attendance_intelligence':
      return getAttendanceIntelligence(args);
    case 'get_volunteer_intelligence':
      return getVolunteerIntelligence(args);
    case 'get_event_intelligence':
      return getEventIntelligence(args);
    case 'get_od_intelligence':
      return getOdIntelligence(args);
    case 'get_certificate_intelligence':
      return getCertificateIntelligence(args);
    case 'build_structured_report':
      return buildStructuredReport(args);
    default:
      return getAttendanceIntelligence({});
  }
}

module.exports = {
  TOOL_DECLARATIONS,
  executeTool,
  buildStructuredReport
};
