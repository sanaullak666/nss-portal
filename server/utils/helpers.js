const db = require('../config/database');

async function generateRegistrationId(unitNumber, dbClient = db, extraOffset = 0) {
  // Extract number from UNIT 1, UNIT 2, UNIT 5, UNIT 6 (default 1)
  const unitDigit = (unitNumber || 'UNIT 1').replace(/[^0-9]/g, '') || '1';
  const prefix = `PUNSS-U${unitDigit}`;

  // Query highest existing numeric suffix across BOTH registrations and legacy_volunteers
  const sql = `
    SELECT GREATEST(
      COALESCE(
        (SELECT MAX(SUBSTRING(registration_id FROM LENGTH(?) + 1)::int)
         FROM registrations
         WHERE registration_id LIKE ?
           AND SUBSTRING(registration_id FROM LENGTH(?) + 1) ~ '^[0-9]+$'),
        0
      ),
      COALESCE(
        (SELECT MAX(SUBSTRING(uid FROM LENGTH(?) + 1)::int)
         FROM legacy_volunteers
         WHERE uid LIKE ?
           AND SUBSTRING(uid FROM LENGTH(?) + 1) ~ '^[0-9]+$'),
        0
      )
    ) AS max_num
  `;
  const likePattern = `${prefix}%`;
  const params = [prefix, likePattern, prefix, prefix, likePattern, prefix];

  let rows;
  if (typeof dbClient.query === 'function' && dbClient !== db) {
    // Support raw pg PoolClient ($1..$6) as well as db.query
    let idx = 1;
    const pgSql = sql.replace(/\?/g, () => `$${idx++}`);
    const res = await dbClient.query(pgSql, params);
    rows = res.rows;
  } else {
    [rows] = await db.query(sql, params);
  }

  const maxNum = Number(rows?.[0]?.max_num || 0);
  const nextNum = Math.max(1, maxNum + 1) + Math.max(0, Number(extraOffset) || 0);

  // Format at least 3-digit sequence: PUNSS-U1001, PUNSS-U1163, etc.
  const paddedSeq = nextNum.toString().padStart(3, '0');
  return `${prefix}${paddedSeq}`;
}

function calculateAge(dobString) {
  if (!dobString) return 0;
  const dob = new Date(dobString);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age >= 0 ? age : 0;
}

function computeVolunteerBatch(createdAtOrYear = new Date(), isLegacy = false) {
  if (isLegacy) return '2026-2028';
  if (typeof createdAtOrYear === 'number' && Number.isInteger(createdAtOrYear)) {
    return `${createdAtOrYear}-${createdAtOrYear + 2}`;
  }
  const strVal = typeof createdAtOrYear === 'string' ? createdAtOrYear.trim() : '';
  if (/^\d{4}$/.test(strVal)) {
    const y = parseInt(strVal, 10);
    return `${y}-${y + 2}`;
  }
  const dt = createdAtOrYear instanceof Date ? createdAtOrYear : new Date(createdAtOrYear || Date.now());
  const validDate = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const yearStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric'
  }).format(validDate);
  const startYear = parseInt(yearStr, 10) || new Date().getFullYear();
  return `${startYear}-${startYear + 2}`;
}

module.exports = {
  generateRegistrationId,
  calculateAge,
  computeVolunteerBatch
};
