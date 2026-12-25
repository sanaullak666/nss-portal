const crypto = require('crypto');
const QRCode = require('qrcode');
const db = require('../config/database');
const EventModel = require('../models/eventModel');
const VolunteerModel = require('../models/volunteerModel');
const AttendanceReportModel = require('../models/attendanceReportModel');
const { generateLiveToken, verifyLiveToken } = require('../utils/qrToken');
const { exportEventAttendanceToExcel } = require('../utils/excelExporter');
const { logAudit } = require('../utils/auditLogger');
const NotificationModel = require('../models/notificationModel');
const { notifyUsers } = require('../services/pushService');
const { evaluateGeofence } = require('../utils/geofence');
const {
  cacheBumpVersion,
  cacheDel,
  cacheGetJson,
  cacheGetOrSet,
  cacheSetJson
} = require('../config/redis');
const { bumpSyncVersion } = require('../utils/syncState');

function assertEventScope(event, req) {
  if (!event) return { ok: false, status: 404, error: 'Event not found.' };
  if (req.scopedUnit && event.unit_number !== req.scopedUnit) {
    return {
      ok: false,
      status: 403,
      error: `Access denied: coordinators can only manage attendance for ${req.scopedUnit}.`
    };
  }
  return { ok: true };
}

exports.getLiveQrToken = async (req, res) => {
  try {
    const cachedQr = await cacheGetJson(`nss:qr:${req.params.id}`);
    if (cachedQr && cachedQr.event) {
      const scope = assertEventScope(cachedQr.event, req);
      if (!scope.ok) return res.status(scope.status).json({ success: false, error: scope.error });
      return res.json({ success: true, ...cachedQr });
    }

    const event = await EventModel.findById(req.params.id, { includeSecret: true });
    const scope = assertEventScope(event, req);
    if (!scope.ok) return res.status(scope.status).json({ success: false, error: scope.error });

    const token = generateLiveToken(event.qr_secret, event.id);
    const qrDataUrl = await QRCode.toDataURL(token.payload, { width: 280, margin: 2 });

    const payload = {
      event: {
        id: event.id,
        title: event.title,
        event_date: event.event_date,
        start_time: event.start_time,
        end_time: event.end_time,
        venue: event.venue,
        hours_credit: event.hours_credit,
        unit_number: event.unit_number,
        status: event.status,
        geofence_enabled: Boolean(event.geofence_enabled),
        venue_lat: event.venue_lat,
        venue_lng: event.venue_lng,
        geofence_radius_m: event.geofence_radius_m
      },
      code: token.code,
      qrDataUrl,
      expiresInSeconds: token.expiresInSeconds
    };
    await cacheSetJson(`nss:qr:${event.id}`, payload, 60).catch(() => {});

    return res.json({
      success: true,
      ...payload
    });
  } catch (err) {
    console.error('Get Live QR Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate live QR token.' });
  }
};

exports.regenerateLiveQrToken = async (req, res) => {
  try {
    const event = await EventModel.findById(req.params.id, { skipSync: true });
    const scope = assertEventScope(event, req);
    if (!scope.ok) return res.status(scope.status).json({ success: false, error: scope.error });

    const newSecret = crypto.randomBytes(32).toString('hex');
    await db.query('UPDATE events SET qr_secret = ? WHERE id = ?', [newSecret, event.id]);

    const token = generateLiveToken(newSecret, event.id);
    const qrDataUrl = await QRCode.toDataURL(token.payload, { width: 280, margin: 2 });

    const payload = {
      event: {
        id: event.id,
        title: event.title,
        event_date: event.event_date,
        start_time: event.start_time,
        end_time: event.end_time,
        venue: event.venue,
        hours_credit: event.hours_credit,
        unit_number: event.unit_number,
        status: event.status,
        geofence_enabled: Boolean(event.geofence_enabled),
        venue_lat: event.venue_lat,
        venue_lng: event.venue_lng,
        geofence_radius_m: event.geofence_radius_m
      },
      code: token.code,
      qrDataUrl,
      expiresInSeconds: token.expiresInSeconds
    };
    await cacheSetJson(`nss:qr:${event.id}`, payload, 60).catch(() => {});

    await bumpSyncVersion().catch(() => {});

    await logAudit(
      'REGENERATE_EVENT_QR',
      req.user.username || req.user.email,
      `Regenerated live attendance QR/code for event #${event.id} (${event.title})`
    );

    return res.json({
      success: true,
      ...payload
    });
  } catch (err) {
    console.error('Regenerate Live QR Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to regenerate attendance code.' });
  }
};

