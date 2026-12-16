const crypto = require('crypto');
const db = require('../config/database');
const VolunteerModel = require('../models/volunteerModel');
const SettingsModel = require('../models/settingsModel');
const EventModel = require('../models/eventModel');
const { generateCertificatePdfBuffer } = require('../utils/certificatePdfGenerator');
const { sendCertificateEmail } = require('../utils/emailService');
const { logAudit } = require('../utils/auditLogger');
const NotificationModel = require('../models/notificationModel');
const { notifyUsers } = require('../services/pushService');

function makeVerificationCode(prefix = 'PUNSS') {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function getRequiredHours() {
  const val = await SettingsModel.getSetting('required_hours', '120');
  const num = parseFloat(val);
  return Number.isNaN(num) || num <= 0 ? 120 : num;
}

async function fetchCertificateFull(certId) {
  const [rows] = await db.query(
    `SELECT c.*, u.name AS volunteer_name, u.email AS volunteer_email,
            v.unit_number, v.department, v.total_hours, v.user_id,
            r.registration_id AS reg_code,
            e.title AS event_title, e.event_date, e.venue, e.hours_credit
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

async function sendCertEmailsInBatches(certRows, req, requiredHours) {
  const origin = `${req.protocol}://${req.get('host')}`;
  let emailedCount = 0;
  let emailFailures = 0;
  const BATCH_SIZE = 5;

  for (let i = 0; i < certRows.length; i += BATCH_SIZE) {
    const batch = certRows.slice(i, i + BATCH_SIZE);
    const settled = await Promise.allSettled(
      batch.map(async (cert) => {
        const verifyUrl = `${origin}/verify/${cert.verification_code}`;
        const pdfBuffer = await generateCertificatePdfBuffer(
          { ...cert, required_hours: requiredHours },
          verifyUrl
        );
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
              e.title AS event_title, e.event_date, e.hours_credit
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
        event_date: row.event_date || null,
        hours_credit: row.hours_credit ? parseFloat(row.hours_credit) : null
      }
    });
  } catch (err) {
    console.error('Public Verify Certificate Error:', err);
    return res.status(500).json({ success: false, error: 'Verification lookup failed.' });
  }
};

exports.updateRequiredHours = async (req, res) => {
  const hours = parseFloat(req.body?.requiredHours);
  if (Number.isNaN(hours) || hours <= 0 || hours > 1000) {
    return res.status(400).json({ success: false, error: 'Required hours must be between 1 and 1000.' });
  }
  await SettingsModel.setSetting('required_hours', String(hours));
  await logAudit(
    'UPDATE_REQUIRED_HOURS',
    req.user.username || req.user.email,
    `Updated NSS completion required hours to ${hours}`
  );
  return res.json({ success: true, requiredHours: hours });
};

exports.listMyCertificates = async (req, res) => {
  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    const requiredHours = await getRequiredHours();

    const [issued] = await db.query(
      `SELECT c.*, e.title AS event_title, e.event_date, e.hours_credit
       FROM certificates c
       LEFT JOIN events e ON e.id = c.event_id
       WHERE c.volunteer_id = ?
       ORDER BY c.issued_on DESC, c.id DESC`,
      [volunteer.id]
    );

    const [eligibleEvents] = await db.query(
      `SELECT e.id, e.title, e.event_date, e.hours_credit
       FROM attendance a
       JOIN events e ON e.id = a.event_id
       LEFT JOIN certificates c ON c.volunteer_id = a.volunteer_id AND c.event_id = a.event_id AND c.type = 'event'
       WHERE a.volunteer_id = ? AND a.verified = TRUE AND c.id IS NULL
       ORDER BY e.event_date DESC`,
      [volunteer.id]
    );

    const hasCompletionCert = issued.some((c) => c.type === 'completion');
    const totalHours = parseFloat(volunteer.total_hours || 0);

    return res.json({
      success: true,
      totalHours,
      requiredHours,
      completionEligible: totalHours >= requiredHours && !hasCompletionCert,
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

    const requiredHours = await getRequiredHours();
    const totalHours = parseFloat(volunteer.total_hours || 0);
    if (totalHours < requiredHours) {
      return res.status(403).json({
        success: false,
        error: `You need at least ${requiredHours} verified hours to earn the completion certificate (current: ${totalHours}).`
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

    const requiredHours = await getRequiredHours();
    const origin = `${req.protocol}://${req.get('host')}`;
    const verifyUrl = `${origin}/verify/${cert.verification_code}`;
    const pdfBuffer = await generateCertificatePdfBuffer(
      { ...cert, required_hours: requiredHours },
      verifyUrl
    );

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
    const requiredHours = await getRequiredHours();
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

    const [completionEligibleCountRows] = await db.query(
      `SELECT COUNT(*)::int AS count
       FROM volunteers v
       LEFT JOIN certificates c ON c.volunteer_id = v.id AND c.type = 'completion'
       WHERE v.total_hours >= ? AND c.id IS NULL ${req.scopedUnit ? 'AND v.unit_number = ?' : ''}`,
      req.scopedUnit ? [requiredHours, req.scopedUnit] : [requiredHours]
    );

    return res.json({
      success: true,
      requiredHours,
      completionEligibleCount: completionEligibleCountRows[0]?.count || 0,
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
      const requiredHours = await getRequiredHours();
      const certs = [];
      for (const cid of createdIds) {
        const c = await fetchCertificateFull(cid);
        if (c) certs.push(c);
      }
      const mailStats = await sendCertEmailsInBatches(certs, req, requiredHours);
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
    const requiredHours = await getRequiredHours();
    const [eligibleRows] = await db.query(
      `SELECT v.id AS volunteer_id
       FROM volunteers v
       LEFT JOIN certificates c ON c.volunteer_id = v.id AND c.type = 'completion'
       WHERE v.total_hours >= ? AND c.id IS NULL
       ${req.scopedUnit ? 'AND v.unit_number = ?' : ''}`,
      req.scopedUnit ? [requiredHours, req.scopedUnit] : [requiredHours]
    );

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
      const mailStats = await sendCertEmailsInBatches(certs, req, requiredHours);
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

    const requiredHours = await getRequiredHours();
    const { emailedCount, emailFailures } = await sendCertEmailsInBatches([cert], req, requiredHours);
    if (emailFailures > 0) {
      return res.status(500).json({ success: false, error: 'Failed to email certificate PDF.' });
    }
    return res.json({ success: true, emailedCount });
  } catch (err) {
    console.error('Email Single Cert Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send certificate email.' });
  }
};
