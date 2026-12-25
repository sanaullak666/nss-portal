/**
 * Shared Percentage-Based NSS Attendance Reporting Engine
 * Used consistently across Admin, Coordinator, and Volunteer dashboards.
 *
 * Formula:
 *   Attendance Percentage = (Attended Events / Total Finalized Eligible Events) * 100
 *
 * Rules enforced:
 * - Credit hours never affect percentage calculations.
 * - Each unique (event, volunteer) pair counts at most once.
 * - Unmarked, open/live, or unverified check-in records never count as absences
 *   and are excluded from finalized attendance denominators.
 */

function toYmd(val) {
  if (!val) return '';
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  }
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
}

/**
 * Indian University Academic Year calendar (June - May).
 * Example: 2026-12-05 -> "2026-27", 2026-03-10 -> "2025-26".
 */
function getAcademicYearLabel(dateStr) {
  const ymd = toYmd(dateStr);
  if (!ymd || ymd.length < 7) return 'Unknown';
  const year = Number(ymd.slice(0, 4));
  const month = Number(ymd.slice(5, 7));
  if (!Number.isInteger(year) || !Number.isInteger(month)) return 'Unknown';
  const startYear = month >= 6 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

const LEGACY_EVENT_CUTOFF_YMD = '2026-12-18';

function computePercentage(attended, finalized) {
  if (!finalized || finalized <= 0) return null;
  return Math.round((attended / finalized) * 1000) / 10;
}

function computeAdjustedPercentage(attended, conducted, bonusPct = 0, useTwoDecimals = false) {
  const safeBonus = Number(bonusPct || 0);
  if (!conducted || conducted <= 0) {
    if (attended > 0) return Math.min(100, Math.round((100 + safeBonus) * 100) / 100);
    if (safeBonus > 0) return Math.min(100, Math.round(safeBonus * 100) / 100);
    return null;
  }
  const raw = (attended / conducted) * 100 + safeBonus;
  const clamped = Math.min(100, raw);
  if (useTwoDecimals || safeBonus > 0 || attended > conducted) {
    return Math.round(clamped * 100) / 100;
  }
  return Math.round(clamped * 10) / 10;
}

function isEventFinalized(eventRow) {
  return Boolean(eventRow && eventRow.status === 'closed');
}

function computeAttendanceReport({
  volunteers = [],
  events = [],
  attendanceRows = [],
  signupRows = [],
  unitsList = ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6'],
  filters = {},
  includeHistory = false
} = {}) {
  const {
    scopedUnit = null,
    unit = '',
    department = '',
    standing = '',
    academicYear = '',
    eventId = '',
    volunteerId = '',
    search = '',
    startDate = '',
    endDate = ''
  } = filters;

  const lockedUnit = scopedUnit || (unit && unit !== 'ALL' ? unit : null);

  // 1. Deduplicate volunteers
  const volunteerMap = new Map();
  for (const v of volunteers) {
    if (!v || !v.id || volunteerMap.has(v.id)) continue;
    volunteerMap.set(v.id, {
      ...v,
      enrolled_date_ymd: v.enrolled_date_ymd || toYmd(v.created_at) || '1970-01-01',
      total_hours: parseFloat(v.total_hours || 0)
    });
  }

  // 2. Deduplicate attendance by (event_id, volunteer_id), keeping verified = true if duplicates exist
  const attMap = new Map();
  const eventVerifiedCounts = new Map();
  for (const a of attendanceRows) {
    if (!a || !a.event_id || !a.volunteer_id) continue;
    const key = `${a.event_id}:${a.volunteer_id}`;
    const prev = attMap.get(key);
    if (!prev || (!prev.verified && a.verified === true)) {
      attMap.set(key, {
        event_id: a.event_id,
        volunteer_id: a.volunteer_id,
        verified: Boolean(a.verified),
        method: a.method || null,
        checkin_time: a.checkin_time || null
      });
    }
  }
  for (const a of attMap.values()) {
    if (a.verified) {
      eventVerifiedCounts.set(a.event_id, (eventVerifiedCounts.get(a.event_id) || 0) + 1);
    }
  }

  // 3. Deduplicate signups by (event_id, volunteer_id)
  const signupMap = new Map();
  const eventApprovedSignupCounts = new Map();
  for (const s of signupRows) {
    if (!s || !s.event_id || !s.volunteer_id) continue;
    const key = `${s.event_id}:${s.volunteer_id}`;
    if (!signupMap.has(key) || s.status === 'approved') {
      signupMap.set(key, {
        event_id: s.event_id,
        volunteer_id: s.volunteer_id,
        status: s.status
      });
    }
  }
  for (const s of signupMap.values()) {
    if (s.status === 'approved') {
      eventApprovedSignupCounts.set(
        s.event_id,
        (eventApprovedSignupCounts.get(s.event_id) || 0) + 1
      );
    }
  }

  // 4. Deduplicate valid conducted/active events (exclude draft, scheduled & cancelled)
  const eventMap = new Map();
  for (const e of events) {
    if (!e || !e.id || eventMap.has(e.id)) continue;
    if (e.status === 'draft' || e.status === 'scheduled' || e.status === 'cancelled') continue;
    const eventYmd = e.event_date_ymd || toYmd(e.event_date);
    eventMap.set(e.id, {
      ...e,
      event_date_ymd: eventYmd,
      academicYear: getAcademicYearLabel(eventYmd),
      isFinalized: isEventFinalized(e)
    });
  }

  // 5. Role-locked base sets (for dropdown filter options)
  const roleScopedVolunteers = Array.from(volunteerMap.values()).filter(
    (v) => v.status === 'active' && (!scopedUnit || v.unit_number === scopedUnit)
  );

  const roleScopedEvents = Array.from(eventMap.values()).filter(
    (e) => !scopedUnit || e.unit_number === scopedUnit || e.unit_number == null
  );

  const academicYearSet = new Set();
  for (const e of roleScopedEvents) {
    if (e.academicYear && e.academicYear !== 'Unknown') {
      academicYearSet.add(e.academicYear);
    }
  }
  const academicYears = Array.from(academicYearSet).sort().reverse();
  const departments = Array.from(
    new Set(roleScopedVolunteers.map((v) => v.department).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  // 6. Apply interactive filters cleanly so cards, charts, and tables update together
  const searchTerm = String(search || '').trim().toLowerCase();

  const filteredVolunteers = roleScopedVolunteers.filter((v) => {
    if (lockedUnit && v.unit_number !== lockedUnit) return false;
    if (department && v.department !== department) return false;
    if (volunteerId && String(v.id) !== String(volunteerId)) return false;
    if (searchTerm) {
      const hay = [
        v.name,
        v.email,
        v.reg_code,
        v.univ_reg_no,
        v.department,
        v.unit_number
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    return true;
  });

  const filteredEvents = roleScopedEvents
    .filter((e) => {
      if (lockedUnit && e.unit_number && e.unit_number !== lockedUnit) return false;
      if (academicYear && e.academicYear !== academicYear) return false;
      if (eventId && String(e.id) !== String(eventId)) return false;
      if (startDate && e.event_date_ymd < startDate) return false;
      if (endDate && e.event_date_ymd > endDate) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.event_date_ymd !== b.event_date_ymd) {
        return a.event_date_ymd < b.event_date_ymd ? 1 : -1;
      }
      return b.id - a.id;
    });

  // 7. Initialize accumulators
  const volAccum = new Map();
  for (const v of filteredVolunteers) {
    const isLegacy = Boolean(
      v.legacy_uid ||
        (v.legacy_mandatory_attended !== undefined && v.legacy_mandatory_attended !== null)
    );
    volAccum.set(v.id, {
      id: v.id,
      name: v.name,
      email: v.email,
      reg_code: v.reg_code,
      univ_reg_no: v.univ_reg_no || '',
      unit_number: v.unit_number,
      department: v.department,
      year_of_study: v.year_of_study,
      total_hours: v.total_hours,
      isLegacy,
      legacyMandatoryAttended: Number(v.legacy_mandatory_attended || 0),
      legacyMandatoryConducted: Number(v.legacy_mandatory_conducted || 0),
      legacySpecialAttended: Number(v.legacy_special_attended || 0),
      legacyBonusPct: Number(v.legacy_bonus_pct || 0),
      newNormalAttended: 0,
      newSpecialAttended: 0,
      attendedEvents: 0,
      missedEvents: 0,
      notMarkedEvents: 0,
      history: includeHistory ? [] : null
    });
  }

  const targetUnits = lockedUnit ? [lockedUnit] : unitsList;
  const unitAccum = new Map();
  for (const u of targetUnits) {
    unitAccum.set(u, {
      unit_number: u,
      volunteers: filteredVolunteers.filter((v) => v.unit_number === u).length,
      conductedEventIds: new Set(),
      attendedInstances: 0,
      missedInstances: 0,
      unmarkedInstances: 0,
      legacyAttendedInstances: 0,
      legacyMissedInstances: 0,
      hasLegacy: false,
      volunteerPercentages: []
    });
  }

  const yearAccum = new Map();
  const ensureYearAcc = (ay) => {
    if (!yearAccum.has(ay)) {
      yearAccum.set(ay, {
        academicYear: ay,
        conductedEventIds: new Set(),
        attended: 0,
        missed: 0,
        unmarked: 0
      });
    }
    return yearAccum.get(ay);
  };

  const eventReports = [];
  let totalAttendedInstances = 0;
  let totalMissedInstances = 0;
  let totalUnmarkedInstances = 0;
  let totalConductedEvents = 0;

  // 8. Evaluate each unique (event, volunteer) eligibility pair once
  for (const ev of filteredEvents) {
    const isSpecialEvent = Boolean(ev.is_special);
    let evEligible = 0;
    let evPresent = 0;
    let evAbsent = 0;
    let evNotMarked = 0;

    for (const v of filteredVolunteers) {
      if (ev.unit_number && ev.unit_number !== v.unit_number) continue;
      const va = volAccum.get(v.id);
      if (va.isLegacy && ev.event_date_ymd && ev.event_date_ymd <= LEGACY_EVENT_CUTOFF_YMD) {
        continue;
      }

      const key = `${ev.id}:${v.id}`;
      const att = attMap.get(key) || null;

      evEligible += 1;

      let status = 'not_marked';
      if (att && att.verified === true) {
        status = 'present';
      } else if (isSpecialEvent) {
        status = 'not_marked';
      } else if (att && att.verified === false) {
        status = 'not_marked';
      } else if (ev.isFinalized) {
        status = 'absent';
      } else {
        status = 'not_marked';
      }

      const ua = unitAccum.get(v.unit_number);
      const ya = ensureYearAcc(ev.academicYear);

      if (status === 'present') {
        evPresent += 1;
        totalAttendedInstances += 1;
        va.attendedEvents += 1;
        if (isSpecialEvent) {
          va.newSpecialAttended += 1;
        } else {
          va.newNormalAttended += 1;
          if (ua) ua.conductedEventIds.add(ev.id);
          ya.conductedEventIds.add(ev.id);
        }
        if (ua) ua.attendedInstances += 1;
        ya.attended += 1;
      } else if (status === 'absent') {
        evAbsent += 1;
        totalMissedInstances += 1;
        va.missedEvents += 1;
        if (ua) {
          ua.missedInstances += 1;
          ua.conductedEventIds.add(ev.id);
        }
        ya.missed += 1;
        ya.conductedEventIds.add(ev.id);
      } else {
        evNotMarked += 1;
        totalUnmarkedInstances += 1;
        va.notMarkedEvents += 1;
        if (ua) ua.unmarkedInstances += 1;
        ya.unmarked += 1;
      }

      if (includeHistory) {
        va.history.push({
          event_id: ev.id,
          title: ev.title,
          event_date: ev.event_date_ymd,
          start_time: ev.start_time ? String(ev.start_time).slice(0, 5) : '',
          end_time: ev.end_time ? String(ev.end_time).slice(0, 5) : '',
          venue: ev.venue || '',
          unit_number: ev.unit_number || null,
          is_special: isSpecialEvent,
          event_status: ev.status,
          academicYear: ev.academicYear,
          attendanceStatus: status,
          method: att?.method || null,
          checkin_time: att?.checkin_time || null
        });
      }
    }

    const evFinalized = isSpecialEvent ? evPresent : evPresent + evAbsent;
    if (!isSpecialEvent && (ev.isFinalized || evPresent > 0)) {
      totalConductedEvents += 1;
    }

    const evPct = computePercentage(evPresent, evFinalized);
    eventReports.push({
      id: ev.id,
      title: ev.title,
      event_date: ev.event_date_ymd,
      unit_number: ev.unit_number || null,
      is_special: isSpecialEvent,
      status: ev.status,
      academicYear: ev.academicYear,
      isFinalized: ev.isFinalized,
      expectedVolunteers: evEligible,
      presentCount: evPresent,
      absentCount: evAbsent,
      notMarkedCount: evNotMarked,
      finalizedCount: evFinalized,
      attendancePercentage: evPct ?? 0,
      hasAttendanceData: evFinalized > 0
    });
  }

  // 9. Build volunteer-wise report list
  const matchesStanding = (row) => {
    if (!standing) return true;
    if (standing === 'good') return row.hasAttendanceData && row.attendancePercentage >= 75;
    if (standing === 'moderate') {
      return (
        row.hasAttendanceData && row.attendancePercentage >= 50 && row.attendancePercentage < 75
      );
    }
    if (standing === 'low') return row.hasAttendanceData && row.attendancePercentage < 50;
    if (standing === 'no_data') return !row.hasAttendanceData;
    return true;
  };

  const includeLegacyBaseline = !eventId && !startDate && !endDate && !academicYear;

  let totalLegacyAttendedInstances = 0;
  let totalLegacyMissedInstances = 0;
  let anyLegacyVolunteers = false;
  const legacyAwareVolunteersWithData = [];

  const allComputedVolunteers = Array.from(volAccum.values()).map((v) => {
    const isUsingLegacy = includeLegacyBaseline && v.isLegacy;
    const baseAttended = isUsingLegacy ? v.legacyMandatoryAttended + v.legacySpecialAttended : 0;
    const baseConducted = isUsingLegacy ? v.legacyMandatoryConducted : 0;
    const baseMissed = isUsingLegacy ? Math.max(0, baseConducted - v.legacyMandatoryAttended) : 0;
    const bonusPct = isUsingLegacy ? v.legacyBonusPct : 0;

    const attendedEvents = baseAttended + v.newNormalAttended + v.newSpecialAttended;
    const finalized = baseConducted + v.newNormalAttended + v.missedEvents;
    const pct = computeAdjustedPercentage(attendedEvents, finalized, bonusPct, v.isLegacy);
    const hasAttendanceData = finalized > 0 || attendedEvents > 0;

    const computedRow = {
      ...v,
      attendedEvents,
      totalEvents: finalized,
      bonusPct,
      attendancePercentage: pct ?? 0,
      hasAttendanceData
    };

    if (isUsingLegacy) {
      anyLegacyVolunteers = true;
      totalLegacyAttendedInstances += baseAttended;
      totalLegacyMissedInstances += baseMissed;
      const yaLegacy = ensureYearAcc('2026-27');
      yaLegacy.attended += baseAttended;
      yaLegacy.missed += baseMissed;
      const ua = unitAccum.get(v.unit_number);
      if (ua) {
        ua.hasLegacy = true;
        ua.legacyAttendedInstances += baseAttended;
        ua.legacyMissedInstances += baseMissed;
      }
    }

    if (hasAttendanceData) {
      legacyAwareVolunteersWithData.push(computedRow);
      const ua = unitAccum.get(v.unit_number);
      if (ua) ua.volunteerPercentages.push(computedRow.attendancePercentage);
    }

    return computedRow;
  });

  const volunteerReports = allComputedVolunteers
    .filter(matchesStanding)
    .sort((a, b) => {
      if (a.hasAttendanceData !== b.hasAttendanceData) return a.hasAttendanceData ? -1 : 1;
      if (b.attendancePercentage !== a.attendancePercentage) {
        return b.attendancePercentage - a.attendancePercentage;
      }
      if (b.attendedEvents !== a.attendedEvents) return b.attendedEvents - a.attendedEvents;
      return a.name.localeCompare(b.name);
    });

  // 10. Build unit comparisons (roll up legacy baselines + bonuses for units containing legacy volunteers)
  const unitComparisons = Array.from(unitAccum.values()).map((u) => {
    const attendedTotal = u.attendedInstances + u.legacyAttendedInstances;
    const missedTotal = u.missedInstances + u.legacyMissedInstances;
    const finalized = attendedTotal + missedTotal;
    const pct =
      u.hasLegacy && u.volunteerPercentages.length > 0
        ? Math.round(
            (u.volunteerPercentages.reduce((sum, x) => sum + x, 0) /
              u.volunteerPercentages.length) *
              100
          ) / 100
        : computePercentage(attendedTotal, finalized);
    return {
      unit_number: u.unit_number,
      volunteers: u.volunteers,
      conductedEvents: u.conductedEventIds.size,
      attendedInstances: attendedTotal,
      missedInstances: missedTotal,
      unmarkedInstances: u.unmarkedInstances,
      attendancePercentage: pct ?? 0,
      hasAttendanceData: finalized > 0 || (u.hasLegacy && u.volunteerPercentages.length > 0)
    };
  });

  // 11. Chronological attendance trend over time (events with finalized attendance)
  const attendanceTrend = [...eventReports]
    .filter((e) => e.hasAttendanceData)
    .reverse()
    .map((e) => ({
      event_id: e.id,
      label: `${e.event_date.slice(5)} · ${e.title.length > 16 ? `${e.title.slice(0, 15)}…` : e.title}`,
      title: e.title,
      event_date: e.event_date,
      presentCount: e.presentCount,
      absentCount: e.absentCount,
      finalizedCount: e.finalizedCount,
      attendancePercentage: e.attendancePercentage
    }));

  // 12. Academic-year-wise breakdown
  const academicYearBreakdown = Array.from(yearAccum.values())
    .map((y) => {
      const finalized = y.attended + y.missed;
      const pct = computePercentage(y.attended, finalized);
      return {
        academicYear: y.academicYear,
        conductedEvents: y.conductedEventIds.size,
        attended: y.attended,
        missed: y.missed,
        unmarked: y.unmarked,
        totalEvents: finalized,
        attendancePercentage: pct ?? 0,
        hasAttendanceData: finalized > 0
      };
    })
    .sort((a, b) => (a.academicYear < b.academicYear ? 1 : -1));

  const totalAttendedWithLegacy = totalAttendedInstances + totalLegacyAttendedInstances;
  const totalMissedWithLegacy = totalMissedInstances + totalLegacyMissedInstances;
  const totalFinalizedInstances = totalAttendedWithLegacy + totalMissedWithLegacy;
  const overallPct =
    anyLegacyVolunteers && legacyAwareVolunteersWithData.length > 0
      ? Math.round(
          (legacyAwareVolunteersWithData.reduce((sum, x) => sum + x.attendancePercentage, 0) /
            legacyAwareVolunteersWithData.length) *
            100
        ) / 100
      : computePercentage(totalAttendedWithLegacy, totalFinalizedInstances);

  return {
    summary: {
      totalEventsConducted: totalConductedEvents,
      totalEventsInScope: filteredEvents.length,
      totalVolunteers: filteredVolunteers.length,
      totalAttendanceRecords: totalFinalizedInstances,
      totalAttendedInstances: totalAttendedWithLegacy,
      totalMissedInstances: totalMissedWithLegacy,
      totalUnmarkedInstances,
      overallAttendancePercentage: overallPct ?? 0,
      hasAttendanceData:
        totalFinalizedInstances > 0 ||
        (anyLegacyVolunteers && legacyAwareVolunteersWithData.length > 0)
    },
    volunteerReports,
    eventReports,
    unitComparisons,
    attendanceTrend,
    academicYearBreakdown,
    filterOptions: {
      academicYears,
      units: scopedUnit ? [scopedUnit] : unitsList,
      departments,
      events: roleScopedEvents
        .map((e) => ({
          id: e.id,
          title: e.title,
          event_date: e.event_date_ymd,
          unit_number: e.unit_number || null,
          academicYear: e.academicYear
        }))
        .sort((a, b) => (a.event_date < b.event_date ? 1 : -1)),
      volunteers: roleScopedVolunteers
        .map((v) => ({
          id: v.id,
          name: v.name,
          reg_code: v.reg_code,
          unit_number: v.unit_number
        }))
        .sort((a, b) => a.name.localeCompare(b.name))
    }
  };
}

module.exports = {
  LEGACY_EVENT_CUTOFF_YMD,
  toYmd,
  getAcademicYearLabel,
  computePercentage,
  computeAdjustedPercentage,
  isEventFinalized,
  computeAttendanceReport
};
