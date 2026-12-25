const EventModel = require('../models/eventModel');
const VolunteerModel = require('../models/volunteerModel');
const { UNITS } = require('../config/constants');
const { logAudit } = require('../utils/auditLogger');
const {
  computeEventScheduledStatus,
  formatIstParts,
  parseIstDateTime
} = require('../utils/eventScheduleHelper');
const NotificationModel = require('../models/notificationModel');
const { notifyUsers, dispatchScheduledNotifications } = require('../services/pushService');
const {
  cacheBumpVersion,
  cacheDel,
  cacheGetOrSet,
  cacheVersion,
  tryAcquireLock
} = require('../config/redis');
const { bumpSyncVersion, getSyncVersion } = require('../utils/syncState');
const {
  DEFAULT_GEOFENCE_RADIUS_M,
  MAX_GEOFENCE_RADIUS_M,
  MIN_GEOFENCE_RADIUS_M,
  normalizeRadiusMeters,
  parseCoordinates
} = require('../utils/geofence');

const VALID_EVENT_STATUSES = ['draft', 'scheduled', 'open', 'live', 'closed', 'cancelled'];
const VALID_SIGNUP_STATUSES = ['pending', 'approved', 'rejected'];

function getTodayYMD() {
  return formatIstParts(new Date()).date;
}

function validateEventPayload(body, isAdmin, scopedUnit) {
  const {
    title,
    event_date,
    start_time,
    end_time,
    venue,
    hours_credit,
    unit_number,
    status,
    schedule_mode,
    open_date,
    open_time,
    signup_opening_at,
    geofence_enabled,
    venue_lat,
    venue_lng,
    geofence_radius_m,
    is_special
  } = body || {};
  const errors = [];

  if (!title || !String(title).trim()) errors.push('Event title is required.');
  if (!event_date || !/^\d{4}-\d{2}-\d{2}$/.test(String(event_date))) {
    errors.push('Valid event date (YYYY-MM-DD) is required.');
  }
  if (!start_time || !/^\d{2}:\d{2}(:\d{2})?$/.test(String(start_time))) {
    errors.push('Valid start time is required.');
  }
  if (!end_time || !/^\d{2}:\d{2}(:\d{2})?$/.test(String(end_time))) {
    errors.push('Valid end time is required.');
  }

  const startDt = parseIstDateTime(event_date, start_time);
  const endDt = parseIstDateTime(event_date, end_time);
  if (start_time && end_time && startDt && endDt && endDt <= startDt) {
    errors.push('End time must be after start time.');
  }
  if (!venue || !String(venue).trim()) errors.push('Venue is required.');

  const hasProvidedHours =
    hours_credit !== undefined && hours_credit !== null && String(hours_credit).trim() !== '';
  let hours = 1;
  if (hasProvidedHours) {
    const parsedHours = parseFloat(hours_credit);
    if (Number.isNaN(parsedHours) || parsedHours <= 0 || parsedHours > 100) {
      errors.push('Event duration must be between 0.5 and 100 if provided.');
    } else {
      hours = parsedHours;
    }
  }

  let effectiveUnit = scopedUnit || null;
  if (isAdmin) {
    if (!unit_number || unit_number === 'ALL') {
      effectiveUnit = null;
    } else if (!UNITS.includes(unit_number)) {
      errors.push('Invalid NSS unit selection.');
    } else {
      effectiveUnit = unit_number;
    }
  }

  let parsedSignupOpeningAt = null;
  const wantsScheduledOpen =
    schedule_mode === 'scheduled' ||
    (schedule_mode !== 'immediate' && Boolean(open_date && open_time));

  if (wantsScheduledOpen) {
    const openDt = parseIstDateTime(open_date, open_time);
    if (!openDt) {
      errors.push('Valid Sign-Up Opening Date & Time (IST) are required when scheduling auto-open.');
    } else if (startDt && openDt >= startDt) {
      errors.push('Scheduled sign-up opening time must be before the event start time.');
    } else {
      parsedSignupOpeningAt = openDt;
    }
  } else if (schedule_mode !== 'immediate' && signup_opening_at) {
    const existingOpen = new Date(signup_opening_at);
    if (!Number.isNaN(existingOpen.getTime())) {
      parsedSignupOpeningAt = existingOpen;
    }
  }

  let effectiveStatus = status || (parsedSignupOpeningAt ? 'scheduled' : 'open');
  if (!VALID_EVENT_STATUSES.includes(effectiveStatus)) {
    errors.push('Invalid event status.');
  } else if (['scheduled', 'open', 'live'].includes(effectiveStatus)) {
    effectiveStatus = computeEventScheduledStatus({
      event_date,
      start_time,
      end_time,
      signup_opening_at: parsedSignupOpeningAt,
      status: effectiveStatus
    });
  }

  const geofenceEnabled = Boolean(geofence_enabled === true || geofence_enabled === 'true');
  const hasLatInput =
    venue_lat !== undefined && venue_lat !== null && String(venue_lat).trim() !== '';
  const hasLngInput =
    venue_lng !== undefined && venue_lng !== null && String(venue_lng).trim() !== '';
  const parsedCoords = parseCoordinates(venue_lat, venue_lng);
  const parsedRadius = normalizeRadiusMeters(geofence_radius_m);

  if (geofenceEnabled) {
    if (!parsedCoords.valid) {
      errors.push('Valid Venue Latitude and Longitude are required when Geo-Fenced Attendance is enabled.');
    }
    if (parsedRadius === null) {
      errors.push(
        `Geo-fence radius must be between ${MIN_GEOFENCE_RADIUS_M}m and ${MAX_GEOFENCE_RADIUS_M}m.`
      );
    }
  } else {
    if ((hasLatInput || hasLngInput) && !parsedCoords.valid) {
      errors.push('Venue coordinates must be valid Latitude (-90..90) and Longitude (-180..180).');
    }
    if (parsedRadius === null) {
      errors.push(
        `Geo-fence radius must be between ${MIN_GEOFENCE_RADIUS_M}m and ${MAX_GEOFENCE_RADIUS_M}m.`
      );
    }
  }

  return {
    errors,
    hours,
    effectiveUnit,
    effectiveStatus,
    signupOpeningAt: parsedSignupOpeningAt,
    isSpecial: Boolean(is_special === true || is_special === 'true'),
    geofenceEnabled,
    venueLat: parsedCoords.valid ? parsedCoords.lat : null,
    venueLng: parsedCoords.valid ? parsedCoords.lng : null,
    geofenceRadiusM: parsedRadius || DEFAULT_GEOFENCE_RADIUS_M
  };
}

