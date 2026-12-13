const assert = require('assert');
const db = require('../config/database');
const OdModel = require('../models/odModel');
const odController = require('../controllers/odController');
const {
  computeWindowState,
  determineAttendanceEligibility,
  parseIstDateTime,
  formatIstParts
} = require('../utils/odHelper');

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
  console.log('1. Running pure helper tests (IST timezone, availability states, eligibility)...');

  // Test IST date/time parsing (+05:30)
  const openUtc = parseIstDateTime('2026-12-15', '09:30');
  assert(openUtc instanceof Date && !Number.isNaN(openUtc.getTime()), 'Valid IST date should parse');
  assert.strictEqual(openUtc.toISOString(), '2026-12-15T04:00:00.000Z', '09:30 IST === 04:00 UTC');
  assert.strictEqual(parseIstDateTime('2026-02-30', '10:00'), null, 'Overflow date Feb 30 must reject');

  const closeUtc = parseIstDateTime('2026-12-15', '17:00');
  const winStub = { status: 'scheduled', opening_at: openUtc, closing_at: closeUtc };

  assert.strictEqual(
    computeWindowState(winStub, new Date('2026-12-15T03:59:59.000Z')),
    'scheduled',
    'Before opening_at must be scheduled'
  );
  assert.strictEqual(
    computeWindowState(winStub, new Date('2026-12-15T04:00:00.000Z')),
    'open',
    'At opening_at must be open'
  );
  assert.strictEqual(
    computeWindowState(winStub, new Date('2026-12-15T11:29:59.000Z')),
    'open',
    'Before closing_at must be open'
  );
  assert.strictEqual(
    computeWindowState(winStub, new Date('2026-12-15T11:30:00.000Z')),
    'closed',
    'At closing_at must auto-close'
  );
  assert.strictEqual(
    computeWindowState({ ...winStub, status: 'draft' }, new Date('2026-12-15T06:00:00.000Z')),
    'draft',
    'Draft remains draft'
  );
  assert.strictEqual(
    computeWindowState({ ...winStub, status: 'manually_closed' }, new Date('2026-12-15T06:00:00.000Z')),
    'manually_closed',
    'Manually closed stays manually_closed'
  );

  // Eligibility rules
  assert.deepStrictEqual(
    determineAttendanceEligibility({ id: 1, verified: true }, { signup_status: 'approved' }).eligible,
    true,
    'PRESENT (verified attendance) must be eligible'
  );
  assert.deepStrictEqual(
    determineAttendanceEligibility({ id: 2, verified: false }, { signup_status: 'approved' }).eligible,
    false,
    'UNVERIFIED check-in must not be eligible'
  );
  assert.deepStrictEqual(
    determineAttendanceEligibility(null, { signup_status: 'approved' }).attendance_status,
    'ABSENT',
    'Approved signup without attendance row must be ABSENT'
  );
  assert.strictEqual(
    determineAttendanceEligibility(null, null).eligible,
    false,
    'No attendance record must not be eligible'
  );

  console.log('2. Running DB-backed integration tests for OD workflow...');

  // Pick a real admin user and real volunteers (or create isolated test records cleaned up in finally)
  const [adminUsers] = await db.query(
    "SELECT id, name, email, username FROM users WHERE role = 'admin' AND status = 'active' LIMIT 1"
  );
  assert(adminUsers.length > 0, 'At least one active admin user must exist for integration test');
  const adminUser = adminUsers[0];

  let testEventId = null;
  let createdWindowId = null;
  const createdRegIds = [];
  const createdUserIds = [];

  async function seedTestVolunteer(idx, suffix) {
    const uniq = `${Date.now()}${idx}`;
    const [regRes] = await db.query(
      `INSERT INTO registrations (
         registration_id, unit_number, department, course, year_of_study,
         applicant_name, univ_reg_no, email, contact_number, gender, dob, age,
         blood_group, aadhaar_number, aadhaar_hash, aadhaar_last4,
         native_state, present_address, permanent_address,
         languages_spoken, is_previous_volunteer, status
       ) VALUES (?, 'UNIT 1', 'Department of Computer Science', 'MCA', 'I Year',
                 ?, ?, ?, '9000000000', 'Female', '2004-05-10', 22,
                 'O+', ?, ?, '0000', 'Puducherry', 'Hostel A', 'Home B', '["English"]', 'No', 'Selected')`,
      [
        `ODTEST-${uniq}`,
        `__TEST_VOL_${suffix}__`,
        `ODTESTREG${uniq}`,
        `odtest_${uniq}@example.com`,
        `enc_${uniq}`,
        `hash_${uniq}`
      ]
    );
    const regRowId = regRes.insertId;
    createdRegIds.push(regRowId);

    const [usrRes] = await db.query(
      `INSERT INTO users (name, email, username, password_hash, role, unit_number, status)
       VALUES (?, ?, NULL, 'dummy_hash', 'volunteer', 'UNIT 1', 'active')`,
      [`__TEST_VOL_${suffix}__`, `odtest_${uniq}@example.com`]
    );
    const userId = usrRes.insertId;
    createdUserIds.push(userId);

    const [volRes] = await db.query(
      `INSERT INTO volunteers (user_id, registration_id, unit_number, department, year_of_study, total_hours, status)
       VALUES (?, ?, 'UNIT 1', 'Department of Computer Science', 'I Year', 0, 'active')`,
      [userId, regRowId]
    );
    return {
      volunteer_id: volRes.insertId,
      user_id: userId,
      email: `odtest_${uniq}@example.com`
    };
  }

  try {
    const presentVol = await seedTestVolunteer(1, 'PRESENT');
    const absentVol = await seedTestVolunteer(2, 'ABSENT');
    const unrecordedVol = await seedTestVolunteer(3, 'UNRECORDED');
    // Verify existing events show up in selectable dropdown without error
    const preEvents = await OdModel.listSelectableEvents({});
    assert(Array.isArray(preEvents), 'Selectable events must be an array');

    const [evCountBeforeRows] = await db.query('SELECT COUNT(*)::int AS cnt FROM events');
    const evCountBefore = evCountBeforeRows[0].cnt;

    // Create 1 attendance event in existing events table (simulating Events module creation)
    const [evIns] = await db.query(
      `INSERT INTO events (title, description, event_date, start_time, end_time, venue, hours_credit, unit_number, qr_secret, status, created_by)
       VALUES (?, ?, CURRENT_DATE, '09:00', '12:00', 'Main Auditorium', 3, NULL, 'od_test_secret_hash_only', 'closed', ?)`,
      ['__TEST_OD_EVENT__', 'Temporary OD integration test event', adminUser.id]
    );
    testEventId = evIns.insertId;

    // Give presentVol verified PRESENT attendance; give absentVol approved signup with NO attendance row (ABSENT)
    await db.query(
      `INSERT INTO event_signups (event_id, volunteer_id, status) VALUES (?, ?, 'approved'), (?, ?, 'approved')`,
      [testEventId, presentVol.volunteer_id, testEventId, absentVol.volunteer_id]
    );
    await db.query(
      `INSERT INTO attendance (event_id, volunteer_id, method, verified, verified_by)
       VALUES (?, ?, 'manual', TRUE, ?)`,
      [testEventId, presentVol.volunteer_id, adminUser.id]
    );

    // Ensure event appears in OD selector & retrieves accurate read-only details + attendance eligibility
    const selectableAfter = await OdModel.listSelectableEvents({ search: '__TEST_OD_EVENT__' });
    assert.strictEqual(selectableAfter.length, 1, 'Newly created event appears in OD event selector');
    assert.strictEqual(selectableAfter[0].present_count, 1, 'Should show 1 verified PRESENT volunteer');

    const eligRes = mockRes();
    await odController.getEventEligibility(
      { params: { eventId: String(testEventId) } },
      eligRes
    );
    assert.strictEqual(eligRes.result.statusCode, 200);
    assert.strictEqual(eligRes.result.body.event.title, '__TEST_OD_EVENT__');
    assert.strictEqual(eligRes.result.body.summary.presentCount, 1);
    assert.strictEqual(eligRes.result.body.summary.absentCount, 1);

    // Create an OD window OPEN right now in Asia/Kolkata (-1h to +2h IST)
    const oneHourAgo = formatIstParts(new Date(Date.now() - 60 * 60 * 1000));
    const twoHoursLater = formatIstParts(new Date(Date.now() + 2 * 60 * 60 * 1000));

    const createWinRes = mockRes();
    await odController.createOdWindow(
      {
        user: adminUser,
        body: {
          event_id: testEventId,
          open_date: oneHourAgo.date,
          open_time: oneHourAgo.time,
          close_date: twoHoursLater.date,
          close_time: twoHoursLater.time,
          instructions: 'Present volunteers only',
          action: 'publish'
        }
      },
      createWinRes
    );
    assert.strictEqual(createWinRes.result.statusCode, 201, 'Create OD window should return 201');
    createdWindowId = createWinRes.result.body.window.id;
    assert.strictEqual(createWinRes.result.body.window.effective_status, 'open');

    // Confirm ZERO duplicate event was created when configuring OD window
    const [evCountAfterRows] = await db.query('SELECT COUNT(*)::int AS cnt FROM events');
    assert.strictEqual(
      evCountAfterRows[0].cnt,
      evCountBefore + 1,
      'OD window configuration must NEVER duplicate events table rows'
    );

    // Verify volunteer opportunities visibility
    const presentOppRes = mockRes();
    await odController.listVolunteerOpportunities({ user: { id: presentVol.user_id } }, presentOppRes);
    assert(
      presentOppRes.result.body.eligibleOpenWindows.some((w) => w.window_id === createdWindowId),
      'PRESENT volunteer must see the open OD window'
    );

    const absentOppRes = mockRes();
    await odController.listVolunteerOpportunities({ user: { id: absentVol.user_id } }, absentOppRes);
    assert(
      !absentOppRes.result.body.eligibleOpenWindows.some((w) => w.window_id === createdWindowId),
      'ABSENT volunteer must NOT see open OD window as eligible'
    );

    // ABSENT volunteer cannot apply (403)
    const absentApplyRes = mockRes();
    await odController.applyForOd(
      { user: { id: absentVol.user_id, email: absentVol.email }, params: { windowId: String(createdWindowId) }, body: {} },
      absentApplyRes
    );
    assert.strictEqual(absentApplyRes.result.statusCode, 403, 'ABSENT volunteer apply must be blocked');

    // Volunteer with NO attendance record cannot apply (403)
    if (unrecordedVol) {
      const noAttApplyRes = mockRes();
      await odController.applyForOd(
        { user: { id: unrecordedVol.user_id, email: unrecordedVol.email }, params: { windowId: String(createdWindowId) }, body: {} },
        noAttApplyRes
      );
      assert.strictEqual(noAttApplyRes.result.statusCode, 403, 'Volunteer without attendance must be blocked');
    }

    // PRESENT volunteer can apply (201)
    const presentApplyRes = mockRes();
    await odController.applyForOd(
      {
        user: { id: presentVol.user_id, email: presentVol.email },
        params: { windowId: String(createdWindowId) },
        body: { reason: 'Missed 10 AM class for NSS camp' }
      },
      presentApplyRes
    );
    assert.strictEqual(presentApplyRes.result.statusCode, 201, 'PRESENT volunteer apply must succeed');
    const createdAppId = presentApplyRes.result.body.applicationId;

    // Duplicate application must fail (409)
    const dupApplyRes = mockRes();
    await odController.applyForOd(
      { user: { id: presentVol.user_id, email: presentVol.email }, params: { windowId: String(createdWindowId) }, body: {} },
      dupApplyRes
    );
    assert.strictEqual(dupApplyRes.result.statusCode, 409, 'Duplicate OD application must be rejected');

    // Admin approve & reject workflow + audit trail
    const approveRes = mockRes();
    await odController.decideOdApplication(
      {
        user: adminUser,
        params: { id: String(createdAppId) },
        body: { decision: 'approved', admin_remarks: 'Verified attendance & hours.' }
      },
      approveRes
    );
    assert.strictEqual(approveRes.result.statusCode, 200);

    // Manually close window -> volunteer cannot submit new apply, existing application stays preserved
    const closeWinRes = mockRes();
    await odController.updateOdWindowStatus(
      { user: adminUser, params: { id: String(createdWindowId) }, body: { status: 'manually_closed' } },
      closeWinRes
    );
    assert.strictEqual(closeWinRes.result.statusCode, 200);
    assert.strictEqual(closeWinRes.result.body.window.effective_status, 'manually_closed');

    // Verify existing application remains available after window closes
    const afterCloseVolRes = mockRes();
    await odController.listVolunteerOpportunities({ user: { id: presentVol.user_id } }, afterCloseVolRes);
    const savedApp = afterCloseVolRes.result.body.myApplications.find((a) => a.application.id === createdAppId);
    assert(savedApp, 'Existing application must remain visible after window closure');
    assert.strictEqual(savedApp.application.status, 'approved');
    assert.strictEqual(savedApp.application.admin_remarks, 'Verified attendance & hours.');
    assert(savedApp.application.decided_by_name, 'Admin decider name must be recorded');
    assert(savedApp.application.decided_at, 'Decision timestamp must be recorded');

    // Also test reject decision still works
    const rejectRes = mockRes();
    await odController.decideOdApplication(
      {
        user: adminUser,
        params: { id: String(createdAppId) },
        body: { decision: 'rejected', admin_remarks: 'Testing rejection remark.' }
      },
      rejectRes
    );
    assert.strictEqual(rejectRes.result.statusCode, 200);

    // Also test bulk decision workflow (approve & reject batch)
    const bulkApproveRes = mockRes();
    await odController.decideBulkOdApplications(
      {
        user: adminUser,
        body: {
          application_ids: [createdAppId],
          decision: 'approved',
          admin_remarks: 'Bulk approved in verification test.'
        }
      },
      bulkApproveRes
    );
    assert.strictEqual(bulkApproveRes.result.statusCode, 200, 'Bulk OD approval must succeed');
    assert.strictEqual(bulkApproveRes.result.body.updatedCount, 1);

    const bulkInvalidRes = mockRes();
    await odController.decideBulkOdApplications(
      {
        user: adminUser,
        body: { application_ids: [], decision: 'approved' }
      },
      bulkInvalidRes
    );
    assert.strictEqual(bulkInvalidRes.result.statusCode, 400, 'Empty bulk selection must return 400');

    // Test admin CRUD on OD applications: update, delete, create (PRESENT only), bulk delete, and window delete
    const updateAppRes = mockRes();
    await odController.updateOdApplication(
      {
        user: adminUser,
        params: { id: String(createdAppId) },
        body: {
          status: 'pending',
          reason: 'Updated reason for period 2',
          admin_remarks: 'Reset to pending by admin edit'
        }
      },
      updateAppRes
    );
    assert.strictEqual(updateAppRes.result.statusCode, 200, 'Admin application edit must succeed');

    const delAppRes = mockRes();
    await odController.deleteOdApplication(
      { user: adminUser, params: { id: String(createdAppId) } },
      delAppRes
    );
    assert.strictEqual(delAppRes.result.statusCode, 200, 'Admin single application delete must succeed');

    const adminCreateAbsentRes = mockRes();
    await odController.createAdminOdApplication(
      {
        user: adminUser,
        body: { od_window_id: createdWindowId, volunteer_id: absentVol.volunteer_id, status: 'approved' }
      },
      adminCreateAbsentRes
    );
    assert.strictEqual(
      adminCreateAbsentRes.result.statusCode,
      403,
      'Admin manual OD add must block ABSENT volunteer'
    );

    const adminCreatePresentRes = mockRes();
    await odController.createAdminOdApplication(
      {
        user: adminUser,
        body: {
          od_window_id: createdWindowId,
          volunteer_id: presentVol.volunteer_id,
          reason: 'Added by coordinator',
          status: 'approved',
          admin_remarks: 'Verified attendance'
        }
      },
      adminCreatePresentRes
    );
    assert.strictEqual(
      adminCreatePresentRes.result.statusCode,
      201,
      'Admin manual OD add must succeed for PRESENT volunteer'
    );
    const adminCreatedAppId = adminCreatePresentRes.result.body.applicationId;

    const bulkDelRes = mockRes();
    await odController.deleteBulkOdApplications(
      { user: adminUser, body: { application_ids: [adminCreatedAppId] } },
      bulkDelRes
    );
    assert.strictEqual(bulkDelRes.result.statusCode, 200, 'Bulk OD application delete must succeed');
    assert.strictEqual(bulkDelRes.result.body.deletedCount, 1);

    // Test scheduled window rejects early application
    const futureOpen = formatIstParts(new Date(Date.now() + 60 * 60 * 1000));
    const futureClose = formatIstParts(new Date(Date.now() + 3 * 60 * 60 * 1000));
    await odController.updateOdWindow(
      {
        user: adminUser,
        params: { id: String(createdWindowId) },
        body: {
          open_date: futureOpen.date,
          open_time: futureOpen.time,
          close_date: futureClose.date,
          close_time: futureClose.time,
          instructions: 'Scheduled future test',
          action: 'publish'
        }
      },
      mockRes()
    );
    await db.query('DELETE FROM od_applications WHERE id = ?', [createdAppId]);
    const earlyApplyRes = mockRes();
    await odController.applyForOd(
      { user: { id: presentVol.user_id, email: presentVol.email }, params: { windowId: String(createdWindowId) }, body: {} },
      earlyApplyRes
    );
    assert.strictEqual(earlyApplyRes.result.statusCode, 400, 'Scheduled (not yet open) window must block apply');

    const delWinRes = mockRes();
    await odController.deleteOdWindow(
      { user: adminUser, params: { id: String(createdWindowId) } },
      delWinRes
    );
    assert.strictEqual(delWinRes.result.statusCode, 200, 'Admin OD window delete must succeed');

    console.log('ALL OD MANAGEMENT TESTS PASSED SUCCESSFULLY!');
  } finally {
    if (testEventId) {
      await db.query('DELETE FROM events WHERE id = ?', [testEventId]);
    }
    for (const uid of createdUserIds) {
      await db.query('DELETE FROM users WHERE id = ?', [uid]);
    }
    for (const rid of createdRegIds) {
      await db.query('DELETE FROM registrations WHERE id = ?', [rid]);
    }
    await db.query("DELETE FROM audit_logs WHERE details LIKE '%__TEST_OD_EVENT__%'");
    await db.pool.end();
  }
}

runTests().catch(async (err) => {
  console.error('OD TEST FAILED:', err);
  try {
    await db.pool.end();
  } catch (e) {}
  process.exit(1);
});