exports.listEventAttendance = async (req, res) => {
  try {
    const event = await EventModel.findById(req.params.id);
    const scope = assertEventScope(event, req);
    if (!scope.ok) return res.status(scope.status).json({ success: false, error: scope.error });

    const [rows] = await db.query(
      `SELECT v.id AS volunteer_id, v.unit_number, v.department, v.total_hours,
              u.name AS volunteer_name, u.email AS volunteer_email,
              r.registration_id AS reg_code, r.univ_reg_no,
              s.id AS signup_id, s.status AS signup_status,
              a.id AS attendance_id, a.checkin_time, a.method, a.verified, a.verified_by,
              a.checkin_distance_m, a.geofence_verified
       FROM event_signups s
       JOIN volunteers v ON v.id = s.volunteer_id
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       LEFT JOIN attendance a ON a.event_id = s.event_id AND a.volunteer_id = s.volunteer_id
       WHERE s.event_id = ? AND s.status = 'approved'
       ORDER BY u.name ASC`,
      [event.id]
    );

    return res.json({ success: true, event, rows });
  } catch (err) {
    console.error('List Attendance Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load attendance list.' });
  }
};

exports.markManualAttendance = async (req, res) => {
  const { volunteerId, verifyNow = true } = req.body || {};
  if (!volunteerId) {
    return res.status(400).json({ success: false, error: 'volunteerId is required.' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: evRows } = await client.query('SELECT * FROM events WHERE id = $1', [req.params.id]);
    const event = evRows[0];
    const scope = assertEventScope(event, req);
    if (!scope.ok) {
      await client.query('ROLLBACK');
      return res.status(scope.status).json({ success: false, error: scope.error });
    }

    const { rows: signupRows } = await client.query(
      "SELECT * FROM event_signups WHERE event_id = $1 AND volunteer_id = $2 AND status = 'approved' LIMIT 1",
      [event.id, volunteerId]
    );
    if (signupRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        error: 'Volunteer does not have an approved sign-up for this event.'
      });
    }

    const { rows: existingAtt } = await client.query(
      'SELECT * FROM attendance WHERE event_id = $1 AND volunteer_id = $2 FOR UPDATE',
      [event.id, volunteerId]
    );

    let attId;
    let shouldCreditHours = false;

    if (existingAtt.length === 0) {
      const { rows: ins } = await client.query(
        `INSERT INTO attendance (event_id, volunteer_id, method, verified, verified_by)
         VALUES ($1, $2, 'manual', $3, $4)
         RETURNING id`,
        [event.id, volunteerId, Boolean(verifyNow), verifyNow ? req.user.id : null]
      );
      attId = ins[0].id;
      shouldCreditHours = Boolean(verifyNow);
    } else {
      attId = existingAtt[0].id;
      if (verifyNow && !existingAtt[0].verified) {
        await client.query(
          'UPDATE attendance SET verified = TRUE, verified_by = $1 WHERE id = $2',
          [req.user.id, attId]
        );
        shouldCreditHours = true;
      }
    }

    if (shouldCreditHours) {
      await client.query(
        'UPDATE volunteers SET total_hours = total_hours + $1 WHERE id = $2',
        [event.hours_credit, volunteerId]
      );
    }

    await client.query('COMMIT');
    await Promise.allSettled([
      cacheBumpVersion('events'),
      cacheBumpVersion('dash')
    ]);
    await bumpSyncVersion().catch(() => {});
    await logAudit(
      'MANUAL_ATTENDANCE',
      req.user.username || req.user.email,
      `Marked manual attendance for volunteer #${volunteerId} on event #${event.id} (verified=${Boolean(verifyNow)})`
    );

    try {
      const volUserId = await NotificationModel.getVolunteerUserIdByVolunteerId(volunteerId);
      if (volUserId) {
        await notifyUsers({
          userIds: [volUserId],
          category: 'attendance',
          title: verifyNow ? 'Attendance Marked & Verified' : 'Attendance Recorded',
          body: verifyNow
            ? `Your attendance for "${event.title}" has been verified.`
            : `Your attendance for "${event.title}" was recorded and is awaiting verification.`,
          url: '/volunteer/attendance-report',
          tag: `att-${event.id}`
        });
      }
    } catch (pushErr) {
      console.error('Manual Attendance Push Error:', pushErr.message);
    }

    return res.json({ success: true, attendanceId: attId });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Manual Attendance Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to mark manual attendance.' });
  } finally {
    client.release();
  }
};