function assertEventManageScope(event, req) {
  if (!event) {
    return { ok: false, status: 404, error: 'Event not found.' };
  }
  if (req.scopedUnit && event.unit_number !== req.scopedUnit) {
    return {
      ok: false,
      status: 403,
      error: `Access denied: coordinators can only manage events belonging to ${req.scopedUnit}.`
    };
  }
  return { ok: true };
}

exports.listManagerEvents = async (req, res) => {
  try {
    await dispatchScheduledNotifications().catch((err) =>
      console.error('List Manager Scheduled Dispatch Error:', err?.message || err)
    );
    const events = await EventModel.listForManager({
      scopedUnit: req.scopedUnit,
      status: req.query.status || '',
      unit: req.query.unit || ''
    });
    const isAdmin = req.user.role === 'admin';
    const enriched = events.map((ev) => ({
      ...ev,
      canManage: isAdmin || ev.unit_number === req.scopedUnit
    }));
    return res.json({ success: true, events: enriched });
  } catch (err) {
    console.error('List Manager Events Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load events.' });
  }
};

exports.createEvent = async (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const {
    errors,
    hours,
    effectiveUnit,
    effectiveStatus,
    signupOpeningAt,
    isSpecial,
    geofenceEnabled,
    venueLat,
    venueLng,
    geofenceRadiusM
  } = validateEventPayload(req.body, isAdmin, req.scopedUnit);

  if (errors.length > 0) {
    return res.status(400).json({ success: false, error: errors[0], errors });
  }

  try {
    const newId = await EventModel.create({
      title: req.body.title,
      description: req.body.description,
      event_date: req.body.event_date,
      start_time: req.body.start_time,
      end_time: req.body.end_time,
      venue: req.body.venue,
      hours_credit: hours,
      unit_number: effectiveUnit,
      signup_opening_at: signupOpeningAt,
      status: effectiveStatus,
      is_special: isSpecial,
      geofence_enabled: geofenceEnabled,
      venue_lat: venueLat,
      venue_lng: venueLng,
      geofence_radius_m: geofenceRadiusM,
      created_by: req.user.id
    });

    const event = await EventModel.findById(newId, { skipSync: true });
    await Promise.allSettled([
      cacheBumpVersion('events'),
      cacheBumpVersion('cal'),
      cacheBumpVersion('dash')
    ]);
    await bumpSyncVersion().catch(() => {});
    await logAudit(
      'CREATE_EVENT',
      req.user.username || req.user.email,
      `Created event #${newId} (${event.title}) for ${event.unit_number || 'ALL UNITS'}`
    );

    if (event.status === 'open' || event.status === 'live') {
      try {
        await dispatchScheduledNotifications();
      } catch (pushErr) {
        console.error('Event Dispatch Push Error:', pushErr?.message || pushErr);
      }
    }

    return res.status(201).json({ success: true, event: { ...event, canManage: true } });
  } catch (err) {
    console.error('Create Event Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to create event.' });
  }
};

