const db = require('../config/database');
const EventModel = require('../models/eventModel');
const VolunteerModel = require('../models/volunteerModel');
const OdModel = require('../models/odModel');
const { computeWindowState, parseIstDateTime } = require('../utils/odHelper');
const { logAudit } = require('../utils/auditLogger');
const NotificationModel = require('../models/notificationModel');
const { notifyUsers, dispatchScheduledNotifications } = require('../services/pushService');
const { cacheBumpVersion } = require('../config/redis');
const { bumpSyncVersion } = require('../utils/syncState');

exports.listSelectableEvents = async (req, res) => {
  try {
    const events = await OdModel.listSelectableEvents({
      search: req.query.search || ''
    });
    return res.json({ success: true, events });
  } catch (err) {
    console.error('OD List Selectable Events Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load existing events.' });
  }
};

exports.getEventEligibility = async (req, res) => {
  const eventId = Number(req.params.eventId);
  if (!Number.isInteger(eventId) || eventId <= 0) {
    return res.status(400).json({ success: false, error: 'Valid event ID is required.' });
  }

  try {
    const details = await OdModel.getEventEligibilityDetails(eventId);
    if (!details) {
      return res.status(404).json({ success: false, error: 'Selected event not found.' });
    }
    return res.json({ success: true, ...details });
  } catch (err) {
    console.error('OD Event Eligibility Error:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve event and attendance details.'
    });
  }
};

exports.listAdminWindows = async (req, res) => {
  try {
    await dispatchScheduledNotifications().catch((err) =>
      console.error('Admin OD Scheduled Dispatch Error:', err?.message || err)
    );
    const [windows, summary] = await Promise.all([
      OdModel.listAdminWindows(),
      OdModel.getAdminSummaryStats()
    ]);
    return res.json({ success: true, windows, summary });
  } catch (err) {
    console.error('List Admin OD Windows Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load OD application windows.' });
  }
};

exports.createOdWindow = async (req, res) => {
  const {
    event_id,
    open_date,
    open_time,
    close_date,
    close_time,
    instructions = '',
    action = 'publish'
  } = req.body || {};

  const eventId = Number(event_id);
  if (!Number.isInteger(eventId) || eventId <= 0) {
    return res.status(400).json({ success: false, error: 'Please select an existing valid event.' });
  }

  const openingAt = parseIstDateTime(open_date, open_time);
  const closingAt = parseIstDateTime(close_date, close_time);
  if (!openingAt) {
    return res.status(400).json({
      success: false,
      error: 'Valid Application Opening Date and Time (IST) are required.'
    });
  }
  if (!closingAt) {
    return res.status(400).json({
      success: false,
      error: 'Valid Application Closing Date and Time (IST) are required.'
    });
  }
  if (closingAt.getTime() <= openingAt.getTime()) {
    return res.status(400).json({
      success: false,
      error: 'Application closing date/time must be strictly after the opening date/time.'
    });
  }

  try {
    const event = await EventModel.findById(eventId);
    if (!event || event.status === 'cancelled') {
      return res.status(404).json({
        success: false,
        error: 'Selected event does not exist or has been cancelled.'
      });
    }

    const existing = await OdModel.findWindowByEventId(eventId);
    if (existing) {
      return res.status(409).json({
        success: false,
        error: 'An OD application window is already configured for this event. Edit the existing window instead.'
      });
    }

    const storedStatus =
      action === 'draft'
        ? 'draft'
        : action === 'manually_closed'
        ? 'manually_closed'
        : computeWindowState({ status: 'open', opening_at: openingAt, closing_at: closingAt });

    const newId = await OdModel.createWindow({
      eventId,
      openingAt,
      closingAt,
      instructions,
      status: storedStatus,
      createdBy: req.user.id
    });

    const created = await OdModel.findWindowById(newId);
    await logAudit(
      'CREATE_OD_WINDOW',
      req.user.username || req.user.email,
      `Configured OD window #${newId} for existing event #${eventId} (${event.title}) [${created.effective_status}]`
    );

    if (created.effective_status === 'open') {
      try {
        await dispatchScheduledNotifications();
      } catch (pushErr) {}
    }

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.status(201).json({ success: true, window: created });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        success: false,
        error: 'An OD window already exists for this event.'
      });
    }
    console.error('Create OD Window Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to create OD application window.' });
  }
};

