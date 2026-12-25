const db = require('../config/database');
const VolunteerModel = require('../models/volunteerModel');
const { UNITS } = require('../config/constants');
const { sendAnnouncementEmail } = require('../utils/emailService');
const { logAudit } = require('../utils/auditLogger');
const NotificationModel = require('../models/notificationModel');
const { notifyUsers } = require('../services/pushService');
const { cacheBumpVersion } = require('../config/redis');
const { bumpSyncVersion } = require('../utils/syncState');

const GMAIL_WARNING_THRESHOLD = 400;

exports.getRecipientsCount = async (req, res) => {
  try {
    const requestedUnit = req.scopedUnit || (req.query.unit && req.query.unit !== 'ALL' ? req.query.unit : null);
    const whereSql = requestedUnit ? "WHERE v.status = 'active' AND v.unit_number = ?" : "WHERE v.status = 'active'";
    const params = requestedUnit ? [requestedUnit] : [];

    const [rows] = await db.query(
      `SELECT COUNT(*)::int AS count
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       ${whereSql} AND u.status = 'active'`,
      params
    );
    const recipientCount = rows[0]?.count || 0;

    return res.json({
      success: true,
      unit: requestedUnit || 'ALL',
      recipientCount,
      exceedsDailyWarning: recipientCount > GMAIL_WARNING_THRESHOLD,
      dailySafeThreshold: GMAIL_WARNING_THRESHOLD
    });
  } catch (err) {
    console.error('Get Announcement Recipients Count Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to count recipients.' });
  }
};

exports.listAnnouncements = async (req, res) => {
  try {
    let whereSql = '';
    let params = [];

    if (req.user.role === 'volunteer') {
      const volunteer = await VolunteerModel.findByUserId(req.user.id);
      if (!volunteer) return res.status(404).json({ success: false, error: 'Volunteer not found.' });
      whereSql = 'WHERE a.unit_number IS NULL OR a.unit_number = ?';
      params = [volunteer.unit_number];
    } else if (req.scopedUnit) {
      whereSql = 'WHERE a.unit_number IS NULL OR a.unit_number = ?';
      params = [req.scopedUnit];
    }

    const [rows] = await db.query(
      `SELECT a.*, u.name AS author_name
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       ${whereSql}
       ORDER BY a.created_at DESC
       LIMIT 50`,
      params
    );

    return res.json({ success: true, announcements: rows });
  } catch (err) {
    console.error('List Announcements Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load announcements.' });
  }
};

exports.createAndSendAnnouncement = async (req, res) => {
  const { title, body, unit_number, sendEmail = true } = req.body || {};

  if (!title || !String(title).trim() || !body || !String(body).trim()) {
    return res.status(400).json({ success: false, error: 'Title and message body are required.' });
  }

  let targetUnit = null;
  if (req.scopedUnit) {
    targetUnit = req.scopedUnit;
  } else if (unit_number && unit_number !== 'ALL') {
    if (!UNITS.includes(unit_number)) {
      return res.status(400).json({ success: false, error: 'Invalid unit selection.' });
    }
    targetUnit = unit_number;
  }

  try {
    const whereSql = targetUnit
      ? "WHERE v.status = 'active' AND u.status = 'active' AND v.unit_number = ?"
      : "WHERE v.status = 'active' AND u.status = 'active'";
    const params = targetUnit ? [targetUnit] : [];

    const [recipients] = await db.query(
      `SELECT u.name, u.email
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       ${whereSql}`,
      params
    );

    let sentCount = 0;
    let failedCount = 0;

    if (sendEmail && recipients.length > 0) {
      const BATCH_SIZE = 5;
      for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
        const batch = recipients.slice(i, i + BATCH_SIZE);
        const settled = await Promise.allSettled(
          batch.map((r) =>
            sendAnnouncementEmail({
              toEmail: r.email,
              volunteerName: r.name,
              title: title.trim(),
              body: body.trim(),
              unitLabel: targetUnit || 'All NSS Units'
            })
          )
        );
        for (const s of settled) {
          if (s.status === 'fulfilled') sentCount++;
          else failedCount++;
        }
      }
    }

    const [ins] = await db.query(
      `INSERT INTO announcements (title, body, unit_number, sent_count, failed_count, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [title.trim(), body.trim(), targetUnit, sentCount, failedCount, req.user.id]
    );

    await logAudit(
      'SEND_ANNOUNCEMENT',
      req.user.username || req.user.email,
      `Sent announcement "${title.trim()}" to ${targetUnit || 'ALL UNITS'} (sent=${sentCount}, failed=${failedCount})`
    );

    try {
      const volUserIds = await NotificationModel.getActiveVolunteerUserIds(targetUnit || null);
      if (volUserIds.length > 0) {
        await notifyUsers({
          userIds: volUserIds,
          category: 'announcement',
          title: `Announcement: ${title.trim()}`,
          body: body.trim().slice(0, 180),
          url: '/volunteer/dashboard',
          dedupKey: `announcement-${ins.insertId}`,
          tag: `announcement-${ins.insertId}`
        });
      }
    } catch (pushErr) {
      console.error('Announcement Push Error:', pushErr.message);
    }

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.status(201).json({
      success: true,
      announcementId: ins.insertId,
      recipientCount: recipients.length,
      sentCount,
      failedCount,
      exceedsDailyWarning: recipients.length > GMAIL_WARNING_THRESHOLD
    });
  } catch (err) {
    console.error('Create Announcement Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send announcement.' });
  }
};