exports.updateEvent = async (req, res) => {
  const isAdmin = req.user.role === 'admin';
  try {
    const existing = await EventModel.findById(req.params.id);
    const scopeCheck = assertEventManageScope(existing, req);
    if (!scopeCheck.ok) {
      return res.status(scopeCheck.status).json({ success: false, error: scopeCheck.error });
    }

    const {
      errors,
      hours,
      effectiveUnit,
      effectiveStatus,
      signupOpeningAt,
      isSpecial,
      geofenceEnabled,
      venueLat,
      venueLng,
      geofenceRadiusM
    } = validateEventPayload({ ...existing, ...req.body }, isAdmin, req.scopedUnit);
    if (errors.length > 0) {
      return res.status(400).json({ success: false, error: errors[0], errors });
    }

    await EventModel.update(existing.id, {
      title: req.body.title ?? existing.title,
      description: req.body.description !== undefined ? req.body.description : existing.description,
      event_date: req.body.event_date ?? existing.event_date,
      start_time: req.body.start_time ?? existing.start_time,
      end_time: req.body.end_time ?? existing.end_time,
      venue: req.body.venue ?? existing.venue,
      hours_credit: hours,
      unit_number: effectiveUnit,
      signup_opening_at: signupOpeningAt,
      status: effectiveStatus,
      is_special: isSpecial,
      geofence_enabled: geofenceEnabled,
      venue_lat: venueLat,
      venue_lng: venueLng,
      geofence_radius_m: geofenceRadiusM
    });

    const updated = await EventModel.findById(existing.id, { skipSync: true });
    await Promise.allSettled([
      cacheDel(`nss:qr:${existing.id}`),
      cacheBumpVersion('events'),
      cacheBumpVersion('cal'),
      cacheBumpVersion('dash')
    ]);
    await bumpSyncVersion().catch(() => {});
    await logAudit(
      'UPDATE_EVENT',
      req.user.username || req.user.email,
      `Updated event #${existing.id} (${updated.title})`
    );
    if (updated.status === 'open' || updated.status === 'live') {
      try {
        await dispatchScheduledNotifications();
      } catch (pushErr) {
        console.error('Event Dispatch Push Error:', pushErr?.message || pushErr);
      }
    }
    return res.json({ success: true, event: { ...updated, canManage: true } });
  } catch (err) {
    console.error('Update Event Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update event.' });
  }
};