exports.updateOdWindow = async (req, res) => {
  const windowId = Number(req.params.id);
  if (!Number.isInteger(windowId) || windowId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid OD window ID.' });
  }

  const {
    open_date,
    open_time,
    close_date,
    close_time,
    instructions = '',
    action = 'publish'
  } = req.body || {};

  const openingAt = parseIstDateTime(open_date, open_time);
  const closingAt = parseIstDateTime(close_date, close_time);
  if (!openingAt || !closingAt) {
    return res.status(400).json({
      success: false,
      error: 'Valid Application Opening and Closing Dates/Times (IST) are required.'
    });
  }
  if (closingAt.getTime() <= openingAt.getTime()) {
    return res.status(400).json({
      success: false,
      error: 'Application closing date/time must be strictly after the opening date/time.'
    });
  }

  try {
    const existing = await OdModel.findWindowById(windowId);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'OD application window not found.' });
    }

    const storedStatus =
      action === 'draft'
        ? 'draft'
        : action === 'manually_closed'
        ? 'manually_closed'
        : computeWindowState({ status: 'open', opening_at: openingAt, closing_at: closingAt });

    const shouldResetNotification =
      existing.effective_status !== 'open' ||
      storedStatus === 'scheduled' ||
      storedStatus === 'draft' ||
      new Date(existing.opening_at).getTime() !== openingAt.getTime();

    await OdModel.updateWindow(windowId, {
      openingAt,
      closingAt,
      instructions,
      status: storedStatus,
      resetOpenNotification: shouldResetNotification
    });

    const updated = await OdModel.findWindowById(windowId);
    await logAudit(
      'UPDATE_OD_WINDOW',
      req.user.username || req.user.email,
      `Updated OD window #${windowId} (${updated.event_title}) [${updated.effective_status}]`
    );

    if (updated.effective_status === 'open') {
      try {
        await dispatchScheduledNotifications();
      } catch (pushErr) {
        console.error('Update OD Application Push Error:', pushErr?.message || pushErr);
      }
    }

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.json({ success: true, window: updated });
  } catch (err) {
    console.error('Update OD Window Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update OD application window.' });
  }
};

exports.updateOdWindowStatus = async (req, res) => {
  const windowId = Number(req.params.id);
  const { status: requestedAction } = req.body || {};
  if (!Number.isInteger(windowId) || windowId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid OD window ID.' });
  }

  const allowedActions = ['draft', 'publish', 'reopen', 'manually_closed', 'open', 'scheduled', 'closed'];
  if (!allowedActions.includes(requestedAction)) {
    return res.status(400).json({ success: false, error: 'Invalid OD window status action.' });
  }

  try {
    const existing = await OdModel.findWindowById(windowId);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'OD application window not found.' });
    }

    let nextStored;
    if (requestedAction === 'draft') {
      nextStored = 'draft';
    } else if (requestedAction === 'manually_closed') {
      nextStored = 'manually_closed';
    } else {
      nextStored = computeWindowState({
        status: 'open',
        opening_at: existing.opening_at,
        closing_at: existing.closing_at
      });
    }

    const shouldResetNotification =
      requestedAction === 'draft' ||
      requestedAction === 'reopen' ||
      existing.effective_status !== 'open';

    await OdModel.updateWindowStatus(windowId, nextStored, {
      resetOpenNotification: shouldResetNotification
    });
    const updated = await OdModel.findWindowById(windowId);

    await logAudit(
      'STATUS_OD_WINDOW',
      req.user.username || req.user.email,
      `Changed OD window #${windowId} (${updated.event_title}) status to ${updated.effective_status}`
    );

    if (updated.effective_status === 'open') {
      try {
        await dispatchScheduledNotifications();
      } catch (pushErr) {
        console.error('Update OD Application Push Error:', pushErr?.message || pushErr);
      }
    }

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.json({ success: true, window: updated });
  } catch (err) {
    console.error('Update OD Window Status Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update OD window status.' });
  }
};

exports.deleteOdWindow = async (req, res) => {
  const windowId = Number(req.params.id);
  if (!Number.isInteger(windowId) || windowId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid OD window ID.' });
  }

  try {
    const existing = await OdModel.findWindowById(windowId);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'OD application window not found.' });
    }

    await OdModel.deleteWindow(windowId);

    await logAudit(
      'DELETE_OD_WINDOW',
      req.user.username || req.user.email,
      `Deleted OD window #${windowId} (${existing.event_title})`
    );

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.json({
      success: true,
      message: `OD application window for "${existing.event_title}" deleted successfully.`
    });
  } catch (err) {
    console.error('Delete OD Window Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete OD window.' });
  }
};

