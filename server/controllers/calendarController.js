const db = require('../config/database');
const EventModel = require('../models/eventModel');
const NotificationModel = require('../models/notificationModel');
const { notifyUsers } = require('../services/pushService');
const { UNITS } = require('../config/constants');
const { logAudit } = require('../utils/auditLogger');
const { cacheBumpVersion, cacheGetOrSet, cacheVersion } = require('../config/redis');
const { bumpSyncVersion, getSyncVersion } = require('../utils/syncState');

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

exports.getCalendarData = async (req, res) => {
  try {
    const role = req.user.role;
    const unit = req.user.unit_number || null;
    await EventModel.syncScheduledStatuses().catch(() => {});
    const [ver, syncVer] = await Promise.all([cacheVersion('cal'), getSyncVersion()]);
    const cacheKey = `nss:cal:sv${syncVer}:v${ver}:${role}:${unit || 'all'}`;

    const payload = await cacheGetOrSet(cacheKey, 120, async () => {

      const eventWhere = [];
      const eventParams = [];
      if (role === 'volunteer') {
        eventWhere.push("e.status IN ('scheduled', 'open', 'live', 'closed')");
        if (unit) {
          eventWhere.push('(e.unit_number IS NULL OR e.unit_number = ?)');
          eventParams.push(unit);
        }
      } else if (role === 'coordinator') {
        eventWhere.push("e.status <> 'cancelled'");
        if (unit) {
          eventWhere.push('(e.unit_number IS NULL OR e.unit_number = ?)');
          eventParams.push(unit);
        }
      } else {
        eventWhere.push("e.status <> 'cancelled'");
      }

      const [eventRows] = await db.query(
        `SELECT e.id, e.title, e.description, e.event_date, e.start_time, e.end_time,
                e.venue, e.unit_number, e.status
         FROM events e
         WHERE ${eventWhere.join(' AND ')}
         ORDER BY e.event_date ASC, e.start_time ASC`,
        eventParams
      );

      const holidayWhere =
        role === 'admin' || !unit ? '' : 'WHERE (h.unit_number IS NULL OR h.unit_number = ?)';
      const holidayParams = role === 'admin' || !unit ? [] : [unit];

      const [holidayRows] = await db.query(
        `SELECT h.id, h.title, h.holiday_date, h.category, h.unit_number, h.description, h.created_at
         FROM nss_holidays h
         ${holidayWhere}
         ORDER BY h.holiday_date ASC, h.id ASC`,
        holidayParams
      );

      return {
        events: eventRows.map((e) => ({
          ...e,
          event_date: formatDateYMD(e.event_date),
          start_time: e.start_time ? String(e.start_time).slice(0, 5) : '',
          end_time: e.end_time ? String(e.end_time).slice(0, 5) : ''
        })),
        holidays: holidayRows.map((h) => ({
          ...h,
          holiday_date: formatDateYMD(h.holiday_date)
        }))
      };
    });

    return res.json({
      success: true,
      events: payload.events,
      holidays: payload.holidays
    });
  } catch (err) {
    console.error('Get Calendar Data Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load NSS calendar.' });
  }
};

async function notifyCalendarChange(holiday, actionLabel = 'Added') {
  try {
    const [volIds, leaderIds] = await Promise.all([
      NotificationModel.getActiveVolunteerUserIds(holiday.unit_number || null),
      holiday.unit_number
        ? NotificationModel.getUnitLeaderUserIds(holiday.unit_number)
        : db.query("SELECT id FROM users WHERE role = 'coordinator' AND status = 'active'").then(([r]) => r.map((x) => x.id))
    ]);
    const userIds = Array.from(new Set([...volIds, ...leaderIds]));
    if (userIds.length === 0) return;

    const unitLabel = holiday.unit_number ? ` (${holiday.unit_number})` : '';
    await notifyUsers({
      userIds,
      category: 'general',
      title: `NSS Calendar ${actionLabel}: ${holiday.title}`.slice(0, 180),
      body: `${holiday.holiday_date}${unitLabel}${holiday.description ? ` — ${holiday.description}` : ''}`.slice(0, 500),
      url: '/volunteer/events',
      tag: `calendar-holiday-${holiday.id}-${Date.now()}`
    });
  } catch (err) {
    console.error('Calendar Notification Error:', err?.message || err);
  }
}

