/**
 * On-Duty (OD) Management Helpers
 * Server-side Asia/Kolkata (IST, UTC+05:30) timezone parsing, state evaluation & eligibility rules
 */

const IST_TIMEZONE = 'Asia/Kolkata';

const STATUS_LABELS = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  open: 'Open',
  closed: 'Closed',
  manually_closed: 'Manually Closed'
};

/**
 * Parse a date string (YYYY-MM-DD) and time string (HH:MM) interpreted in Asia/Kolkata (UTC+05:30).
 * Returns a Date instance representing that exact instant, or null if invalid.
 */
function parseIstDateTime(dateStr, timeStr) {
  if (!dateStr || !timeStr) return null;
  const dClean = String(dateStr).trim();
  const tClean = String(timeStr).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dClean)) return null;
  const tMatch = tClean.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!tMatch) return null;

  const hh = Number(tMatch[1]);
  const mm = Number(tMatch[2]);
  const ss = Number(tMatch[3] || 0);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return null;

  const hhPad = String(hh).padStart(2, '0');
  const mmPad = String(mm).padStart(2, '0');
  const ssPad = String(ss).padStart(2, '0');

  const parsed = new Date(`${dClean}T${hhPad}:${mmPad}:${ssPad}+05:30`);
  if (Number.isNaN(parsed.getTime())) return null;

  // Verify calendar date did not overflow (e.g., Feb 30 rolling into March)
  const checkParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(parsed);

  const p = {};
  for (const part of checkParts) {
    if (part.type !== 'literal') p[part.type] = part.value;
  }
  const reconstructedDate = `${p.year}-${p.month}-${p.day}`;
  if (reconstructedDate !== dClean) return null;

  return parsed;
}

/**
 * Format a timestamp / Date in Asia/Kolkata into editable form fields and display strings.
 */
function formatIstParts(val) {
  if (!val) {
    return { date: '', time: '', display: '' };
  }
  const dateObj = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(dateObj.getTime())) {
    return { date: '', time: '', display: '' };
  }

  const fmtParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(dateObj);

  const map = {};
  for (const part of fmtParts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }

  const hh = map.hour === '24' ? '00' : map.hour;
  const dateYMD = `${map.year}-${map.month}-${map.day}`;
  const timeHM = `${hh}:${map.minute}`;

  const display = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(dateObj);

  return {
    date: dateYMD,
    time: timeHM,
    display: `${display} IST`
  };
}

/**
 * Determine authoritative server-side OD application window status from DB state and Asia/Kolkata current clock.
 * Stored 'draft' and 'manually_closed' stay fixed unless admin changes them.
 * Published windows evaluate dynamically:
 * - before opening_at -> 'scheduled'
 * - opening_at <= now < closing_at -> 'open'
 * - now >= closing_at -> 'closed'
 */
function computeWindowState(windowRow, now = new Date()) {
  if (!windowRow) return 'closed';
  const stored = String(windowRow.status || '').toLowerCase();

  if (stored === 'draft') return 'draft';
  if (stored === 'manually_closed') return 'manually_closed';

  const nowMs = (now instanceof Date ? now : new Date(now)).getTime();
  const openMs = new Date(windowRow.opening_at).getTime();
  const closeMs = new Date(windowRow.closing_at).getTime();

  if (Number.isNaN(openMs) || Number.isNaN(closeMs)) {
    return stored || 'closed';
  }

  if (nowMs < openMs) return 'scheduled';
  if (nowMs >= openMs && nowMs < closeMs) return 'open';
  return 'closed';
}

/**
 * Evaluate official attendance eligibility for OD.
 * Existing NSS attendance module records official PRESENT attendance via `attendance.verified === true`.
 */
function determineAttendanceEligibility(attRow, signupRow = null) {
  if (attRow && attRow.verified === true) {
    return {
      eligible: true,
      attendance_status: 'PRESENT',
      attendance_label: 'Present (Verified)'
    };
  }
  if (attRow && attRow.id) {
    return {
      eligible: false,
      attendance_status: 'UNVERIFIED',
      attendance_label: 'Checked-in (Unverified)'
    };
  }
  if (signupRow && (signupRow.signup_status === 'approved' || signupRow.status === 'approved')) {
    return {
      eligible: false,
      attendance_status: 'ABSENT',
      attendance_label: 'Absent'
    };
  }
  return {
    eligible: false,
    attendance_status: 'NOT_RECORDED',
    attendance_label: 'Attendance Not Recorded'
  };
}

module.exports = {
  IST_TIMEZONE,
  STATUS_LABELS,
  parseIstDateTime,
  formatIstParts,
  computeWindowState,
  determineAttendanceEligibility
};