exports.listAdminApplications = async (req, res) => {
  try {
    const applications = await OdModel.listAdminApplications({
      eventId: req.query.eventId || '',
      status: req.query.status || '',
      search: req.query.search || ''
    });
    return res.json({ success: true, applications });
  } catch (err) {
    console.error('List Admin OD Applications Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load OD applications.' });
  }
};

exports.decideOdApplication = async (req, res) => {
  const appId = Number(req.params.id);
  const { decision, admin_remarks = '' } = req.body || {};

  if (!Number.isInteger(appId) || appId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid OD application ID.' });
  }
  if (!['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({
      success: false,
      error: 'Decision must be either "approved" or "rejected".'
    });
  }

  try {
    const existing = await OdModel.findApplicationById(appId);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'OD application not found.' });
    }

    await OdModel.decideApplication(appId, {
      status: decision,
      adminRemarks: admin_remarks,
      decidedBy: req.user.id
    });

    await logAudit(
      'OD_APPLICATION_DECISION',
      req.user.username || req.user.email,
      `${decision.toUpperCase()} OD application #${appId} (event #${existing.event_id}, volunteer #${existing.volunteer_id})`
    );

    try {
      const volUserId = await NotificationModel.getUserIdByOdApplicationId(appId);
      if (volUserId) {
        const remarksNote = admin_remarks && String(admin_remarks).trim() ? ` Remarks: ${String(admin_remarks).trim()}` : '';
        await notifyUsers({
          userIds: [volUserId],
          category: 'od',
          title: decision === 'approved' ? 'On-Duty (OD) Approved' : 'On-Duty (OD) Rejected',
          body: `Your OD application for "${existing.event_title}" was ${decision}.${remarksNote}`,
          url: '/volunteer/od',
          tag: `od-decision-${appId}-${decision}`
        });
      }
    } catch (pushErr) {
      console.error('OD Decision Push Error:', pushErr.message);
    }

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.json({
      success: true,
      message: `OD application ${decision === 'approved' ? 'approved' : 'rejected'} successfully.`
    });
  } catch (err) {
    console.error('Decide OD Application Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to save OD application decision.' });
  }
};

function parseBulkIds(rawIds) {
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    return { error: 'Select at least one OD application.', statusCode: 400 };
  }
  const hasInvalidId = rawIds.some(
    (id) => !['number', 'string'].includes(typeof id) || !Number.isInteger(Number(id)) || Number(id) <= 0
  );
  const normalizedIds = hasInvalidId ? [] : Array.from(new Set(rawIds.map((id) => Number(id))));
  if (hasInvalidId || normalizedIds.length === 0) {
    return { error: 'Invalid OD application selection provided.', statusCode: 400 };
  }
  if (normalizedIds.length > 500) {
    return { error: 'You can process at most 500 OD applications in one batch.', statusCode: 400 };
  }
  return { normalizedIds };
}