exports.createHoliday = async (req, res) => {
  const { title, holiday_date, category = 'holiday', unit_number = null, description = '' } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ success: false, error: 'Title is required.' });
  }
  if (!holiday_date || !/^\d{4}-\d{2}-\d{2}$/.test(String(holiday_date).trim())) {
    return res.status(400).json({ success: false, error: 'Valid date (YYYY-MM-DD) is required.' });
  }
  const cleanCat = ['holiday', 'observance', 'special'].includes(category) ? category : 'holiday';
  const cleanUnit = unit_number && unit_number !== 'ALL' ? String(unit_number).trim() : null;
  if (cleanUnit && !UNITS.includes(cleanUnit)) {
    return res.status(400).json({ success: false, error: 'Invalid NSS unit.' });
  }

  try {
    const [ins] = await db.query(
      `INSERT INTO nss_holidays (title, holiday_date, category, unit_number, description, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [String(title).trim(), String(holiday_date).trim(), cleanCat, cleanUnit, String(description || '').trim() || null, req.user.id]
    );
    const holiday = {
      id: ins.insertId,
      title: String(title).trim(),
      holiday_date: String(holiday_date).trim(),
      category: cleanCat,
      unit_number: cleanUnit,
      description: String(description || '').trim() || null
    };

    await cacheBumpVersion('cal').catch(() => {});
    await bumpSyncVersion().catch(() => {});
    await logAudit('CREATE_CALENDAR_HOLIDAY', req.user.username || req.user.email, `Added calendar ${cleanCat}: ${holiday.title} (${holiday.holiday_date})`);

    return res.status(201).json({ success: true, holiday });
  } catch (err) {
    console.error('Create Holiday Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to add calendar entry.' });
  }
};

exports.createBulkHolidays = async (req, res) => {
  const {
    items = null,
    title,
    start_date,
    end_date,
    dates: rawDates = null,
    category = 'holiday',
    unit_number = null,
    description = ''
  } = req.body || {};

  const cleanUnit = unit_number && unit_number !== 'ALL' ? String(unit_number).trim() : null;
  if (cleanUnit && !UNITS.includes(cleanUnit)) {
    return res.status(400).json({ success: false, error: 'Invalid NSS unit.' });
  }

  let entries = [];

  if (Array.isArray(items) && items.length > 0) {
    if (items.length > 60) {
      return res.status(400).json({ success: false, error: 'Bulk add is limited to 60 dates at once.' });
    }
    for (const item of items) {
      const d = String(item?.holiday_date || '').trim();
      const t = String(item?.title || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !t) {
        return res.status(400).json({ success: false, error: 'Each separate date must have a valid date and title.' });
      }
      const cat = ['holiday', 'observance', 'special'].includes(item?.category) ? item.category : 'holiday';
      const desc = String(item?.description || '').trim() || null;
      entries.push({ holiday_date: d, title: t, category: cat, description: desc });
    }
  } else {
    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, error: 'Title is required.' });
    }
    const cleanCat = ['holiday', 'observance', 'special'].includes(category) ? category : 'holiday';
    const cleanTitle = String(title).trim();
    const cleanDesc = String(description || '').trim() || null;

    if (Array.isArray(rawDates) && rawDates.length > 0) {
      const dates = Array.from(
        new Set(rawDates.map((d) => String(d || '').trim()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
      ).sort();
      if (dates.length === 0) {
        return res.status(400).json({ success: false, error: 'At least one valid date (YYYY-MM-DD) is required.' });
      }
      if (dates.length > 60) {
        return res.status(400).json({ success: false, error: 'Bulk add is limited to 60 dates at once.' });
      }
      entries = dates.map((d) => ({ holiday_date: d, title: cleanTitle, category: cleanCat, description: cleanDesc }));
    } else {
      const startStr = String(start_date || '').trim();
      const endStr = String(end_date || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startStr) || !/^\d{4}-\d{2}-\d{2}$/.test(endStr)) {
        return res.status(400).json({ success: false, error: 'Valid start_date and end_date (YYYY-MM-DD) are required.' });
      }
      const startMs = Date.parse(`${startStr}T00:00:00Z`);
      const endMs = Date.parse(`${endStr}T00:00:00Z`);
      if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
        return res.status(400).json({ success: false, error: 'End date must be on or after start date.' });
      }
      const dayCount = Math.floor((endMs - startMs) / 86400000) + 1;
      if (dayCount > 60) {
        return res.status(400).json({ success: false, error: 'Bulk add is limited to 60 days at once.' });
      }
      for (let i = 0; i < dayCount; i++) {
        const d = new Date(startMs + i * 86400000).toISOString().slice(0, 10);
        entries.push({ holiday_date: d, title: cleanTitle, category: cleanCat, description: cleanDesc });
      }
    }
  }

  try {
    const inserted = [];
    for (const entry of entries) {
      const [ins] = await db.query(
        `INSERT INTO nss_holidays (title, holiday_date, category, unit_number, description, created_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [entry.title, entry.holiday_date, entry.category, cleanUnit, entry.description, req.user.id]
      );
      inserted.push({
        id: ins.insertId,
        title: entry.title,
        holiday_date: entry.holiday_date,
        category: entry.category,
        unit_number: cleanUnit,
        description: entry.description
      });
    }

    await cacheBumpVersion('cal').catch(() => {});
    await bumpSyncVersion().catch(() => {});
    await logAudit(
      'BULK_CREATE_CALENDAR_HOLIDAYS',
      req.user.username || req.user.email,
      `Saved ${inserted.length} calendar entries`
    );

    return res.status(201).json({ success: true, count: inserted.length, holidays: inserted });
  } catch (err) {
    console.error('Bulk Create Holidays Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to add bulk calendar entries.' });
  }
};