exports.verifyAttendance = async (req, res) => {
  const { verified } = req.body || {};
  const targetVerified = Boolean(verified);

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: evRows } = await client.query('SELECT * FROM events WHERE id = $1', [req.params.id]);
    const event = evRows[0];
    const scope = assertEventScope(event, req);
    if (!scope.ok) {
      await client.query('ROLLBACK');
      return res.status(scope.status).json({ success: false, error: scope.error });
    }

    const { rows: attRows } = await client.query(
      'SELECT * FROM attendance WHERE id = $1 AND event_id = $2 FOR UPDATE',
      [req.params.attendanceId, event.id]
    );
    if (attRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, error: 'Attendance record not found.' });
    }

    const att = attRows[0];
    if (att.verified === targetVerified) {
      await client.query('COMMIT');
      return res.json({ success: true, verified: targetVerified, changed: false });
    }

    await client.query(
      'UPDATE attendance SET verified = $1, verified_by = $2 WHERE id = $3',
      [targetVerified, targetVerified ? req.user.id : null, att.id]
    );

    if (targetVerified) {
      await client.query(
        'UPDATE volunteers SET total_hours = total_hours + $1 WHERE id = $2',
        [event.hours_credit, att.volunteer_id]
      );
    } else {
      await client.query(
        'UPDATE volunteers SET total_hours = GREATEST(0, total_hours - $1) WHERE id = $2',
        [event.hours_credit, att.volunteer_id]
      );
    }

    await client.query('COMMIT');
    await Promise.allSettled([
      cacheBumpVersion('events'),
      cacheBumpVersion('dash')
    ]);
    await bumpSyncVersion().catch(() => {});
    await logAudit(
      'VERIFY_ATTENDANCE',
      req.user.username || req.user.email,
      `Set attendance #${att.id} on event #${event.id} verified=${targetVerified}`
    );

    try {
      const volUserId = await NotificationModel.getVolunteerUserIdByVolunteerId(att.volunteer_id);
      if (volUserId) {
        await notifyUsers({
          userIds: [volUserId],
          category: 'attendance',
          title: targetVerified ? 'Attendance Verified' : 'Attendance Unverified',
          body: targetVerified
            ? `Your attendance for "${event.title}" has been verified.`
            : `Verification for "${event.title}" attendance was removed by staff.`,
          url: '/volunteer/attendance-report',
          tag: `att-verify-${event.id}`
        });
      }
    } catch (pushErr) {
      console.error('Verify Attendance Push Error:', pushErr.message);
    }

    return res.json({ success: true, verified: targetVerified, changed: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Verify Attendance Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update attendance verification.' });
  } finally {
    client.release();
  }
};

