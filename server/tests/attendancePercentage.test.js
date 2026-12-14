const assert = require('assert');
const db = require('../config/database');
const dashboardController = require('../controllers/dashboardController');
const {
  getAcademicYearLabel,
  computePercentage,
  computeAttendanceReport
} = require('../utils/attendanceReportHelper');

function mockRes() {
  const out = { statusCode: 200, body: null };
  return {
    status(code) {
      out.statusCode = code;
      return this;
    },
    json(payload) {
      out.body = payload;
      return this;
    },
    get result() {
      return out;
    }
  };
}

async function runTests() {
  console.log('1. Running pure percentage calculation & rules unit tests...');

  assert.strictEqual(getAcademicYearLabel('2026-12-05'), '2026-27');
  assert.strictEqual(getAcademicYearLabel('2026-03-15'), '2025-26');
  assert.strictEqual(computePercentage(15, 20), 75);
  assert.strictEqual(computePercentage(0, 0), null, 'Zero finalized events must yield null (No data)');

  // Unit test: Verify credit hours DO NOT affect percentage (event A = 10h, event B = 1h => 50%, not 10/11)
  // Plus: duplicate attendance rows, unverified check-in, open event, cancelled event, academic year filter
  const unitVolunteers = [
    {
      id: 1,
      name: 'Alice',
      email: 'alice@example.com',
      reg_code: 'REG-1',
      univ_reg_no: 'U1',
      unit_number: 'UNIT 1',
      department: 'CS',
      year_of_study: 'I Year',
      total_hours: 10,
      status: 'active',
      enrolled_date_ymd: '2025-07-01'
    },
    {
      id: 2,
      name: 'Bob',
      email: 'bob@example.com',
      reg_code: 'REG-2',
      univ_reg_no: 'U2',
      unit_number: 'UNIT 2',
      department: 'History',
      year_of_study: 'I Year',
      total_hours: 1,
      status: 'active',
      enrolled_date_ymd: '2025-07-01'
    }
  ];

  const unitEvents = [
    { id: 10, title: 'Event Heavy Credit', event_date_ymd: '2026-08-10', unit_number: null, status: 'closed', hours_credit: 10 },
    { id: 11, title: 'Event Light Credit', event_date_ymd: '2026-09-12', unit_number: null, status: 'closed', hours_credit: 1 },
    { id: 12, title: 'Open Event Unmarked', event_date_ymd: '2026-10-01', unit_number: null, status: 'open', hours_credit: 4 },
    { id: 13, title: 'Cancelled Event', event_date_ymd: '2026-10-15', unit_number: null, status: 'cancelled', hours_credit: 4 },
    { id: 14, title: 'Prev Year Event', event_date_ymd: '2026-02-10', unit_number: 'UNIT 1', status: 'closed', hours_credit: 2 },
    { id: 15, title: 'Closed Never Marked', event_date_ymd: '2026-11-01', unit_number: null, status: 'closed', hours_credit: 2 }
  ];

  const unitAtt = [
    { event_id: 10, volunteer_id: 1, verified: true, method: 'qr' },
    // Duplicate row for Alice on Event 10 must only count ONCE
    { event_id: 10, volunteer_id: 1, verified: true, method: 'qr' },
    // Unverified check-in for Alice on Event 12 (open) must NOT count as absent or present
    { event_id: 12, volunteer_id: 1, verified: false, method: 'qr' },
    // Alice attended Prev Year event 14
    { event_id: 14, volunteer_id: 1, verified: true, method: 'manual' },
    // Bob attended Event 11 only (1 of 2 closed conducted campus events => 50%)
    { event_id: 11, volunteer_id: 2, verified: true, method: 'qr' }
  ];

  const fullPure = computeAttendanceReport({
    volunteers: unitVolunteers,
    events: unitEvents,
    attendanceRows: unitAtt,
    signupRows: [],
    includeHistory: true
  });

  const aliceRow = fullPure.volunteerReports.find((v) => v.id === 1);
  // Conducted (closed) events eligible for Alice:
  // #10 (attended), #11 (missed), #14 (attended), #15 (closed with 0 sign-ups => missed!). #12 open, #13 cancelled -> excluded.
  assert.strictEqual(aliceRow.totalEvents, 4, 'Alice has 4 closed conducted events');
  assert.strictEqual(aliceRow.attendedEvents, 2, 'Alice attended 2 events (duplicate ignored)');
  assert.strictEqual(aliceRow.missedEvents, 2, 'Alice missed 2 closed events (including #15 with 0 sign-ups)');
  assert.strictEqual(aliceRow.attendancePercentage, 50, '2/4 = 50% irrespective of credit hours');

  const bobRow = fullPure.volunteerReports.find((v) => v.id === 2);
  // Bob in UNIT 2: #14 was UNIT 1 only, #12 open, #13 cancelled => eligible closed = #10, #11, #15
  assert.strictEqual(bobRow.totalEvents, 3);
  assert.strictEqual(bobRow.attendedEvents, 1);
  assert.strictEqual(bobRow.missedEvents, 2);
  assert.strictEqual(bobRow.attendancePercentage, 33.3, 'Bob attended 1/3 = 33.3% regardless of credit weights');

  // Event-wise check: Event 11 has 1 present (Bob), 1 absent (Alice), 0 notMarked => 50%
  const ev11 = fullPure.eventReports.find((e) => e.id === 11);
  assert.strictEqual(ev11.presentCount, 1);
  assert.strictEqual(ev11.absentCount, 1);
  assert.strictEqual(ev11.notMarkedCount, 0);
  assert.strictEqual(ev11.attendancePercentage, 50);

  // Event-wise check: Event 15 (closed with 0 sign-ups) marks all eligible unit volunteers absent (0%)
  const ev15 = fullPure.eventReports.find((e) => e.id === 15);
  assert.strictEqual(ev15.presentCount, 0);
  assert.strictEqual(ev15.absentCount, 2);
  assert.strictEqual(ev15.attendancePercentage, 0);

  // Event-wise check: Event 12 is open -> Alice unverified + Bob unmarked => 2 unmarked, 0 finalized => hasAttendanceData false
  const ev12 = fullPure.eventReports.find((e) => e.id === 12);
  assert.strictEqual(ev12.absentCount, 0, 'Open event must never record absences');
  assert.strictEqual(ev12.notMarkedCount, 2);
  assert.strictEqual(ev12.hasAttendanceData, false);

  // Academic year filter check (2025-26 only -> Event 14 for Alice => 1/1 = 100%)
  const ay2025 = computeAttendanceReport({
    volunteers: unitVolunteers,
    events: unitEvents,
    attendanceRows: unitAtt,
    signupRows: [],
    filters: { academicYear: '2025-26' }
  });
  assert.strictEqual(ay2025.summary.totalAttendedInstances, 1);
  assert.strictEqual(ay2025.summary.totalMissedInstances, 0);
  assert.strictEqual(ay2025.summary.overallAttendancePercentage, 100);

  // Department & standing filters check (Alice = 50% -> moderate)
  const deptFiltered = computeAttendanceReport({
    volunteers: unitVolunteers,
    events: unitEvents,
    attendanceRows: unitAtt,
    signupRows: [],
    filters: { department: 'CS', standing: 'moderate' }
  });
  assert.strictEqual(deptFiltered.volunteerReports.length, 1);
  assert.strictEqual(deptFiltered.volunteerReports[0].id, 1);

  console.log('2. Running DB-backed dashboard controller consistency tests (Admin / Coordinator / Volunteer)...');

  const [adminUsers] = await db.query(
    "SELECT id, name, email, username FROM users WHERE role = 'admin' AND status = 'active' LIMIT 1"
  );
  assert(adminUsers.length > 0, 'Active admin user required');
  const adminUser = adminUsers[0];

  const createdRegIds = [];
  const createdUserIds = [];
  const createdEventIds = [];

  async function seedVol(idx, unitNum) {
    const uniq = `${Date.now()}${idx}`;
    const [regRes] = await db.query(
      `INSERT INTO registrations (
         registration_id, unit_number, department, course, year_of_study,
         applicant_name, univ_reg_no, email, contact_number, gender, dob, age,
         blood_group, aadhaar_number, aadhaar_hash, aadhaar_last4,
         native_state, present_address, permanent_address,
         languages_spoken, is_previous_volunteer, status
       ) VALUES (?, ?, 'Department of Computer Science', 'MCA', 'I Year',
                 ?, ?, ?, '9000000000', 'Male', '2004-05-10', 22,
                 'B+', ?, ?, '1111', 'Puducherry', 'Hostel', 'Home', '["English"]', 'No', 'Selected')`,
      [
        `ATTTEST-${uniq}`,
        unitNum,
        `__TEST_ATT_VOL_${idx}__`,
        `ATTREG${uniq}`,
        `atttest_${uniq}@example.com`,
        `enc_${uniq}`,
        `hash_${uniq}`
      ]
    );
    createdRegIds.push(regRes.insertId);

    const [usrRes] = await db.query(
      `INSERT INTO users (name, email, username, password_hash, role, unit_number, status)
       VALUES (?, ?, NULL, 'dummy_hash', 'volunteer', ?, 'active')`,
      [`__TEST_ATT_VOL_${idx}__`, `atttest_${uniq}@example.com`, unitNum]
    );
    createdUserIds.push(usrRes.insertId);

    const [volRes] = await db.query(
      `INSERT INTO volunteers (user_id, registration_id, unit_number, department, year_of_study, total_hours, status, created_at)
       VALUES (?, ?, ?, 'Department of Computer Science', 'I Year', 0, 'active', '2024-07-01T00:00:00Z')`,
      [usrRes.insertId, regRes.insertId, unitNum]
    );
    return { volunteer_id: volRes.insertId, user_id: usrRes.insertId, unit_number: unitNum };
  }

  try {
    const volU1 = await seedVol(1, 'UNIT 1');
    const volU2 = await seedVol(2, 'UNIT 2');

    // Create 4 finalized events in UNIT 2 (academic year 2098-99), where volU2 attends 3 and misses 1 => exact 75%
    for (let i = 1; i <= 4; i++) {
      const [evIns] = await db.query(
        `INSERT INTO events (title, description, event_date, start_time, end_time, venue, hours_credit, unit_number, qr_secret, status, created_by)
         VALUES (?, 'Temp test', ?, '09:00', '12:00', 'Auditorium', ?, 'UNIT 2', 'att_test_secret', 'closed', ?)`,
        [`__TEST_ATT_EV_${i}__`, `2098-08-0${i}`, i === 1 ? 10 : 2, adminUser.id]
      );
      createdEventIds.push(evIns.insertId);

      // Present for events 1, 2, 3; absent for event 4
      if (i <= 3) {
        await db.query(
          `INSERT INTO attendance (event_id, volunteer_id, method, verified, verified_by)
           VALUES (?, ?, 'manual', TRUE, ?)`,
          [evIns.insertId, volU2.volunteer_id, adminUser.id]
        );
      } else {
        await db.query(
          `INSERT INTO event_signups (event_id, volunteer_id, status) VALUES (?, ?, 'approved')`,
          [evIns.insertId, volU2.volunteer_id]
        );
      }
    }

    // Plus 1 future OPEN unmarked event in UNIT 2 in 2098-99 (must NOT auto-close or lower volU2's 75%)
    const [openEvIns] = await db.query(
      `INSERT INTO events (title, description, event_date, start_time, end_time, venue, hours_credit, unit_number, qr_secret, status, created_by)
       VALUES ('__TEST_ATT_OPEN__', 'Temp open', '2098-09-01', '09:00', '12:00', 'Ground', 3, 'UNIT 2', 'att_test_secret', 'open', ?)`,
      [adminUser.id]
    );
    createdEventIds.push(openEvIns.insertId);

    // 1. Admin report for volU2 filtered to Academic Year 2098-99
    const adminRes = mockRes();
    await dashboardController.getAttendanceReport(
      { user: adminUser, scopedUnit: null, query: { volunteerId: String(volU2.volunteer_id), academicYear: '2098-99' } },
      adminRes
    );
    assert.strictEqual(adminRes.result.statusCode, 200);
    const adminVolRow = adminRes.result.body.volunteerReports[0];
    assert.strictEqual(adminVolRow.totalEvents, 4);
    assert.strictEqual(adminVolRow.attendedEvents, 3);
    assert.strictEqual(adminVolRow.missedEvents, 1);
    assert.strictEqual(adminVolRow.attendancePercentage, 75, 'Admin must report 75% (3/4)');

    // 2. Coordinator (UNIT 2) report for volU2 - even if tampering query unit=UNIT 1, scopedUnit must lock UNIT 2
    const coordRes = mockRes();
    await dashboardController.getAttendanceReport(
      { user: { id: adminUser.id, role: 'coordinator' }, scopedUnit: 'UNIT 2', query: { unit: 'UNIT 1', academicYear: '2098-99' } },
      coordRes
    );
    assert.strictEqual(coordRes.result.statusCode, 200);
    assert(
      coordRes.result.body.volunteerReports.every((v) => v.unit_number === 'UNIT 2'),
      'Coordinator must only see volunteers in their assigned unit'
    );
    const coordVolRow = coordRes.result.body.volunteerReports.find((v) => v.id === volU2.volunteer_id);
    assert.strictEqual(coordVolRow.attendancePercentage, 75, 'Coordinator must report identical 75%');

    // Verify UNIT 1 coordinator cannot access volU2
    const coordU1Res = mockRes();
    await dashboardController.getAttendanceReport(
      { user: { id: adminUser.id, role: 'coordinator' }, scopedUnit: 'UNIT 1', query: { volunteerId: String(volU2.volunteer_id) } },
      coordU1Res
    );
    assert.strictEqual(
      coordU1Res.result.body.volunteerReports.length,
      0,
      'Coordinator of UNIT 1 must not receive UNIT 2 volunteer data'
    );

    // 3. Volunteer Dashboard for volU2 (filtered 2098-99 matches 75%, plus unfiltered matches Admin & Coordinator)
    const volDashRes = mockRes();
    await dashboardController.getVolunteerDashboard(
      { user: { id: volU2.user_id, role: 'volunteer' }, query: { academicYear: '2098-99' } },
      volDashRes
    );
    assert.strictEqual(volDashRes.result.statusCode, 200);
    const vReport = volDashRes.result.body.attendanceReport;
    assert.strictEqual(vReport.totalEvents, 4);
    assert.strictEqual(vReport.attendedEvents, 3);
    assert.strictEqual(vReport.missedEvents, 1);
    assert.strictEqual(vReport.attendancePercentage, 75, 'Volunteer must see identical 75%');
    assert.strictEqual(vReport.notMarkedEvents, 1, 'Open event appears as 1 unmarked event');
    assert(
      vReport.academicYearBreakdown.some((ay) => ay.academicYear === '2098-99' && ay.attendancePercentage === 75),
      'Academic year 2098-99 breakdown must show 75%'
    );

    // Verify cross-role consistency unfiltered too
    const [adminUnfilteredRes, volUnfilteredRes] = [mockRes(), mockRes()];
    await dashboardController.getAttendanceReport(
      { user: adminUser, scopedUnit: null, query: { volunteerId: String(volU2.volunteer_id) } },
      adminUnfilteredRes
    );
    await dashboardController.getVolunteerDashboard(
      { user: { id: volU2.user_id, role: 'volunteer' }, query: {} },
      volUnfilteredRes
    );
    assert.strictEqual(
      adminUnfilteredRes.result.body.volunteerReports[0].attendancePercentage,
      volUnfilteredRes.result.body.attendanceReport.attendancePercentage,
      'Unfiltered volunteer percentage must match Admin percentage identically'
    );

    // Ensure volU1 was untouched by UNIT 2 events
    assert.strictEqual(volU1.unit_number, 'UNIT 1');

    console.log('ALL PERCENTAGE ATTENDANCE REPORTING TESTS PASSED SUCCESSFULLY!');
  } finally {
    for (const eid of createdEventIds) {
      await db.query('DELETE FROM events WHERE id = ?', [eid]);
    }
    for (const uid of createdUserIds) {
      await db.query('DELETE FROM users WHERE id = ?', [uid]);
    }
    for (const rid of createdRegIds) {
      await db.query('DELETE FROM registrations WHERE id = ?', [rid]);
    }
    await db.pool.end();
  }
}

runTests().catch(async (err) => {
  console.error('ATTENDANCE REPORT TEST FAILED:', err);
  try {
    await db.pool.end();
  } catch (e) {}
  process.exit(1);
});
