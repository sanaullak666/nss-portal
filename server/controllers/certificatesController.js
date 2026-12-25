const crypto = require('crypto');
const db = require('../config/database');
const VolunteerModel = require('../models/volunteerModel');
const SettingsModel = require('../models/settingsModel');
const EventModel = require('../models/eventModel');
const AttendanceReportModel = require('../models/attendanceReportModel');
const { generateCertificatePdfBuffer } = require('../utils/certificatePdfGenerator');
const { sendCertificateEmail } = require('../utils/emailService');
const { logAudit } = require('../utils/auditLogger');
const NotificationModel = require('../models/notificationModel');
const { notifyUsers } = require('../services/pushService');
const { cacheBumpVersion } = require('../config/redis');
const { bumpSyncVersion } = require('../utils/syncState');

function makeVerificationCode(prefix = 'PUNSS') {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function getRequiredAttendancePct() {
  const val = await SettingsModel.getSetting('required_attendance_pct', '75');
  const num = parseFloat(val);
  return Number.isNaN(num) || num <= 0 || num > 100 ? 75 : num;
}

async function isCompletionCertEnabled() {
  const val = await SettingsModel.getSetting('completion_cert_enabled', 'false');
  return val === 'true' || val === '1' || val === true;
}

async function getVolunteerAttendanceStats(volunteerId) {
  const report = await AttendanceReportModel.buildReport({
    singleVolunteerScopeId: volunteerId
  });
  return (
    report.volunteerReports[0] || {
      attendedEvents: 0,
      totalEvents: 0,
      attendancePercentage: 0,
      hasAttendanceData: false
    }
  );
}

async function enrichCertificateForPdf(cert, requiredAttendancePct, statsByVolunteerMap = null) {
  if (!cert || cert.type !== 'completion') return cert;
  const stats =
    statsByVolunteerMap?.get(Number(cert.volunteer_id)) ||
    (await getVolunteerAttendanceStats(cert.volunteer_id));
  return {
    ...cert,
    attended_events: stats.attendedEvents || 0,
    total_events: stats.totalEvents || 0,
    attendance_percentage: stats.hasAttendanceData ? stats.attendancePercentage : 0,
    required_attendance_pct: requiredAttendancePct
  };
}

async function fetchCertificateFull(certId) {
  const [rows] = await db.query(
    `SELECT c.*, u.name AS volunteer_name, u.email AS volunteer_email,
            v.unit_number, v.department, v.user_id,
            r.registration_id AS reg_code,
            e.title AS event_title, e.event_date, e.venue
     FROM certificates c
     JOIN volunteers v ON v.id = c.volunteer_id
     JOIN users u ON u.id = v.user_id
     JOIN registrations r ON r.id = v.registration_id
     LEFT JOIN events e ON e.id = c.event_id
     WHERE c.id = ?
     LIMIT 1`,
    [certId]
  );
  return rows[0] || null;
}

async function sendCertEmailsInBatches(certRows, req, requiredAttendancePct, statsByVolunteerMap = null) {
  const origin = `${req.protocol}://${req.get('host')}`;
  let emailedCount = 0;
  let emailFailures = 0;
  const BATCH_SIZE = 5;

  for (let i = 0; i < certRows.length; i += BATCH_SIZE) {
    const batch = certRows.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(
      batch.map(async (cert) => {
        const verifyUrl = `${origin}/verify/${cert.verification_code}`;
        const enriched = await enrichCertificateForPdf(cert, requiredAttendancePct, statsByVolunteerMap);
        const pdfBuffer = await generateCertificatePdfBuffer(enriched, verifyUrl);
        await sendCertificateEmail({
          toEmail: cert.volunteer_email,
          volunteerName: cert.volunteer_name,
          certType: cert.type,
          eventTitle: cert.event_title,
          verificationCode: cert.verification_code,
          verifyUrl,
          pdfBuffer
        });
      })
    );
    for (const r of settled) {
      if (r.status === 'fulfilled') emailedCount++;
      else emailFailures++;
    }
  }
  return { emailedCount, emailFailures };
}

exports.verifyPublicCertificate = async (req, res) => {
  const code = req.params.code ? req.params.code.trim().toUpperCase() : '';
  if (!code) {
    return res.status(400).json({ success: false, error: 'Verification code is required.' });
  }

  try {
    const [rows] = await db.query(
      `SELECT c.verification_code, c.type, c.issued_on,
              u.name AS volunteer_name, v.unit_number,
              e.title AS event_title, e.event_date
       FROM certificates c
       JOIN volunteers v ON v.id = c.volunteer_id
       JOIN users u ON u.id = v.user_id
       LEFT JOIN events e ON e.id = c.event_id
       WHERE UPPER(c.verification_code) = ?
       LIMIT 1`,
      [code]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        valid: false,
        error: 'No authentic certificate found matching this verification code.'
      });
    }

    const row = rows[0];
    return res.json({
      success: true,
      valid: true,
      certificate: {
        verification_code: row.verification_code,
        type: row.type,
        issued_on: row.issued_on,
        volunteer_name: row.volunteer_name,
        unit_number: row.unit_number,
        event_title: row.event_title || null,
        event_date: row.event_date || null
      }
    });
  } catch (err) {
    console.error('Public Verify Certificate Error:', err);
    return res.status(500).json({ success: false, error: 'Verification lookup failed.' });
  }
};