exports.decideBulkOdApplications = async (req, res) => {
  const { application_ids: rawIds, decision, admin_remarks = '' } = req.body || {};

  if (!['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({
      success: false,
      error: 'Decision must be either "approved" or "rejected".'
    });
  }

  const parsed = parseBulkIds(rawIds);
  if (parsed.error) {
    return res.status(parsed.statusCode).json({ success: false, error: parsed.error });
  }
  const { normalizedIds } = parsed;

  try {
    const updatedCount = await OdModel.decideApplicationsBulk(normalizedIds, {
      status: decision,
      adminRemarks: admin_remarks,
      decidedBy: req.user.id
    });

    if (updatedCount === 0) {
      return res.status(404).json({
        success: false,
        error: 'No matching OD applications found.'
      });
    }

    const previewIds = normalizedIds.slice(0, 20).join(', ');
    const suffix = normalizedIds.length > 20 ? `, ... (+${normalizedIds.length - 20} more)` : '';
    await logAudit(
      'OD_APPLICATION_BULK_DECISION',
      req.user.username || req.user.email,
      `Bulk ${decision.toUpperCase()} ${updatedCount} OD application(s) (IDs: ${previewIds}${suffix})`
    );

    try {
      const volUserIds = await NotificationModel.getUserIdsByOdApplicationIds(normalizedIds);
      if (volUserIds.length > 0) {
        const remarksNote = admin_remarks && String(admin_remarks).trim() ? ` Remarks: ${String(admin_remarks).trim()}` : '';
        await notifyUsers({
          userIds: volUserIds,
          category: 'od',
          title: decision === 'approved' ? 'On-Duty (OD) Approved' : 'On-Duty (OD) Rejected',
          body: `Your On-Duty (OD) application was ${decision} by the administrator.${remarksNote}`,
          url: '/volunteer/od',
          tag: `od-bulk-${decision}`
        });
      }
    } catch (pushErr) {
      console.error('Bulk OD Decision Push Error:', pushErr.message);
    }

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.json({
      success: true,
      updatedCount,
      decision,
      message: `${updatedCount} OD application${updatedCount === 1 ? '' : 's'} ${
        decision === 'approved' ? 'approved' : 'rejected'
      } successfully.`
    });
  } catch (err) {
    console.error('Bulk Decide OD Applications Error:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to save bulk OD application decision.'
    });
  }
};

exports.createAdminOdApplication = async (req, res) => {
  const {
    od_window_id,
    volunteer_id,
    reason = '',
    status = 'approved',
    admin_remarks = ''
  } = req.body || {};

  const windowId = Number(od_window_id);
  const volunteerId = Number(volunteer_id);

  if (!Number.isInteger(windowId) || windowId <= 0) {
    return res.status(400).json({ success: false, error: 'Valid OD window ID is required.' });
  }
  if (!Number.isInteger(volunteerId) || volunteerId <= 0) {
    return res.status(400).json({ success: false, error: 'Please select a valid volunteer.' });
  }
  if (!['pending', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({
      success: false,
      error: 'Status must be "pending", "approved", or "rejected".'
    });
  }

  try {
    const win = await OdModel.findWindowById(windowId);
    if (!win) {
      return res.status(404).json({ success: false, error: 'OD application window not found.' });
    }

    const volInfo = await OdModel.findVolunteerEligibilityForWindow(
      win.event_id,
      win.id,
      volunteerId
    );
    if (!volInfo) {
      return res.status(404).json({ success: false, error: 'Volunteer not found.' });
    }
    if (!volInfo.attendance_id || volInfo.attendance_verified !== true) {
      return res.status(403).json({
        success: false,
        error: 'Only volunteers with verified PRESENT attendance for this event are eligible for OD.'
      });
    }
    if (volInfo.existing_application_id) {
      return res.status(409).json({
        success: false,
        error: 'An OD application already exists for this volunteer in the selected event window.'
      });
    }

    const applicationId = await OdModel.createAdminApplication({
      windowId: win.id,
      eventId: win.event_id,
      volunteerId,
      attendanceId: volInfo.attendance_id,
      reason,
      status,
      adminRemarks: admin_remarks,
      decidedBy: req.user.id
    });

    await logAudit(
      'ADMIN_CREATE_OD_APPLICATION',
      req.user.username || req.user.email,
      `Created OD application #${applicationId} (${status}) for ${volInfo.volunteer_name} on ${win.event_title}`
    );

    try {
      const volUserId = await NotificationModel.getVolunteerUserIdByVolunteerId(volunteerId);
      if (volUserId) {
        await notifyUsers({
          userIds: [volUserId],
          category: 'od',
          title: status === 'approved' ? 'On-Duty (OD) Approved' : status === 'rejected' ? 'On-Duty (OD) Rejected' : 'OD Application Added',
          body: `An OD application for "${win.event_title}" was recorded (${status}).`,
          url: '/volunteer/od',
          tag: `od-admin-create-${applicationId}`
        });
      }
    } catch (pushErr) {
      console.error('Admin Create OD Push Error:', pushErr?.message || pushErr);
    }

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.status(201).json({
      success: true,
      applicationId,
      message: `OD application created for ${volInfo.volunteer_name}.`
    });
  } catch (err) {
    console.error('Admin Create OD Application Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to create OD application.' });
  }
};

