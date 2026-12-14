/**
 * Automatic Event Scheduling Helper (reusing OD's Asia/Kolkata IST timezone utilities)
 * Evaluates scheduled opening, live start, and automatic closing against server IST clock.
 */

const { parseIstDateTime, formatIstParts } = require('./odHelper');

const EVENT_STATUS_LABELS = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  open: 'Open',
  live: 'Live',
  closed: 'Closed',
  cancelled: 'Cancelled'
};

function formatEventDateYmd(val) {
  if (!val) return '';
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

/**
 * Determine authoritative event status given stored status + schedule timestamps in Asia/Kolkata.
 * - 'draft', 'cancelled', and 'closed' stay fixed unless updated by an Admin / Unit Leader.
 * - 'scheduled': before signup_opening_at stays 'scheduled'; at signup_opening_at -> 'open';
 *   at event start -> 'live'; at event end -> 'closed'.
 * - 'open': if signup_opening_at > now -> 'scheduled'; if now >= end -> 'closed';
 *   if now >= start -> 'live'; else stays 'open'.
 * - 'live': allows manual early start; once now >= end -> 'closed'.
 */
function computeEventScheduledStatus(eventRow, now = new Date()) {
  if (!eventRow) return 'draft';
  const stored = String(eventRow.status || 'draft').toLowerCase();

  if (stored === 'draft' || stored === 'cancelled' || stored === 'closed') {
    return stored;
  }

  const nowMs = (now instanceof Date ? now : new Date(now)).getTime();
  const eventDateYmd = formatEventDateYmd(eventRow.event_date);

  const startDt = parseIstDateTime(eventDateYmd, String(eventRow.start_time || '').slice(0, 5));
  const endDt = parseIstDateTime(eventDateYmd, String(eventRow.end_time || '').slice(0, 5));
  const openDt = eventRow.signup_opening_at ? new Date(eventRow.signup_opening_at) : null;
  const openMs = openDt && !Number.isNaN(openDt.getTime()) ? openDt.getTime() : null;
  const startMs = startDt ? startDt.getTime() : null;
  const endMs = endDt ? endDt.getTime() : null;

  if (endMs !== null && nowMs >= endMs) {
    return 'closed';
  }

  if (stored === 'live') {
    return 'live';
  }

  if (startMs !== null && nowMs >= startMs) {
    return 'live';
  }

  if (openMs !== null) {
    return nowMs >= openMs ? 'open' : 'scheduled';
  }

  return stored === 'scheduled' ? 'open' : stored;
}

module.exports = {
  EVENT_STATUS_LABELS,
  parseIstDateTime,
  formatIstParts,
  computeEventScheduledStatus
};