exports.updateRequiredAttendancePct = async (req, res) => {
  const raw = req.body?.requiredAttendancePct ?? req.body?.requiredHours;
  const pct = parseFloat(raw);
  if (Number.isNaN(pct) || pct <= 0 || pct > 100) {
    return res.status(400).json({
      success: false,
      error: 'Required attendance percentage must be between 1 and 100.'
    });
  }
  await SettingsModel.setSetting('required_attendance_pct', String(pct));
  await logAudit(
    'UPDATE_REQUIRED_ATTENDANCE_PCT',
    req.user.username || req.user.email,
    `Updated NSS completion required attendance percentage to ${pct}%`
  );
  await cacheBumpVersion('dash').catch(() => {});
  await bumpSyncVersion().catch(() => {});
  return res.json({ success: true, requiredAttendancePct: pct });
};

exports.updateCompletionCertEnabled = async (req, res) => {
  const raw = req.body?.enabled;
  if (typeof raw !== 'boolean' && raw !== 'true' && raw !== 'false' && raw !== 1 && raw !== 0) {
    return res.status(400).json({
      success: false,
      error: 'Invalid value for completion certificate setting.'
    });
  }
  const enabled = raw === true || raw === 'true' || raw === 1;
  const wasEnabled = await isCompletionCertEnabled();
  const ok = await SettingsModel.setSetting('completion_cert_enabled', String(enabled));
  if (!ok) {
    return res.status(500).json({ success: false, error: 'Failed to update setting.' });
  }
  await logAudit(
    'UPDATE_COMPLETION_CERT_ENABLED',
    req.user.username || req.user.email,
    `${enabled ? 'Enabled' : 'Disabled'} volunteer completion certificate generation`
  );

  let notifiedCount = 0;
  if (enabled && !wasEnabled) {
    try {
      const volUserIds = await NotificationModel.getActiveVolunteerUserIds(null);
      if (volUserIds.length > 0) {
        const pushRes = await notifyUsers({
          userIds: volUserIds,
          category: 'certificate',
          title: 'NSS Completion Certificate Available',
          body: 'All NSS events for the year are completed. You can now generate your NSS Completion Certificate.',
          url: '/volunteer/certificates',
          tag: 'cert-completion-enabled',
          urgency: 'high'
        });
        notifiedCount = Number(pushRes?.savedCount || 0);
      }
    } catch (pushErr) {
      console.error('Completion Cert Enable Notification Error:', pushErr.message);
    }
  }

  await cacheBumpVersion('dash').catch(() => {});
  await bumpSyncVersion().catch(() => {});

  return res.json({ success: true, completionCertEnabled: enabled, notifiedCount });
};

