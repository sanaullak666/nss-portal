require('dotenv').config();
const assert = require('assert');
const db = require('../config/database');
const constants = require('../config/constants');
const SettingsModel = require('../models/settingsModel');
const AttendanceReportModel = require('../models/attendanceReportModel');
const { generateRegistrationId, computeVolunteerBatch } = require('../utils/helpers');
const RegistrationModel = require('../models/registrationModel');
const { computeAttendanceReport } = require('../utils/attendanceReportHelper');
const legacyController = require('../controllers/legacyController');

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
  return res;
}

function makeMockReq(body = {}, { params = {}, query = {}, session = {}, user = null } = {}) {
  return {
    body,
    params,
    query,
    session,
    user,
    protocol: 'http',
    get: (header) => (String(header).toLowerCase() === 'host' ? 'localhost:5000' : '')
  };
}

async function runTests() {
  console.log('Running legacyUidIntegration tests...');
  const uid = 'PUNSS-U1066';
  const testEmail = `test.u1066.${Date.now()}@example.com`;
  const testAadhaar = '999988887777';
  const testUnivReg = `24TEST${String(Date.now()).slice(-6)}`;

  let originalAccepting = null;
  const mailLog = { otp: null, approval: null, resetNotice: null };

  legacyController.setLegacyMailOverride({
    sendOtp: async (email, otp, targetUid) => {
      mailLog.otp = { email, otp, targetUid };
    },
    sendApproval: async (reg, tempPassword, loginUrl) => {
      mailLog.approval = { regId: reg.registration_id, tempPassword, loginUrl };
    },
    sendResetNotice: async (reg, urls) => {
      mailLog.resetNotice = { regId: reg.registration_id, urls };
    }
  });

  try {
    // 1. Verify PUNSS-U1066 is seeded with expected baseline
    const { rows: seedRows } = await db.pool.query(
      'SELECT * FROM legacy_volunteers WHERE uid = $1',
      [uid]
    );
    assert.strictEqual(seedRows.length, 1, 'PUNSS-U1066 must be seeded in legacy_volunteers');
    const u1066 = seedRows[0];
    assert.strictEqual(u1066.mandatory_attended, 8);
    assert.strictEqual(u1066.mandatory_conducted, 15);
    assert.strictEqual(u1066.special_attended, 0);
    assert.strictEqual(Number(u1066.bonus_pct), 30);

    // Ensure clean unclaimed starting state for test run
    if (u1066.claimed_at) {
      const cleanupReq = makeMockReq({}, { params: { uid }, user: { username: 'test-suite' } });
      await legacyController.resetLegacyClaim(cleanupReq, createMockRes());
    }

    // 2. Verify new Unit 1 ID generation skips all 2026-2028 legacy UIDs (>= PUNSS-U1163)
    const nextUnit1Id = await generateRegistrationId('UNIT 1');
    const unit1Num = parseInt(String(nextUnit1Id).replace(/^PUNSS-U/i, ''), 10);
    assert.ok(
      unit1Num >= 1163,
      `Expected Unit 1 generated ID suffix >= 1163, got ${nextUnit1Id}`
    );

    // 3. Lookup tests (public fields only + attendance preview, unknown UID 404)
    {
      const resOk = createMockRes();
      await legacyController.lookupLegacyUid(makeMockReq({ uid: 'punss-u1066' }), resOk);
      assert.strictEqual(resOk.statusCode, 200);
      assert.strictEqual(resOk.body.volunteer.uid, 'PUNSS-U1066');
      assert.strictEqual(Object.keys(resOk.body.volunteer).sort().join(','), 'department,name,uid,unit_number');
      assert.strictEqual(resOk.body.attendance.mandatory_attended, 8);
      assert.strictEqual(resOk.body.attendance.mandatory_conducted, 15);
      assert.strictEqual(resOk.body.attendance.bonus_pct, 30);

      const resMissing = createMockRes();
      await legacyController.lookupLegacyUid(makeMockReq({ uid: 'PUNSS-U9999' }), resMissing);
      assert.strictEqual(resMissing.statusCode, 404);
    }

    // 4. Claim stays open even when general portal registration is CLOSED
    originalAccepting = await SettingsModel.getSetting('accepting_registrations', '1');
    await SettingsModel.setSetting('accepting_registrations', '0');

    const sharedSession = {};

    // Send OTP
    const sendOtpRes = createMockRes();
    await legacyController.sendLegacyClaimOtp(
      makeMockReq({ uid, email: testEmail }, { session: sharedSession }),
      sendOtpRes
    );
    assert.strictEqual(sendOtpRes.statusCode, 200, `sendOtp failed: ${JSON.stringify(sendOtpRes.body)}`);
    assert.ok(mailLog.otp && /^\d{6}$/.test(mailLog.otp.otp), '6-digit OTP email should be sent');

    // Wrong OTP must fail cleanly
    const badOtpRes = createMockRes();
    await legacyController.verifyLegacyClaimOtp(
      makeMockReq(
        {
          uid,
          email: testEmail,
          otp: mailLog.otp.otp === '123456' ? '654321' : '123456',
          otpChallengeToken: sendOtpRes.body.otpChallengeToken
        },
        { session: sharedSession }
      ),
      badOtpRes
    );
    assert.strictEqual(badOtpRes.statusCode, 400);

    // Valid OTP succeeds
    const goodOtpRes = createMockRes();
    await legacyController.verifyLegacyClaimOtp(
      makeMockReq(
        {
          uid,
          email: testEmail,
          otp: mailLog.otp.otp,
          otpChallengeToken: sendOtpRes.body.otpChallengeToken
        },
        { session: sharedSession }
      ),
      goodOtpRes
    );
    assert.strictEqual(goodOtpRes.statusCode, 200);
    assert.strictEqual(goodOtpRes.body.verified, true);

    const claimPayload = {
      uid,
      claimVerificationToken: goodOtpRes.body.claimVerificationToken,
      univ_reg_no: testUnivReg,
      course: constants.COURSES[0],
      year_of_study: constants.YEAR_OF_STUDY[0],
      email: testEmail,
      contact_number: '9876543210',
      native_state: constants.NATIVE_STATES[0],
      gender: 'Female',
      dob: '2004-05-14',
      age: '21',
      blood_group: constants.BLOOD_GROUPS[0],
      aadhaar_number: testAadhaar,
      present_address: 'Pondicherry University Campus Hostel',
      permanent_address: 'Pondicherry University Campus Hostel',
      is_same_address: '1',
      languages_spoken: ['English', 'Tamil'],
      is_previous_volunteer: 'Yes',
      interested_in_media: 'No',
      interested_in_leadership: 'No',
      declaration_accepted: '1'
    };

    // Unverified email claim must fail (different email without OTP)
    const unverifiedRes = createMockRes();
    await legacyController.claimLegacyUid(
      makeMockReq({ ...claimPayload, email: 'unverified@example.com', claimVerificationToken: '' }, { session: {} }),
      unverifiedRes
    );
    assert.strictEqual(unverifiedRes.statusCode, 403);

    // Valid claim submits as Pending ('Active') even while accepting_registrations = '0' (NO login/temp password yet!)
    const claimRes = createMockRes();
    await legacyController.claimLegacyUid(
      makeMockReq(claimPayload, { session: sharedSession }),
      claimRes
    );
    assert.strictEqual(claimRes.statusCode, 201, `claim failed: ${JSON.stringify(claimRes.body)}`);
    assert.strictEqual(claimRes.body.registrationId, 'PUNSS-U1066');
    assert.strictEqual(claimRes.body.status, 'Active');
    assert.strictEqual(claimRes.body.pendingApproval, true);
    assert.strictEqual(mailLog.approval, null, 'Temp password must NOT be emailed before Admin approves');

    const { rows: preApproveRows } = await db.pool.query(
      `SELECT r.id, r.status, lv.claimed_at,
              (SELECT COUNT(*)::int FROM volunteers v WHERE v.registration_id = r.id) AS vol_count
       FROM registrations r
       JOIN legacy_volunteers lv ON lv.uid = r.registration_id
       WHERE r.registration_id = $1`,
      [uid]
    );
    assert.strictEqual(preApproveRows.length, 1);
    assert.strictEqual(preApproveRows[0].status, 'Active');
    assert.strictEqual(preApproveRows[0].vol_count, 0, 'Volunteer/login must not be created until Admin approves');
    assert.ok(preApproveRows[0].claimed_at, 'claimed_at should be set upon claim submission');

    // Coordinator cannot approve legacy UID claims (Admin-only!)
    const { applySelectionStatusTransition } = require('../controllers/applicantsController');
    const coordAttempt = await applySelectionStatusTransition({
      regId: preApproveRows[0].id,
      status: 'Selected',
      actorUser: { role: 'coordinator', unit_number: u1066.unit_number, username: 'coord-u1' },
      confirmOverride: true,
      loginUrl: 'http://localhost:5000/login'
    });
    assert.strictEqual(coordAttempt.ok, false);
    assert.strictEqual(coordAttempt.statusCode, 403);

    // Admin approves claim -> Selected, provisions user & volunteer, and sends temp password email
    const approveRes = createMockRes();
    await legacyController.approveLegacyClaim(
      makeMockReq({}, { params: { uid }, user: { role: 'admin', username: 'test-admin' } }),
      approveRes
    );
    assert.strictEqual(approveRes.statusCode, 200, `admin approve failed: ${JSON.stringify(approveRes.body)}`);
    assert.strictEqual(approveRes.body.status, 'Selected');
    assert.ok(mailLog.approval && mailLog.approval.tempPassword, 'Approval temp password MUST be sent on Admin approval');

    // Verify batch helper (integer year or Date: 2026->2026-2028, 2027->2027-2029, 2028->2028-2030, legacy->2026-2028)
    assert.strictEqual(computeVolunteerBatch(2026, false), '2026-2028');
    assert.strictEqual(computeVolunteerBatch(2027, false), '2027-2029');
    assert.strictEqual(computeVolunteerBatch(2028, false), '2028-2030');
    assert.strictEqual(computeVolunteerBatch(2031, false), '2031-2033');
    assert.strictEqual(computeVolunteerBatch(new Date('2027-06-15T10:00:00Z'), false), '2027-2029');
    assert.strictEqual(computeVolunteerBatch(new Date('2028-06-15T10:00:00Z'), false), '2028-2030');
    assert.strictEqual(computeVolunteerBatch(new Date('2027-06-15T10:00:00Z'), true), '2026-2028');

    // Verify Admin registrationStartYear setting across multiple years (2026, 2027, 2030) and restore cleanly
    const applicantsController = require('../controllers/applicantsController');
    const prevRegYear = await SettingsModel.getSetting('registration_start_year', null);
    try {
      const yBad = createMockRes();
      await applicantsController.updateRegistrationYear(
        makeMockReq({ registrationStartYear: 1999 }, { user: { role: 'admin', username: 'test-admin' } }),
        yBad
      );
      assert.strictEqual(yBad.statusCode, 400);

      for (const yr of [2026, 2027, 2030]) {
        const yRes = createMockRes();
        await applicantsController.updateRegistrationYear(
          makeMockReq({ registrationStartYear: yr }, { user: { role: 'admin', username: 'test-admin' } }),
          yRes
        );
        assert.strictEqual(yRes.statusCode, 200);
        assert.strictEqual(yRes.body.registrationBatch, `${yr}-${yr + 2}`);
        assert.strictEqual(await SettingsModel.getRegistrationStartYear(), yr);
      }
    } finally {
      if (prevRegYear !== null && prevRegYear !== undefined) {
        await SettingsModel.setSetting('registration_start_year', prevRegYear).catch(() => {});
      } else {
        await db.pool.query("DELETE FROM portal_settings WHERE key = 'registration_start_year'").catch(() => {});
      }
      await db.pool.query("DELETE FROM audit_logs WHERE action = 'PORTAL_BATCH_YEAR_CHANGE' AND details LIKE '%2030%'").catch(() => {});
    }

    // Verify DB state & batch ('2026-2028') & excludeSelected vs Volunteers list
    const { rows: volRows } = await db.pool.query(
      `SELECT v.id, v.batch AS vol_batch, r.batch AS reg_batch, r.status, lv.claimed_at
       FROM registrations r
       JOIN volunteers v ON v.registration_id = r.id
       JOIN legacy_volunteers lv ON lv.uid = r.registration_id
       WHERE r.registration_id = $1`,
      [uid]
    );
    assert.strictEqual(volRows.length, 1);
    assert.strictEqual(volRows[0].status, 'Selected');
    assert.strictEqual(volRows[0].vol_batch, '2026-2028');
    assert.strictEqual(volRows[0].reg_batch, '2026-2028');
    assert.ok(volRows[0].claimed_at, 'claimed_at should remain set');

    const unselectedSearch = await RegistrationModel.findAllFiltered({ excludeSelected: true, search: uid });
    assert.strictEqual(unselectedSearch.registrations.length, 0, 'Selected volunteers must not appear in Applicants page');

    const volunteersSearch = await RegistrationModel.findAllFiltered({
      statusFilter: 'Selected',
      batch: '2026-2028',
      search: uid
    });
    assert.strictEqual(volunteersSearch.registrations.length, 1, 'Selected volunteer must appear in Volunteers page');
    assert.strictEqual(volunteersSearch.registrations[0].batch, '2026-2028');

    // Verify DB state & live AttendanceReportModel reflects baseline (83.33% before new post-cutoff events)
    const preNewEventBaseline = computeAttendanceReport({
      volunteers: [
        {
          id: volRows[0].id,
          name: u1066.name,
          email: testEmail,
          reg_code: uid,
          unit_number: u1066.unit_number,
          department: u1066.department,
          year_of_study: constants.YEAR_OF_STUDY[0],
          status: 'active',
          total_hours: 0,
          legacy_uid: uid,
          legacy_mandatory_attended: u1066.mandatory_attended,
          legacy_mandatory_conducted: u1066.mandatory_conducted,
          legacy_special_attended: u1066.special_attended,
          legacy_bonus_pct: u1066.bonus_pct
        }
      ],
      events: [],
      attendanceRows: []
    });
    assert.strictEqual(
      preNewEventBaseline.volunteerReports[0].attendancePercentage,
      83.33,
      'Before any post-2026-12-18 event, PUNSS-U1066 must be 83.33%'
    );

    const { rows: postCutoffClosedRows } = await db.pool.query(
      `SELECT COUNT(*)::int AS cnt
       FROM events
       WHERE status = 'closed'
         AND COALESCE(is_special, FALSE) = FALSE
         AND TO_CHAR(event_date, 'YYYY-MM-DD') > '2026-12-18'
         AND (unit_number IS NULL OR unit_number = $1)`,
      [u1066.unit_number]
    );
    const postCutoffClosed = postCutoffClosedRows[0]?.cnt || 0;
    const expectedLivePct = Math.min(
      100,
      Math.round(((8 / (15 + postCutoffClosed)) * 100 + 30) * 100) / 100
    );

    const liveReport = await AttendanceReportModel.buildReport(
      { volunteerId: volRows[0].id },
      { includeHistory: false }
    );
    assert.strictEqual(liveReport.volunteerReports.length, 1);
    assert.strictEqual(
      liveReport.volunteerReports[0].attendancePercentage,
      expectedLivePct,
      `Expected live DB PUNSS-U1066 attendancePercentage = ${expectedLivePct} (with ${postCutoffClosed} post-2026-12-18 closed events), got ${liveReport.volunteerReports[0].attendancePercentage}`
    );

    // Lookup and Double-claim blocked (409)
    const lookupClaimed = createMockRes();
    await legacyController.lookupLegacyUid(makeMockReq({ uid }), lookupClaimed);
    assert.strictEqual(lookupClaimed.statusCode, 409);

    const dupClaimRes = createMockRes();
    await legacyController.claimLegacyUid(
      makeMockReq(claimPayload, {
        session: { legacyOtp: { uid, email: testEmail, verified: true, exp: Date.now() + 60000 } }
      }),
      dupClaimRes
    );
    assert.strictEqual(dupClaimRes.statusCode, 409);

    // 5. Pure engine tests: cutoff <= 2026-12-18 ignored, special programme rules, and 100% cap
    {
      const vol = {
        id: 5001,
        name: u1066.name,
        email: testEmail,
        reg_code: uid,
        unit_number: u1066.unit_number,
        department: u1066.department,
        year_of_study: '1st Year',
        status: 'active',
        total_hours: 0,
        legacy_uid: uid,
        legacy_mandatory_attended: 8,
        legacy_mandatory_conducted: 15,
        legacy_special_attended: 0,
        legacy_bonus_pct: 30
      };
      const nonLegacy = {
        id: 5002,
        name: 'Fresh Volunteer',
        email: 'fresh@example.com',
        reg_code: 'PUNSS-U1163',
        unit_number: u1066.unit_number,
        department: u1066.department,
        year_of_study: '1st Year',
        status: 'active',
        total_hours: 0
      };

      const events = [
        // Pre-cutoff finalized event (should NOT penalize legacy PUNSS-U1066)
        { id: 101, title: 'Old Event', event_date_ymd: '2026-12-18', unit_number: null, status: 'closed', is_special: false },
        // Post-cutoff normal finalized event (attended by U1066, missed by Fresh)
        { id: 102, title: 'Post Normal', event_date_ymd: '2026-12-20', unit_number: null, status: 'closed', is_special: false },
        // Post-cutoff special programme attended by U1066, NOT attended by Fresh
        { id: 103, title: 'Special Blood Camp', event_date_ymd: '2026-12-21', unit_number: null, status: 'closed', is_special: true }
      ];
      const attendanceRows = [
        { event_id: 102, volunteer_id: 5001, verified: true, method: 'manual' },
        { event_id: 103, volunteer_id: 5001, verified: true, method: 'manual' }
      ];

      const rep = computeAttendanceReport({
        volunteers: [vol, nonLegacy],
        events,
        attendanceRows,
        filters: { unit: u1066.unit_number }
      });

      const legRow = rep.volunteerReports.find((r) => r.id === 5001);
      // attended = 8 + 1 normal + 1 special = 10; conducted = 15 + 1 normal = 16; (10/16)*100 + 30 = 92.5
      assert.strictEqual(legRow.attendedEvents, 10);
      assert.strictEqual(legRow.totalEvents, 16);
      assert.strictEqual(legRow.attendancePercentage, 92.5);

      // Whole-record unit & overall summary must reflect legacy attendance too
      const unit1Comp = rep.unitComparisons.find((u) => u.unit_number === u1066.unit_number);
      assert.strictEqual(unit1Comp.hasAttendanceData, true);
      // Average of U1066 (92.5) and Fresh (0) = 46.25
      assert.strictEqual(unit1Comp.attendancePercentage, 46.25);
      assert.strictEqual(rep.summary.overallAttendancePercentage, 46.25);

      // Admin Edit Attendance test on U1066 (then restore back to 8/15/0/+30)
      const editRes = createMockRes();
      await legacyController.updateLegacyAttendance(
        makeMockReq(
          { mandatory_attended: 10, mandatory_conducted: 15, special_attended: 0, bonus_pct: 30 },
          { params: { uid }, user: { role: 'admin', username: 'test-admin' } }
        ),
        editRes
      );
      assert.strictEqual(editRes.statusCode, 200);
      assert.strictEqual(editRes.body.volunteer.mandatory_attended, 10);

      await legacyController.updateLegacyAttendance(
        makeMockReq(
          { mandatory_attended: 8, mandatory_conducted: 15, special_attended: 0, bonus_pct: 30 },
          { params: { uid }, user: { role: 'admin', username: 'test-admin' } }
        ),
        createMockRes()
      );

      // Admin Add missed 2026-2028 volunteer + duplicate check + immediate lookup + cleanup
      const tempUid = 'PUNSS-U1999';
      const createRes = createMockRes();
      await legacyController.createAdminLegacyVolunteer(
        makeMockReq(
          {
            uid: tempUid,
            name: 'MISSED VOLUNTEER TEST',
            unit_number: 'UNIT 1',
            department: 'Department of Computer Science',
            mandatory_attended: 7,
            mandatory_conducted: 15,
            special_attended: 1,
            bonus_pct: 15
          },
          { user: { role: 'admin', username: 'test-admin' } }
        ),
        createRes
      );
      assert.strictEqual(createRes.statusCode, 201, `create missed failed: ${JSON.stringify(createRes.body)}`);
      assert.strictEqual(createRes.body.volunteer.uid, tempUid);

      const dupCreateRes = createMockRes();
      await legacyController.createAdminLegacyVolunteer(
        makeMockReq(
          {
            uid: tempUid,
            name: 'MISSED VOLUNTEER TEST',
            unit_number: 'UNIT 1',
            department: 'Department of Computer Science'
          },
          { user: { role: 'admin', username: 'test-admin' } }
        ),
        dupCreateRes
      );
      assert.strictEqual(dupCreateRes.statusCode, 409);

      const lookupTempRes = createMockRes();
      await legacyController.lookupLegacyUid(makeMockReq({ uid: tempUid }), lookupTempRes);
      assert.strictEqual(lookupTempRes.statusCode, 200);
      assert.strictEqual(lookupTempRes.body.volunteer.name, 'MISSED VOLUNTEER TEST');

      await db.pool.query('DELETE FROM legacy_volunteers WHERE uid = $1', [tempUid]);
      await db.pool.query("DELETE FROM audit_logs WHERE details LIKE '%PUNSS-U1999%'");

      const freshRow = rep.volunteerReports.find((r) => r.id === 5002);
      // Fresh saw 101 (absent), 102 (absent), 103 special unmarked -> attended 0 / conducted 2 = 0%
      assert.strictEqual(freshRow.totalEvents, 2);
      assert.strictEqual(freshRow.missedEvents, 2);
      assert.strictEqual(freshRow.attendancePercentage, 0);

      // Bonus cap at 100%
      const cappedRep = computeAttendanceReport({
        volunteers: [{ ...vol, legacy_mandatory_attended: 14, legacy_mandatory_conducted: 15, legacy_bonus_pct: 30 }],
        events: [],
        attendanceRows: []
      });
      assert.strictEqual(cappedRep.volunteerReports[0].attendancePercentage, 100);
    }

    // 6. Admin list & Admin reset claim
    {
      const adminListRes = createMockRes();
      await legacyController.listAdminLegacyVolunteers(
        makeMockReq({}, { query: { filter: 'claimed' }, user: { role: 'admin' } }),
        adminListRes
      );
      assert.strictEqual(adminListRes.statusCode, 200);
      assert.ok(adminListRes.body.volunteers.some((v) => v.uid === uid));

      const resetRes = createMockRes();
      await legacyController.resetLegacyClaim(
        makeMockReq({}, { params: { uid }, user: { role: 'admin', username: 'test-admin' } }),
        resetRes
      );
      assert.strictEqual(resetRes.statusCode, 200);

      // Confirm PUNSS-U1066 is cleanly unclaimed again & registrations count untouched
      const lookupAfterReset = createMockRes();
      await legacyController.lookupLegacyUid(makeMockReq({ uid }), lookupAfterReset);
      assert.strictEqual(lookupAfterReset.statusCode, 200);

      const { rows: countRows } = await db.pool.query('SELECT COUNT(*)::int AS cnt FROM legacy_volunteers');
      assert.strictEqual(countRows[0].cnt, 199, 'All 199 legacy volunteer rows must stay preserved');
    }

    console.log('ALL legacyUidIntegration checks passed!');
  } finally {
    legacyController.setLegacyMailOverride(null);
    if (originalAccepting !== null) {
      await SettingsModel.setSetting('accepting_registrations', originalAccepting).catch(() => {});
    }
    await db.pool
      .query(
        "DELETE FROM audit_logs WHERE details LIKE '%PUNSS-U1066%' AND details LIKE $1",
        [`%${testEmail}%`]
      )
      .catch(() => {});
    await db.pool.end();
  }
}

runTests().catch((err) => {
  console.error('legacyUidIntegration FAILED:', err);
  process.exit(1);
});