exports.notifyCalendarPublish = async (req, res) => {
  const { summaryTitle, summaryBody } = req.body || {};
  const cleanTitle = String(summaryTitle || 'NSS Calendar Updated').trim().slice(0, 180);
  const cleanBody = String(summaryBody || 'New dates have been added to the NSS Events & Holidays Calendar.').trim().slice(0, 500);

  try {
    await notifyCalendarChange(
      {
        id: Date.now(),
        title: cleanTitle,
        holiday_date: cleanBody,
        unit_number: null,
        description: ''
      },
      'Updated'
    );
    await logAudit(
      'NOTIFY_CALENDAR_UPDATE',
      req.user.username || req.user.email,
      `Sent calendar notification: ${cleanTitle}`
    );
    return res.json({ success: true, message: 'Calendar notification sent to In-App, Web Push & Telegram.' });
  } catch (err) {
    console.error('Notify Calendar Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send calendar notification.' });
  }
};

exports.updateHoliday = async (req, res) => {
  const id = Number(req.params.id);
  const { title, holiday_date, category = 'holiday', unit_number = null, description = '' } = req.body || {};
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid calendar entry ID.' });
  }
  if (!title || !String(title).trim() || !holiday_date || !/^\d{4}-\d{2}-\d{2}$/.test(String(holiday_date).trim())) {
    return res.status(400).json({ success: false, error: 'Valid title and date are required.' });
  }
  const cleanCat = ['holiday', 'observance', 'special'].includes(category) ? category : 'holiday';
  const cleanUnit = unit_number && unit_number !== 'ALL' ? String(unit_number).trim() : null;

  try {
    const [result] = await db.query(
      `UPDATE nss_holidays
       SET title = ?, holiday_date = ?, category = ?, unit_number = ?, description = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [String(title).trim(), String(holiday_date).trim(), cleanCat, cleanUnit, String(description || '').trim() || null, id]
    );
    if (!result.affectedRows) {
      return res.status(404).json({ success: false, error: 'Calendar entry not found.' });
    }
    const holiday = {
      id,
      title: String(title).trim(),
      holiday_date: String(holiday_date).trim(),
      category: cleanCat,
      unit_number: cleanUnit,
      description: String(description || '').trim() || null
    };
    await cacheBumpVersion('cal').catch(() => {});
    await bumpSyncVersion().catch(() => {});
    await logAudit('UPDATE_CALENDAR_HOLIDAY', req.user.username || req.user.email, `Updated calendar ${cleanCat}: ${holiday.title} (${holiday.holiday_date})`);
    await notifyCalendarChange(holiday, 'Updated');
    return res.json({ success: true, holiday });
  } catch (err) {
    console.error('Update Holiday Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update calendar entry.' });
  }
};

exports.deleteHoliday = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid calendar entry ID.' });
  }
  try {
    const [result] = await db.query('DELETE FROM nss_holidays WHERE id = ?', [id]);
    if (!result.affectedRows) {
      return res.status(404).json({ success: false, error: 'Calendar entry not found.' });
    }
    await cacheBumpVersion('cal').catch(() => {});
    await bumpSyncVersion().catch(() => {});
    await logAudit('DELETE_CALENDAR_HOLIDAY', req.user.username || req.user.email, `Deleted calendar entry #${id}`);
    return res.json({ success: true });
  } catch (err) {
    console.error('Delete Holiday Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete calendar entry.' });
  }
};