exports.updateOdApplication = async (req, res) => {
  const appId = Number(req.params.id);
  const { status, reason = '', admin_remarks = '' } = req.body || {};

  if (!Number.isInteger(appId) || appId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid OD application ID.' });
  }
  if (!['pending', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({
      success: false,
      error: 'Status must be "pending", "approved", or "rejected".'
    });
  }

  try {
    const existing = await OdModel.findApplicationById(appId);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'OD application not found.' });
    }

    await OdModel.updateApplication(appId, {
      status,
      reason,
      adminRemarks: admin_remarks,
      decidedBy: req.user.id
    });

    await logAudit(
      'UPDATE_OD_APPLICATION',
      req.user.username || req.user.email,
      `Updated OD application #${appId} (status: ${status})`
    );

    if (status !== existing.status) {
      try {
        const volUserId = await NotificationModel.getUserIdByOdApplicationId(appId);
        if (volUserId) {
          const remarksNote = admin_remarks && String(admin_remarks).trim() ? ` Remarks: ${String(admin_remarks).trim()}` : '';
          await notifyUsers({
            userIds: [volUserId],
            category: 'od',
            title:
              status === 'approved'
                ? 'On-Duty (OD) Approved'
                : status === 'rejected'
                ? 'On-Duty (OD) Rejected'
                : 'On-Duty (OD) Status Updated',
            body: `Your OD application for "${existing.event_title}" is now ${status}.${remarksNote}`,
            url: '/volunteer/od',
            tag: `od-update-${appId}-${status}`
          });
        }
      } catch (pushErr) {
        console.error('Update OD Application Push Error:', pushErr?.message || pushErr);
      }
    }

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.json({
      success: true,
      message: 'OD application updated successfully.'
    });
  } catch (err) {
    console.error('Update OD Application Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update OD application.' });
  }
};

exports.deleteOdApplication = async (req, res) => {
  const appId = Number(req.params.id);
  if (!Number.isInteger(appId) || appId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid OD application ID.' });
  }

  try {
    const existing = await OdModel.findApplicationById(appId);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'OD application not found.' });
    }

    await OdModel.deleteApplication(appId);

    await logAudit(
      'DELETE_OD_APPLICATION',
      req.user.username || req.user.email,
      `Deleted OD application #${appId} (event #${existing.event_id}, volunteer #${existing.volunteer_id})`
    );

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.json({
      success: true,
      message: 'OD application deleted successfully.'
    });
  } catch (err) {
    console.error('Delete OD Application Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete OD application.' });
  }
};

exports.deleteBulkOdApplications = async (req, res) => {
  const { application_ids: rawIds } = req.body || {};
  const parsed = parseBulkIds(rawIds);
  if (parsed.error) {
    return res.status(parsed.statusCode).json({ success: false, error: parsed.error });
  }
  const { normalizedIds } = parsed;

  try {
    const deletedCount = await OdModel.deleteApplicationsBulk(normalizedIds);
    if (deletedCount === 0) {
      return res.status(404).json({
        success: false,
        error: 'No matching OD applications found.'
      });
    }

    const previewIds = normalizedIds.slice(0, 20).join(', ');
    const suffix = normalizedIds.length > 20 ? `, ... (+${normalizedIds.length - 20} more)` : '';
    await logAudit(
      'DELETE_BULK_OD_APPLICATIONS',
      req.user.username || req.user.email,
      `Bulk deleted ${deletedCount} OD application(s) (IDs: ${previewIds}${suffix})`
    );

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.json({
      success: true,
      deletedCount,
      message: `${deletedCount} OD application${deletedCount === 1 ? '' : 's'} deleted successfully.`
    });
  } catch (err) {
    console.error('Bulk Delete OD Applications Error:', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to delete selected OD applications.'
    });
  }
};

exports.listVolunteerOpportunities = async (req, res) => {
  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }
    try {
      await dispatchScheduledNotifications();
    } catch (pushErr) {
      console.error('OD Window Dispatch Push Error:', pushErr?.message || pushErr);
    }
    const data = await OdModel.listVolunteerOpportunities(volunteer.id, volunteer.unit_number);
    return res.json({ success: true, ...data });
  } catch (err) {
    console.error('Volunteer OD Opportunities Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load OD opportunities.' });
  }
};

