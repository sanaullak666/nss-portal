const fs = require('fs');
const path = require('path');
const db = require('../server/config/database');

const DEFAULT_CSV_PATH = path.resolve(__dirname, 'legacy/batch_2026-2028_volunteers.csv');

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function sumIntExpr(val) {
  const raw = String(val || '').trim();
  if (!raw) return 0;
  return raw.split('+').reduce((acc, part) => {
    const n = parseInt(part.trim(), 10);
    return acc + (Number.isFinite(n) ? n : 0);
  }, 0);
}

function normalizeUnitNumber(rawUnit) {
  const digits = String(rawUnit || '').replace(/[^0-9]/g, '');
  if (!digits) {
    throw new Error(`Invalid unit value in CSV: "${rawUnit}"`);
  }
  return `UNIT ${digits}`;
}

function parseBonusPct(listedPctRaw, mandatoryAttended, specialAttended) {
  const raw = String(listedPctRaw || '').trim();
  if (!raw) return 0;

  const plusMatch = raw.match(/\+\s*([0-9]+(?:\.[0-9]+)?)/);
  if (plusMatch) {
    return Number(plusMatch[1]) || 0;
  }

  if (mandatoryAttended === 0 && specialAttended === 0) {
    const numeric = parseFloat(raw);
    if (Number.isFinite(numeric) && numeric > 0) {
      return numeric;
    }
  }

  return 0;
}

function parseLegacyCsv(csvPath = DEFAULT_CSV_PATH) {
  if (!fs.existsSync(csvPath)) {
    throw new Error(`Legacy CSV file not found at ${csvPath}`);
  }
  const rawText = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('Legacy CSV is empty or missing data rows.');
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = {
    unit: headers.indexOf('unit'),
    uid: headers.indexOf('nss_pu_uid'),
    name: headers.indexOf('name'),
    department: headers.indexOf('department'),
    mandatory_attended: headers.indexOf('mandatory_attended'),
    mandatory_conducted: headers.indexOf('mandatory_conducted'),
    special_attended: headers.indexOf('special_attended'),
    listed_percentage: headers.indexOf('listed_percentage')
  };

  for (const [key, pos] of Object.entries(idx)) {
    if (pos === -1) {
      throw new Error(`Missing required CSV column "${key}"`);
    }
  }

  const rows = [];
  const seenUids = new Set();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const uid = String(cols[idx.uid] || '').trim().toUpperCase();
    const name = String(cols[idx.name] || '').trim();
    const department = String(cols[idx.department] || '').trim();

    if (!uid || !name) {
      throw new Error(`CSV line ${i + 1} is missing uid or name.`);
    }
    if (seenUids.has(uid)) {
      throw new Error(`Duplicate UID "${uid}" found in CSV at line ${i + 1}.`);
    }
    seenUids.add(uid);

    const unitNumber = normalizeUnitNumber(cols[idx.unit]);
    const mandatoryAttended = sumIntExpr(cols[idx.mandatory_attended]);
    const mandatoryConducted = sumIntExpr(cols[idx.mandatory_conducted]);
    const specialAttended = sumIntExpr(cols[idx.special_attended]);
    const bonusPct = parseBonusPct(
      cols[idx.listed_percentage],
      mandatoryAttended,
      specialAttended
    );

    rows.push({
      uid,
      name,
      unit_number: unitNumber,
      department,
      mandatory_attended: mandatoryAttended,
      mandatory_conducted: mandatoryConducted,
      special_attended: specialAttended,
      bonus_pct: bonusPct
    });
  }

  return rows;
}