exports.updateEventStatus = async (req, res) => {
  const { status } = req.body || {};
  if (!VALID_EVENT_STATUSES.includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid event status.' });
  }

  try {
    const existing = await EventModel.findById(req.params.id, { skipSync: true });
    const scopeCheck = assertEventManageScope(existing, req);
    if (!scopeCheck.ok) {
      return res.status(scopeCheck.status).json({ success: false, error: scopeCheck.error });
    }

    if (['scheduled', 'open', 'live'].includes(status)) {
      const evaluated = computeEventScheduledStatus({ ...existing, status });
      if (evaluated === 'closed') {
        return res.status(400).json({
          success: false,
          error: 'Event end time has already passed (IST). Edit the event date or end time to reopen it.'
        });
      }
      if (status === 'scheduled' && !existing.signup_opening_at) {
        return res.status(400).json({
          success: false,
          error: 'Set a Sign-Up Opening Date & Time in Edit Event before setting status to Scheduled.'
        });
      }
    }

    const resetOpenNotification =
      status === 'draft' ||
      status === 'scheduled' ||
      (status === 'open' && existing.status !== 'open');
    const resetLiveNotification =
      status === 'draft' ||
      status === 'scheduled' ||
      (status === 'live' && existing.status !== 'live');

    await EventModel.updateStatus(existing.id, status, {
      resetOpenNotification,
      resetLiveNotification
    });
    await Promise.allSettled([
      cacheDel(`nss:qr:${existing.id}`),
      cacheBumpVersion('events'),
      cacheBumpVersion('cal'),
      cacheBumpVersion('dash')
    ]);
    await bumpSyncVersion().catch(() => {});
    await logAudit(
      'EVENT_STATUS_CHANGE',
      req.user.username || req.user.email,
      `Changed event #${existing.id} status to ${status}`
    );
    if (status === 'open' || status === 'live') {
      try {
        await dispatchScheduledNotifications();
      } catch (pushErr) {
        console.error('Event Dispatch Push Error:', pushErr?.message || pushErr);
      }
    }
    return res.json({ success: true, status });
  } catch (err) {
    console.error('Event Status Change Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update event status.' });
  }
};

exports.deleteEvent = async (req, res) => {
  try {
    const existing = await EventModel.findById(req.params.id);
    const scopeCheck = assertEventManageScope(existing, req);
    if (!scopeCheck.ok) {
      return res.status(scopeCheck.status).json({ success: false, error: scopeCheck.error });
    }

    await EventModel.remove(existing.id);
    await Promise.allSettled([
      cacheDel(`nss:qr:${existing.id}`),
      cacheBumpVersion('events'),
      cacheBumpVersion('cal'),
      cacheBumpVersion('dash')
    ]);
    await bumpSyncVersion().catch(() => {});
    await logAudit(
      'DELETE_EVENT',
      req.user.username || req.user.email,
      `Deleted event #${existing.id} (${existing.title})`
    );
    return res.json({ success: true });
  } catch (err) {
    console.error('Delete Event Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete event.' });
  }
};

exports.listEventSignups = async (req, res) => {
  try {
    const existing = await EventModel.findById(req.params.id);
    const scopeCheck = assertEventManageScope(existing, req);
    if (!scopeCheck.ok) {
      return res.status(scopeCheck.status).json({ success: false, error: scopeCheck.error });
    }

    const signups = await EventModel.listSignups(existing.id);
    return res.json({ success: true, event: existing, signups });
  } catch (err) {
    console.error('List Signups Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load signups.' });
  }
};