exports.listMyCertificates = async (req, res) => {
  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    const [requiredAttendancePct, completionCertEnabled, volStats] = await Promise.all([
      getRequiredAttendancePct(),
      isCompletionCertEnabled(),
      getVolunteerAttendanceStats(volunteer.id)
    ]);

    const [issued] = await db.query(
      `SELECT c.*, e.title AS event_title, e.event_date
       FROM certificates c
       LEFT JOIN events e ON e.id = c.event_id
       WHERE c.volunteer_id = ?
       ORDER BY c.issued_on DESC, c.id DESC`,
      [volunteer.id]
    );

    const [eligibleEvents] = await db.query(
      `SELECT e.id, e.title, e.event_date
       FROM attendance a
       JOIN events e ON e.id = a.event_id
       LEFT JOIN certificates c ON c.volunteer_id = a.volunteer_id AND c.event_id = a.event_id AND c.type = 'event'
       WHERE a.volunteer_id = ? AND a.verified = TRUE AND c.id IS NULL
       ORDER BY e.event_date DESC`,
      [volunteer.id]
    );

    const hasCompletionCert = issued.some((c) => c.type === 'completion');

    return res.json({
      success: true,
      attendancePercentage: volStats.hasAttendanceData ? volStats.attendancePercentage : 0,
      attendedEvents: volStats.attendedEvents || 0,
      totalEvents: volStats.totalEvents || 0,
      hasAttendanceData: Boolean(volStats.hasAttendanceData),
      requiredAttendancePct,
      completionCertEnabled,
      completionEligible:
        completionCertEnabled &&
        Boolean(volStats.hasAttendanceData) &&
        volStats.attendancePercentage >= requiredAttendancePct &&
        !hasCompletionCert,
      certificates: issued,
      eligibleEvents
    });
  } catch (err) {
    console.error('List My Certificates Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load certificates.' });
  }
};

exports.claimEventCertificate = async (req, res) => {
  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    const [att] = await db.query(
      'SELECT id FROM attendance WHERE event_id = ? AND volunteer_id = ? AND verified = TRUE LIMIT 1',
      [req.params.eventId, volunteer.id]
    );
    if (att.length === 0) {
      return res.status(403).json({
        success: false,
        error: 'Verified attendance is required to obtain an event certificate.'
      });
    }

    const [existing] = await db.query(
      "SELECT * FROM certificates WHERE volunteer_id = ? AND event_id = ? AND type = 'event' LIMIT 1",
      [volunteer.id, req.params.eventId]
    );
    if (existing.length > 0) {
      return res.json({ success: true, certificate: existing[0] });
    }

    const code = makeVerificationCode('PUNSS-EV');
    const [ins] = await db.query(
      "INSERT INTO certificates (volunteer_id, event_id, type, verification_code) VALUES (?, ?, 'event', ?)",
      [volunteer.id, req.params.eventId, code]
    );
    const cert = await fetchCertificateFull(ins.insertId);
    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});
    return res.status(201).json({ success: true, certificate: cert });
  } catch (err) {
    console.error('Claim Event Cert Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to issue event certificate.' });
  }
};