async function seedLegacyVolunteers({ dryRun = false, csvPath = DEFAULT_CSV_PATH } = {}) {
  const rows = parseLegacyCsv(csvPath);
  if (rows.length !== 199) {
    console.warn(`⚠️ Expected 199 legacy volunteer rows, found ${rows.length}.`);
  }

  const uids = rows.map((r) => r.uid);
  const unitCounts = {};
  let bonusCount = 0;

  for (const r of rows) {
    unitCounts[r.unit_number] = (unitCounts[r.unit_number] || 0) + 1;
    if (r.bonus_pct > 0) bonusCount++;
  }

  const client = await db.pool.connect();
  let existingRegUids = [];
  let alreadySeededCount = 0;
  let claimedCount = 0;

  try {
    const regRes = await client.query(
      'SELECT registration_id FROM registrations WHERE registration_id = ANY($1::text[]) ORDER BY registration_id ASC',
      [uids]
    );
    existingRegUids = regRes.rows.map((r) => r.registration_id);

    const existingLegacyRes = await client.query(
      'SELECT uid, claimed_at FROM legacy_volunteers WHERE uid = ANY($1::text[])',
      [uids]
    );
    alreadySeededCount = existingLegacyRes.rows.length;
    claimedCount = existingLegacyRes.rows.filter((r) => r.claimed_at != null).length;

    if (!dryRun) {
      await client.query('BEGIN');
      for (const r of rows) {
        await client.query(
          `INSERT INTO legacy_volunteers (
             uid, name, unit_number, department,
             mandatory_attended, mandatory_conducted, special_attended, bonus_pct
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (uid) DO UPDATE SET
             name = EXCLUDED.name,
             unit_number = EXCLUDED.unit_number,
             department = EXCLUDED.department,
             mandatory_attended = EXCLUDED.mandatory_attended,
             mandatory_conducted = EXCLUDED.mandatory_conducted,
             special_attended = EXCLUDED.special_attended,
             bonus_pct = EXCLUDED.bonus_pct`,
          [
            r.uid,
            r.name,
            r.unit_number,
            r.department,
            r.mandatory_attended,
            r.mandatory_conducted,
            r.special_attended,
            r.bonus_pct
          ]
        );
      }
      await client.query('COMMIT');
    }
  } catch (err) {
    if (!dryRun) {
      await client.query('ROLLBACK').catch(() => {});
    }
    throw err;
  } finally {
    client.release();
  }

  const u1066 = rows.find((r) => r.uid === 'PUNSS-U1066');
  const u1066Pct = u1066 && u1066.mandatory_conducted > 0
    ? Math.min(
        100,
        Math.round(
          (((u1066.mandatory_attended + u1066.special_attended) / u1066.mandatory_conducted) *
            100 +
            u1066.bonus_pct) *
            100
        ) / 100
      )
    : null;

  return {
    dryRun,
    totalRows: rows.length,
    unitCounts,
    bonusCount,
    alreadySeededCount,
    claimedCount,
    existingRegUids,
    sampleU1066: u1066 ? { ...u1066, computedPercentage: u1066Pct } : null
  };
}

if (require.main === module) {
  const dryRun = process.argv.includes('--dry-run');
  seedLegacyVolunteers({ dryRun })
    .then(async (report) => {
      console.log('=== Legacy Volunteers Seed Report ===');
      console.log(`Mode: ${report.dryRun ? 'DRY RUN (no DB writes)' : 'LIVE SEED (committed)'}`);
      console.log(`Total CSV rows parsed: ${report.totalRows}`);
      console.log('Unit breakdown:', report.unitCounts);
      console.log(`Rows with bonus_pct > 0: ${report.bonusCount}`);
      console.log(`Existing in legacy_volunteers: ${report.alreadySeededCount} (claimed: ${report.claimedCount})`);
      console.log(
        `UIDs already present in registrations (${report.existingRegUids.length}):`,
        report.existingRegUids.length ? report.existingRegUids : 'None'
      );
      if (report.sampleU1066) {
        console.log(
          `Sample PUNSS-U1066 -> attended=${report.sampleU1066.mandatory_attended}+${report.sampleU1066.special_attended}, conducted=${report.sampleU1066.mandatory_conducted}, bonus=${report.sampleU1066.bonus_pct}% => ${report.sampleU1066.computedPercentage}%`
        );
      }
      await db.pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('❌ Legacy seed failed:', err.message || err);
      await db.pool.end().catch(() => {});
      process.exit(1);
    });
}

module.exports = {
  parseLegacyCsv,
  seedLegacyVolunteers
};