exports.updateSignupStatus = async (req, res) => {
  const { status } = req.body || {};
  if (!VALID_SIGNUP_STATUSES.includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid signup status.' });
  }

  try {
    const existing = await EventModel.findById(req.params.id);
    const scopeCheck = assertEventManageScope(existing, req);
    if (!scopeCheck.ok) {
      return res.status(scopeCheck.status).json({ success: false, error: scopeCheck.error });
    }

    const ok = await EventModel.updateSignupStatus(existing.id, req.params.signupId, status);
    if (!ok) {
      return res.status(404).json({ success: false, error: 'Signup record not found.' });
    }
    await cacheBumpVersion('events').catch(() => {});
    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    await logAudit(
      'EVENT_SIGNUP_DECISION',
      req.user.username || req.user.email,
      `Set signup #${req.params.signupId} on event #${existing.id} to ${status}`
    );

    if (status === 'approved' || status === 'rejected') {
      try {
        const volUserId = await NotificationModel.getUserIdBySignupId(req.params.signupId);
        if (volUserId) {
          const isLiveNow = existing.status === 'live';
          await notifyUsers({
            userIds: [volUserId],
            category: 'event',
            title: status === 'approved' ? 'Event Sign-up Approved' : 'Event Sign-up Not Approved',
            body:
              status === 'approved'
                ? isLiveNow
                  ? `"${existing.title}" is LIVE right now — your sign-up is approved. Open QR Attendance to check in!`
                  : `Your sign-up for "${existing.title}" (${existing.event_date}) has been approved.`
                : `Your sign-up for "${existing.title}" was not approved.`,
            url: status === 'approved' ? '/volunteer/checkin' : '/volunteer/events',
            tag: `signup-${req.params.signupId}-${status}`
          });
        }
      } catch (pushErr) {
        console.error('Signup Decision Push Error:', pushErr.message);
      }
    }
    return res.json({ success: true, status });
  } catch (err) {
    console.error('Update Signup Status Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update signup status.' });
  }
};

exports.bulkUpdateSignupStatus = async (req, res) => {
  const { signupIds, status } = req.body || {};
  if (!Array.isArray(signupIds) || signupIds.length === 0) {
    return res.status(400).json({ success: false, error: 'Select at least one signup.' });
  }
  if (!VALID_SIGNUP_STATUSES.includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid signup status.' });
  }

  try {
    const existing = await EventModel.findById(req.params.id);
    const scopeCheck = assertEventManageScope(existing, req);
    if (!scopeCheck.ok) {
      return res.status(scopeCheck.status).json({ success: false, error: scopeCheck.error });
    }

    const count = await EventModel.bulkUpdateSignupStatus(existing.id, signupIds, status);
    await cacheBumpVersion('events').catch(() => {});
    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});
    await logAudit(
      'EVENT_SIGNUP_BULK',
      req.user.username || req.user.email,
      `Bulk set ${count} signups on event #${existing.id} to ${status}`
    );

    if ((status === 'approved' || status === 'rejected') && count > 0) {
      try {
        const volUserIds = await NotificationModel.getUserIdsBySignupIds(signupIds);
        if (volUserIds.length > 0) {
          const isLiveNow = existing.status === 'live';
          await notifyUsers({
            userIds: volUserIds,
            category: 'event',
            title: status === 'approved' ? 'Event Sign-up Approved' : 'Event Sign-up Not Approved',
            body:
              status === 'approved'
                ? isLiveNow
                  ? `"${existing.title}" is LIVE right now — your sign-up is approved. Open QR Attendance to check in!`
                  : `Your sign-up for "${existing.title}" (${existing.event_date}) has been approved.`
                : `Your sign-up for "${existing.title}" was not approved.`,
            url: status === 'approved' ? '/volunteer/checkin' : '/volunteer/events',
            tag: `signup-bulk-${existing.id}-${status}`
          });
        }
      } catch (pushErr) {
        console.error('Bulk Signup Push Error:', pushErr.message);
      }
    }
    return res.json({ success: true, updatedCount: count });
  } catch (err) {
    console.error('Bulk Signup Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to bulk update signups.' });
  }
};

// --- Volunteer Endpoints ---