exports.claimCompletionCertificate = async (req, res) => {
  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    const [requiredAttendancePct, completionCertEnabled, volStats] = await Promise.all([
      getRequiredAttendancePct(),
      isCompletionCertEnabled(),
      getVolunteerAttendanceStats(volunteer.id)
    ]);
    if (!completionCertEnabled) {
      return res.status(403).json({
        success: false,
        error: 'Completion certificate generation is currently disabled by the NSS Admin.'
      });
    }
    const currentPct = volStats.hasAttendanceData ? volStats.attendancePercentage : 0;
    if (!volStats.hasAttendanceData || currentPct < requiredAttendancePct) {
      return res.status(403).json({
        success: false,
        error: `You need at least ${requiredAttendancePct}% finalized event attendance to earn the completion certificate (current: ${currentPct}%).`
      });
    }

    const [existing] = await db.query(
      "SELECT * FROM certificates WHERE volunteer_id = ? AND type = 'completion' LIMIT 1",
      [volunteer.id]
    );
    if (existing.length > 0) {
      return res.json({ success: true, certificate: existing[0] });
    }

    const code = makeVerificationCode('PUNSS-CMP');
    const [ins] = await db.query(
      "INSERT INTO certificates (volunteer_id, event_id, type, verification_code) VALUES (?, NULL, 'completion', ?)",
      [volunteer.id, code]
    );
    const cert = await fetchCertificateFull(ins.insertId);
    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});
    return res.status(201).json({ success: true, certificate: cert });
  } catch (err) {
    console.error('Claim Completion Cert Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to issue completion certificate.' });
  }
};