exports.exportEventAttendance = async (req, res) => {
  try {
    const event = await EventModel.findById(req.params.id);
    const scope = assertEventScope(event, req);
    if (!scope.ok) return res.status(scope.status).json({ success: false, error: scope.error });

    const [rows] = await db.query(
      `SELECT r.registration_id AS reg_code, r.univ_reg_no, u.name AS volunteer_name,
              u.email AS volunteer_email, v.unit_number, v.department,
              a.checkin_time, a.method, a.verified
       FROM event_signups s
       JOIN volunteers v ON v.id = s.volunteer_id
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       LEFT JOIN attendance a ON a.event_id = s.event_id AND a.volunteer_id = s.volunteer_id
       WHERE s.event_id = ? AND s.status = 'approved'
       ORDER BY u.name ASC`,
      [event.id]
    );

    await exportEventAttendanceToExcel(event, rows, res);
  } catch (err) {
    console.error('Export Attendance Excel Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to export attendance.' });
  }
};

exports.volunteerQrCheckin = async (req, res) => {
  const { qrPayload, eventId, code, lat, lng, location } = req.body || {};
  const userLat = lat !== undefined ? lat : location?.lat;
  const userLng = lng !== undefined ? lng : location?.lng;

  let parsedEventId = eventId ? Number(eventId) : null;
  let parsedCode = code ? String(code).replace(/\s+/g, '').trim() : null;
  let parsedSig = null;
  let parsedWindow = null;

  if (qrPayload) {
    try {
      const obj = typeof qrPayload === 'string' ? JSON.parse(qrPayload.trim()) : qrPayload;
      parsedEventId = Number(obj.eventId);
      parsedCode = obj.code ? String(obj.code).replace(/\s+/g, '').trim() : parsedCode;
      parsedSig = obj.sig ? String(obj.sig).trim() : null;
      parsedWindow = obj.window !== undefined && obj.window !== null ? Number(obj.window) : null;
    } catch (e) {
      return res.status(400).json({ success: false, error: 'Invalid QR code format.' });
    }
  }

  if (!parsedEventId || (!parsedCode && !parsedSig)) {
    return res.status(400).json({
      success: false,
      error: 'Please scan a valid event QR code or select the live event and enter the 6-digit code.'
    });
  }

  let client;
  try {
    const volunteer = await cacheGetOrSet(`nss:vol:by_user:${req.user.id}`, 60, () =>
      VolunteerModel.findByUserId(req.user.id)
    );
    if (!volunteer || volunteer.status !== 'active') {
      return res.status(403).json({ success: false, error: 'Active volunteer profile required.' });
    }

    const event = await EventModel.findById(parsedEventId, { includeSecret: true, skipSync: true });
    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }

    if (event.status !== 'live') {
      return res.status(400).json({
        success: false,
        error: `Check-in is only allowed while the event is LIVE (current status: ${event.status}).`
      });
    }

    const signup = await EventModel.findSignup(event.id, volunteer.id);
    if (!signup || signup.status !== 'approved') {
      return res.status(403).json({
        success: false,
        error: 'Your sign-up for this event must be approved before checking in.'
      });
    }

    const validToken = verifyLiveToken(event.qr_secret, event.id, {
      code: parsedCode,
      sig: parsedSig,
      window: parsedWindow
    });

    if (!validToken) {
      return res.status(400).json({
        success: false,
        error: 'QR code or 6-digit code is invalid or expired. Please scan the current code.'
      });
    }

    let geoCheck = null;
    if (event.geofence_enabled) {
      geoCheck = evaluateGeofence({
        venueLat: event.venue_lat,
        venueLng: event.venue_lng,
        radiusMeters: event.geofence_radius_m,
        userLat,
        userLng
      });
      if (!geoCheck.ok) {
        return res.status(geoCheck.status).json({
          success: false,
          code: geoCheck.code,
          distanceMeters: geoCheck.distanceMeters ?? null,
          radiusMeters: geoCheck.radiusMeters,
          error: geoCheck.error
        });
      }
    }

    client = await db.pool.connect();
    await client.query('BEGIN');

    const { rows: existing } = await client.query(
      'SELECT id FROM attendance WHERE event_id = $1 AND volunteer_id = $2 FOR UPDATE',
      [event.id, volunteer.id]
    );
    if (existing.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        error: 'You have already checked in for this event.'
      });
    }

    // Approved volunteers with a valid live QR/code are verified immediately; staff can still unverify later.
    const { rows: ins } = await client.query(
      `INSERT INTO attendance (event_id, volunteer_id, method, verified, checkin_lat, checkin_lng, checkin_distance_m, geofence_verified)
       VALUES ($1, $2, 'qr', TRUE, $3, $4, $5, $6)
       RETURNING id`,
      [
        event.id,
        volunteer.id,
        geoCheck ? geoCheck.userLat : null,
        geoCheck ? geoCheck.userLng : null,
        geoCheck ? geoCheck.distanceMeters : null,
        Boolean(geoCheck)
      ]
    );

    await client.query(
      'UPDATE volunteers SET total_hours = total_hours + $1 WHERE id = $2',
      [event.hours_credit, volunteer.id]
    );

    await client.query('COMMIT');

    await Promise.allSettled([
      cacheBumpVersion('events'),
      cacheBumpVersion('dash'),
      cacheDel(`nss:vol:by_user:${req.user.id}`),
      logAudit(
        'QR_CHECKIN_AUTO_VERIFIED',
        req.user.username || req.user.email,
        `Volunteer #${volunteer.id} checked in via QR/code for event #${event.id} (${event.title})${
          geoCheck ? ` [geo-verified ${geoCheck.distanceMeters}m/${geoCheck.radiusMeters}m]` : ''
        }; auto-verified`
      ),
      notifyUsers({
        userIds: [req.user.id],
        category: 'attendance',
        title: 'Attendance Checked In & Verified',
        body: `Your attendance for "${event.title}" has been checked in and verified.`,
        url: '/volunteer/attendance-report',
        dedupKey: `qr-checkin-${event.id}-${volunteer.id}`,
        tag: `att-${event.id}`
      }).catch((pushErr) => {
        console.error('QR Check-in Push Error:', pushErr?.message || pushErr);
      })
    ]);
    await bumpSyncVersion().catch(() => {});

    return res.status(201).json({
      success: true,
      attendanceId: ins[0].id,
      eventTitle: event.title,
      verified: true,
      geofenceVerified: Boolean(geoCheck),
      distanceMeters: geoCheck ? geoCheck.distanceMeters : null,
      message: geoCheck
        ? `Checked in & attendance verified (${geoCheck.distanceMeters}m from venue)!`
        : 'Checked in & attendance verified!'
    });
  } catch (err) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackErr) {}
    }
    if (err.code === '23505') {
      return res.status(409).json({
        success: false,
        error: 'You have already checked in for this event.'
      });
    }
    console.error('QR Check-in Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to process QR check-in.' });
  } finally {
    if (client) client.release();
  }
};