exports.listVolunteerEvents = async (req, res) => {
  try {
    try {
      const acquired = await tryAcquireLock('nss:lock:notif_dispatch', 30);
      if (acquired) {
        await dispatchScheduledNotifications();
      }
    } catch (pushErr) {
      console.error('Volunteer Events Dispatch Error:', pushErr?.message || pushErr);
    }

    const syncVer = await getSyncVersion();
    const volunteer = await cacheGetOrSet(`nss:vol:sv${syncVer}:by_user:${req.user.id}`, 60, () =>
      VolunteerModel.findByUserId(req.user.id)
    );
    if (!volunteer) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    const eventsVer = await cacheVersion('events');
    const events = await cacheGetOrSet(`nss:events:sv${syncVer}:v${eventsVer}:vol:${volunteer.id}`, 20, () =>
      EventModel.listForVolunteer(volunteer)
    );
    return res.json({ success: true, volunteerUnit: volunteer.unit_number, events });
  } catch (err) {
    console.error('List Volunteer Events Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load events.' });
  }
};

exports.signupForEvent = async (req, res) => {
  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer || volunteer.status !== 'active') {
      return res.status(403).json({ success: false, error: 'Only active volunteers can sign up for events.' });
    }

    const event = await EventModel.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }

    if (event.unit_number && event.unit_number !== volunteer.unit_number) {
      return res.status(403).json({
        success: false,
        error: `This event is restricted to ${event.unit_number}.`
      });
    }

    if (!['open', 'live'].includes(event.status)) {
      const msg =
        event.status === 'scheduled' && event.signup_opening_display
          ? `Sign-ups for this event will open automatically on ${event.signup_opening_display}.`
          : `Sign-up is not open for this event (current status: ${event.status}).`;
      return res.status(400).json({
        success: false,
        error: msg
      });
    }

    if (event.event_date < getTodayYMD()) {
      return res.status(400).json({
        success: false,
        error: 'Cannot sign up for past events.'
      });
    }

    const existingSignup = await EventModel.findSignup(event.id, volunteer.id);
    if (existingSignup) {
      return res.status(409).json({
        success: false,
        error: `You have already signed up for this event (status: ${existingSignup.status}).`
      });
    }

    const signupId = await EventModel.createSignup(event.id, volunteer.id);
    await Promise.allSettled([cacheBumpVersion('events'), cacheBumpVersion('dash')]);
    await bumpSyncVersion().catch(() => {});
    try {
      const targetStaffIds = event.unit_number
        ? await NotificationModel.getUnitLeaderUserIds(event.unit_number)
        : [
            ...(await NotificationModel.getUnitLeaderUserIds(volunteer.unit_number)),
            ...(await NotificationModel.getAdminUserIds())
          ];
      if (targetStaffIds.length > 0) {
        const staffPath = event.unit_number ? '/coordinator/events' : '/admin/events';
        await notifyUsers({
          userIds: targetStaffIds,
          category: 'event',
          title: 'New Event Sign-up Request',
          body: `${req.user.name || 'A volunteer'} (${volunteer.unit_number}) signed up for "${event.title}".`,
          url: staffPath,
          tag: `new-signup-${event.id}`
        });
      }
    } catch (pushErr) {
      console.error('Volunteer Signup Push Error:', pushErr.message);
    }
    return res.status(201).json({
      success: true,
      signupId,
      status: 'pending',
      message: 'Signed up successfully! Awaiting coordinator approval.'
    });
  } catch (err) {
    console.error('Volunteer Signup Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to sign up for event.' });
  }
};

exports.cancelVolunteerSignup = async (req, res) => {
  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    const event = await EventModel.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, error: 'Event not found.' });
    }

    if (event.event_date < getTodayYMD() || ['live', 'closed'].includes(event.status)) {
      return res.status(400).json({
        success: false,
        error: 'Cannot cancel sign-up once an event is live, closed, or in the past.'
      });
    }

    const cancelled = await EventModel.cancelSignup(event.id, volunteer.id);
    if (!cancelled) {
      return res.status(404).json({ success: false, error: 'Sign-up not found.' });
    }
    await Promise.allSettled([cacheBumpVersion('events'), cacheBumpVersion('dash')]);
    await bumpSyncVersion().catch(() => {});

    return res.json({ success: true, message: 'Event sign-up cancelled.' });
  } catch (err) {
    console.error('Cancel Signup Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to cancel sign-up.' });
  }
};