exports.downloadCertificatePdf = async (req, res) => {
  try {
    const cert = await fetchCertificateFull(req.params.id);
    if (!cert) {
      return res.status(404).json({ success: false, error: 'Certificate not found.' });
    }

    if (req.user.role === 'volunteer' && cert.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Access denied.' });
    }
    if (req.user.role === 'coordinator' && cert.unit_number !== req.user.unit_number) {
      return res.status(403).json({ success: false, error: 'Access denied: outside your unit.' });
    }

    const requiredAttendancePct = await getRequiredAttendancePct();
    const enrichedCert = await enrichCertificateForPdf(cert, requiredAttendancePct);
    const origin = `${req.protocol}://${req.get('host')}`;
    const verifyUrl = `${origin}/verify/${cert.verification_code}`;
    const pdfBuffer = await generateCertificatePdfBuffer(enrichedCert, verifyUrl);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="NSS_Certificate_${cert.verification_code}.pdf"`
    );
    return res.send(pdfBuffer);
  } catch (err) {
    console.error('Download Certificate PDF Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate certificate PDF.' });
  }
};

exports.manageCertificates = async (req, res) => {
  try {
    const [requiredAttendancePct, completionCertEnabled, report] = await Promise.all([
      getRequiredAttendancePct(),
      isCompletionCertEnabled(),
      AttendanceReportModel.buildReport({ scopedUnit: req.scopedUnit || '' })
    ]);
    const unitWhere = req.scopedUnit ? 'WHERE v.unit_number = ?' : '';
    const unitParams = req.scopedUnit ? [req.scopedUnit] : [];

    const [certificates] = await db.query(
      `SELECT c.*, u.name AS volunteer_name, u.email AS volunteer_email,
              v.unit_number, r.registration_id AS reg_code,
              e.title AS event_title, e.event_date
       FROM certificates c
       JOIN volunteers v ON v.id = c.volunteer_id
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       LEFT JOIN events e ON e.id = c.event_id
       ${unitWhere}
       ORDER BY c.issued_on DESC, c.id DESC
       LIMIT 100`,
      unitParams
    );

    const events = await EventModel.listForManager({ scopedUnit: req.scopedUnit });
    const manageableEvents = events.filter(
      (ev) => req.user.role === 'admin' || ev.unit_number === req.scopedUnit
    );

    const [issuedCompletionRows] = await db.query(
      `SELECT c.volunteer_id
       FROM certificates c
       JOIN volunteers v ON v.id = c.volunteer_id
       WHERE c.type = 'completion' ${req.scopedUnit ? 'AND v.unit_number = ?' : ''}`,
      unitParams
    );
    const issuedCompletionIds = new Set(issuedCompletionRows.map((r) => Number(r.volunteer_id)));

    const completionEligibleCount = (report.volunteerReports || []).filter(
      (v) =>
        v.hasAttendanceData &&
        v.attendancePercentage >= requiredAttendancePct &&
        !issuedCompletionIds.has(Number(v.id))
    ).length;

    return res.json({
      success: true,
      requiredAttendancePct,
      completionCertEnabled,
      completionEligibleCount,
      events: manageableEvents,
      certificates
    });
  } catch (err) {
    console.error('Manage Certificates Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load certificates.' });
  }
};

exports.bulkIssueEventCertificates = async (req, res) => {
  const { sendEmail = true } = req.body || {};
  try {
    const event = await EventModel.findById(req.params.eventId);
    if (!event) return res.status(404).json({ success: false, error: 'Event not found.' });
    if (req.scopedUnit && event.unit_number !== req.scopedUnit) {
      return res.status(403).json({ success: false, error: 'Access denied: outside your unit.' });
    }

    const [verifiedRows] = await db.query(
      `SELECT a.volunteer_id
       FROM attendance a
       JOIN volunteers v ON v.id = a.volunteer_id
       LEFT JOIN certificates c ON c.volunteer_id = a.volunteer_id AND c.event_id = a.event_id AND c.type = 'event'
       WHERE a.event_id = ? AND a.verified = TRUE AND c.id IS NULL
       ${req.scopedUnit ? 'AND v.unit_number = ?' : ''}`,
      req.scopedUnit ? [event.id, req.scopedUnit] : [event.id]
    );

    const createdIds = [];
    for (const row of verifiedRows) {
      const code = makeVerificationCode('PUNSS-EV');
      const [ins] = await db.query(
        "INSERT INTO certificates (volunteer_id, event_id, type, verification_code) VALUES (?, ?, 'event', ?) ON CONFLICT DO NOTHING",
        [row.volunteer_id, event.id, code]
      );
      if (ins && ins.insertId) createdIds.push(ins.insertId);
    }

    let emailedCount = 0;
    let emailFailures = 0;
    if (sendEmail && createdIds.length > 0) {
      const requiredAttendancePct = await getRequiredAttendancePct();
      const certs = [];
      for (const cid of createdIds) {
        const c = await fetchCertificateFull(cid);
        if (c) certs.push(c);
      }
      const mailStats = await sendCertEmailsInBatches(certs, req, requiredAttendancePct);
      emailedCount = mailStats.emailedCount;
      emailFailures = mailStats.emailFailures;
    }

    await logAudit(
      'ISSUE_EVENT_CERTIFICATES',
      req.user.username || req.user.email,
      `Issued ${createdIds.length} event certificates for event #${event.id} (emailed=${emailedCount}, failed=${emailFailures})`
    );

    try {
      if (createdIds.length > 0) {
        const volUserIds = await NotificationModel.getVolunteerUserIdsByIds(
          verifiedRows.map((r) => r.volunteer_id)
        );
        if (volUserIds.length > 0) {
          await notifyUsers({
            userIds: volUserIds,
            category: 'certificate',
            title: 'Event Certificate Issued',
            body: `Your NSS Event Certificate for "${event.title}" is now ready to download.`,
            url: '/volunteer/certificates',
            tag: `cert-event-${event.id}`
          });
        }
      }
    } catch (pushErr) {
      console.error('Event Cert Push Error:', pushErr.message);
    }

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.json({
      success: true,
      issuedCount: createdIds.length,
      emailedCount,
      emailFailures
    });
  } catch (err) {
    console.error('Bulk Issue Event Certs Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to issue event certificates.' });
  }
};