exports.listMyAttendance = async (req, res) => {
  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    const [records] = await db.query(
      `SELECT a.id, a.event_id, a.checkin_time, a.method, a.verified,
              a.checkin_distance_m, a.geofence_verified,
              e.title, e.event_date, e.start_time, e.end_time, e.venue, e.hours_credit, e.geofence_enabled
       FROM attendance a
       JOIN events e ON e.id = a.event_id
       WHERE a.volunteer_id = ?
       ORDER BY a.checkin_time DESC`,
      [volunteer.id]
    );

    const report = await AttendanceReportModel.buildReport(
      {
        scopedUnit: volunteer.unit_number,
        singleVolunteerScopeId: volunteer.id,
        volunteerId: volunteer.id
      },
      { includeHistory: true }
    );
    const vRow = report.volunteerReports[0] || {};

    return res.json({
      success: true,
      totalHours: parseFloat(volunteer.total_hours || 0),
      attendanceSummary: {
        totalEvents: vRow.totalEvents || 0,
        attendedEvents: vRow.attendedEvents || 0,
        missedEvents: vRow.missedEvents || 0,
        notMarkedEvents: vRow.notMarkedEvents || 0,
        attendancePercentage: vRow.attendancePercentage || 0,
        hasAttendanceData: Boolean(vRow.hasAttendanceData)
      },
      records
    });
  } catch (err) {
    console.error('List My Attendance Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load attendance history.' });
  }
};