exports.applyForOd = async (req, res) => {
  const windowId = Number(req.params.windowId);
  const { reason = '' } = req.body || {};
  if (!Number.isInteger(windowId) || windowId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid OD application window.' });
  }

  let outcome = null;
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: winRows } = await client.query(
      `SELECT w.*, e.title AS event_title, e.unit_number AS event_unit_number
       FROM od_windows w
       JOIN events e ON e.id = w.event_id
       WHERE w.id = $1
       FOR UPDATE OF w`,
      [windowId]
    );
    if (winRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, error: 'OD application window not found.' });
    }
    const win = winRows[0];

    const effectiveStatus = computeWindowState(win, new Date());
    if (effectiveStatus !== 'open') {
      await client.query('ROLLBACK');
      const statusMsgMap = {
        draft: 'This OD window has not been published yet.',
        scheduled: 'This OD application window has not opened yet.',
        closed: 'This OD application window has closed automatically at the configured deadline.',
        manually_closed: 'This OD application window has been closed by the administrator.'
      };
      return res.status(400).json({
        success: false,
        window_status: effectiveStatus,
        error: statusMsgMap[effectiveStatus] || 'OD application window is not open.'
      });
    }

    const { rows: volRows } = await client.query(
      `SELECT v.id, v.unit_number, r.registration_id AS reg_code
       FROM volunteers v
       JOIN registrations r ON r.id = v.registration_id
       WHERE v.user_id = $1
       LIMIT 1`,
      [req.user.id]
    );
    const volunteer = volRows[0];
    if (!volunteer) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    if (win.event_unit_number && win.event_unit_number !== volunteer.unit_number) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        success: false,
        error: `This event belongs to ${win.event_unit_number}, not your assigned unit.`
      });
    }

    const { rows: attRows } = await client.query(
      'SELECT id, verified FROM attendance WHERE event_id = $1 AND volunteer_id = $2 LIMIT 1',
      [win.event_id, volunteer.id]
    );
    const att = attRows[0];
    if (!att || att.verified !== true) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        success: false,
        error:
          'You are not eligible for OD on this event. Only volunteers with verified PRESENT attendance may apply.'
      });
    }

    const { rows: existingApp } = await client.query(
      'SELECT id FROM od_applications WHERE od_window_id = $1 AND volunteer_id = $2 LIMIT 1',
      [win.id, volunteer.id]
    );
    if (existingApp.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        error: 'You have already submitted an OD application for this event.'
      });
    }

    const { rows: inserted } = await client.query(
      `INSERT INTO od_applications (od_window_id, event_id, volunteer_id, attendance_id, reason, status)
       VALUES ($1, $2, $3, $4, $5, 'pending')
       RETURNING id`,
      [win.id, win.event_id, volunteer.id, att.id, reason ? String(reason).trim() : null]
    );

    await client.query('COMMIT');
    outcome = {
      applicationId: inserted[0].id,
      volunteerId: volunteer.id,
      regCode: volunteer.reg_code,
      eventTitle: win.event_title
    };
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rbErr) {}
    if (err.code === '23505') {
      return res.status(409).json({
        success: false,
        error: 'You have already submitted an OD application for this event.'
      });
    }
    console.error('Apply For OD Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to submit OD application.' });
  } finally {
    client.release();
  }

  try {
    await logAudit(
      'OD_APPLICATION_SUBMIT',
      req.user.email,
      `Volunteer #${outcome.volunteerId} (${outcome.regCode}) submitted OD application #${outcome.applicationId} for event "${outcome.eventTitle}"`
    );
  } catch (auditErr) {
    console.error('OD Audit Log Error:', auditErr.message);
  }

  try {
    const adminIds = await NotificationModel.getAdminUserIds();
    if (adminIds.length > 0) {
      await notifyUsers({
        userIds: adminIds,
        category: 'od',
        title: 'New OD Application Submitted',
        body: `${req.user.name || outcome.regCode} applied for On-Duty on "${outcome.eventTitle}".`,
        url: '/admin/od',
        dedupKey: `od-submit-${outcome.applicationId}`,
        tag: `od-submit-${outcome.applicationId}`
      });
    }
  } catch (pushErr) {
    console.error('OD Submit Push Error:', pushErr.message);
  }

  await cacheBumpVersion('dash').catch(() => {});
  await bumpSyncVersion().catch(() => {});

  return res.status(201).json({
    success: true,
    applicationId: outcome.applicationId,
    message: `OD application submitted for "${outcome.eventTitle}".`
  });
};