exports.bulkIssueCompletionCertificates = async (req, res) => {
  const { sendEmail = true } = req.body || {};
  try {
    const [requiredAttendancePct, report] = await Promise.all([
      getRequiredAttendancePct(),
      AttendanceReportModel.buildReport({ scopedUnit: req.scopedUnit || '' })
    ]);

    const unitParams = req.scopedUnit ? [req.scopedUnit] : [];
    const [issuedCompletionRows] = await db.query(
      `SELECT c.volunteer_id
       FROM certificates c
       JOIN volunteers v ON v.id = c.volunteer_id
       WHERE c.type = 'completion' ${req.scopedUnit ? 'AND v.unit_number = ?' : ''}`,
      unitParams
    );
    const issuedCompletionIds = new Set(issuedCompletionRows.map((r) => Number(r.volunteer_id)));

    const statsByVolunteerMap = new Map();
    const eligibleRows = [];
    for (const v of report.volunteerReports || []) {
      statsByVolunteerMap.set(Number(v.id), v);
      if (
        v.hasAttendanceData &&
        v.attendancePercentage >= requiredAttendancePct &&
        !issuedCompletionIds.has(Number(v.id))
      ) {
        eligibleRows.push({ volunteer_id: v.id });
      }
    }

    const createdIds = [];
    for (const row of eligibleRows) {
      const code = makeVerificationCode('PUNSS-CMP');
      const [ins] = await db.query(
        "INSERT INTO certificates (volunteer_id, event_id, type, verification_code) VALUES (?, NULL, 'completion', ?) ON CONFLICT DO NOTHING",
        [row.volunteer_id, code]
      );
      if (ins && ins.insertId) createdIds.push(ins.insertId);
    }

    let emailedCount = 0;
    let emailFailures = 0;
    if (sendEmail && createdIds.length > 0) {
      const certs = [];
      for (const cid of createdIds) {
        const c = await fetchCertificateFull(cid);
        if (c) certs.push(c);
      }
      const mailStats = await sendCertEmailsInBatches(
        certs,
        req,
        requiredAttendancePct,
        statsByVolunteerMap
      );
      emailedCount = mailStats.emailedCount;
      emailFailures = mailStats.emailFailures;
    }

    await logAudit(
      'ISSUE_COMPLETION_CERTIFICATES',
      req.user.username || req.user.email,
      `Issued ${createdIds.length} completion certificates (emailed=${emailedCount}, failed=${emailFailures})`
    );

    try {
      if (createdIds.length > 0) {
        const volUserIds = await NotificationModel.getVolunteerUserIdsByIds(
          eligibleRows.map((r) => r.volunteer_id)
        );
        if (volUserIds.length > 0) {
          await notifyUsers({
            userIds: volUserIds,
            category: 'certificate',
            title: 'NSS Completion Certificate Issued',
            body: 'Congratulations! Your official Pondicherry University NSS Completion Certificate is ready to download.',
            url: '/volunteer/certificates',
            tag: 'cert-completion'
          });
        }
      }
    } catch (pushErr) {
      console.error('Completion Cert Push Error:', pushErr.message);
    }

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.json({
      success: true,
      issuedCount: createdIds.length,
      emailedCount,
      emailFailures
    });
  } catch (err) {
    console.error('Bulk Issue Completion Certs Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to issue completion certificates.' });
  }
};

exports.emailSingleCertificate = async (req, res) => {
  try {
    const cert = await fetchCertificateFull(req.params.id);
    if (!cert) return res.status(404).json({ success: false, error: 'Certificate not found.' });
    if (req.scopedUnit && cert.unit_number !== req.scopedUnit) {
      return res.status(403).json({ success: false, error: 'Access denied: outside your unit.' });
    }

    const requiredAttendancePct = await getRequiredAttendancePct();
    const { emailedCount, emailFailures } = await sendCertEmailsInBatches(
      [cert],
      req,
      requiredAttendancePct
    );
    if (emailFailures > 0) {
      return res.status(500).json({ success: false, error: 'Failed to email certificate PDF.' });
    }
    return res.json({ success: true, emailedCount });
  } catch (err) {
    console.error('Email Single Cert Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send certificate email.' });
  }
};
