process.env.VERCEL = '1';
process.env.DB_POOL_MAX = '2';

const assert = require('assert');
const http = require('http');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const app = require('../app');
const AdminModel = require('../models/adminModel');
const EventModel = require('../models/eventModel');
const RegistrationModel = require('../models/registrationModel');
const { getSyncVersion } = require('../utils/syncState');

function parseCookiesFromHeader(setCookieHeaders, jar = {}) {
  const list = Array.isArray(setCookieHeaders)
    ? setCookieHeaders
    : setCookieHeaders
    ? [setCookieHeaders]
    : [];
  for (const raw of list) {
    const firstPart = String(raw || '').split(';')[0];
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx > 0) {
      const k = firstPart.slice(0, eqIdx).trim();
      const v = firstPart.slice(eqIdx + 1).trim();
      jar[k] = v;
    }
  }
  return jar;
}

function serializeCookieJar(jar) {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function requestApp(server, method, urlPath, { body = null, headers = {}, cookieJar = null } = {}) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const reqHeaders = {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers
    };
    if (cookieJar && Object.keys(cookieJar).length > 0) {
      reqHeaders.Cookie = serializeCookieJar(cookieJar);
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path: urlPath,
        method,
        headers: reqHeaders
      },
      (res) => {
        if (cookieJar && res.headers['set-cookie']) {
          parseCookiesFromHeader(res.headers['set-cookie'], cookieJar);
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text,
            json
          });
        });
      }
    );
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function getCsrf(server, cookieJar) {
  const res = await requestApp(server, 'GET', '/api/csrf-token', { cookieJar });
  assert.strictEqual(res.status, 200, 'CSRF endpoint must succeed');
  assert(res.json?.csrfToken, 'CSRF token must be returned');
  return res.json.csrfToken;
}

async function loginJar(server, identifier, password, trustedUserId = null) {
  const jar = {};
  if (trustedUserId) {
    const devToken = crypto.randomBytes(32).toString('hex');
    await AdminModel.saveTrustedDevice(trustedUserId, devToken, new Date(Date.now() + 5 * 60 * 1000));
    jar.nss_trusted_device = devToken;
  }
  const csrf = await getCsrf(server, jar);
  const res = await requestApp(server, 'POST', '/api/auth/login', {
    cookieJar: jar,
    headers: { 'X-CSRF-Token': csrf },
    body: { identifier, password }
  });
  assert.strictEqual(res.status, 200, `Login for ${identifier} must succeed: ${res.text}`);
  assert.strictEqual(res.json?.otpRequired, false, `Login for ${identifier} should bypass OTP in test`);
  return jar;
}

function futureIstDateYmd(daysAhead = 5) {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
}

async function runTests() {
  let server;
  const ts = Date.now();
  const createdUserIds = [];
  const createdRegIds = [];
  const createdEventIds = [];
  const createdOdWindowIds = [];
  const tempEmails = [];

  try {
    console.log('1. Starting Express server on ephemeral port for live sync tests...');
    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    console.log('2. Checking logged-out /api/sync/version enforcement & sync_state table...');
    const unauthRes = await requestApp(server, 'GET', '/api/sync/version');
    assert.strictEqual(unauthRes.status, 401, 'Logged-out /api/sync/version must return 401');

    const initialVersion = await getSyncVersion();
    assert(Number.isInteger(initialVersion) && initialVersion >= 1, 'sync_state version must exist >= 1');

    console.log('3. Provisioning Admin, Unit 1 Coordinator, Unit 1 Volunteer, Unit 2 Volunteer...');
    const pw = 'SyncTest@2026!';
    const pwHash = await bcrypt.hash(pw, 10);

    const adminEmail = `__sync_admin_${ts}@pondiuni.ac.in`;
    const coordEmail = `__sync_coord1_${ts}@pondiuni.ac.in`;
    const vol1Email = `__sync_vol1_${ts}@pondiuni.ac.in`;
    const vol2Email = `__sync_vol2_${ts}@pondiuni.ac.in`;
    const applicantEmail = `__sync_app_${ts}@pondiuni.ac.in`;
    tempEmails.push(adminEmail, coordEmail, vol1Email, vol2Email, applicantEmail);

    const [insAdmin] = await db.query(
      `INSERT INTO users (name, email, username, password_hash, role, unit_number, status, must_change_password)
       VALUES (?, ?, ?, ?, 'admin', NULL, 'active', FALSE)`,
      ['Sync Test Admin', adminEmail, `sync_admin_${ts}`, pwHash]
    );
    const adminId = insAdmin.insertId;
    createdUserIds.push(adminId);

    const [insCoord] = await db.query(
      `INSERT INTO users (name, email, username, password_hash, role, unit_number, status, must_change_password)
       VALUES (?, ?, ?, ?, 'coordinator', 'UNIT 1', 'active', FALSE)`,
      ['Sync Test Coord1', coordEmail, `sync_coord1_${ts}`, pwHash]
    );
    const coordId = insCoord.insertId;
    createdUserIds.push(coordId);

    const [insVol1User] = await db.query(
      `INSERT INTO users (name, email, username, password_hash, role, unit_number, status, must_change_password)
       VALUES (?, ?, ?, ?, 'volunteer', 'UNIT 1', 'active', FALSE)`,
      ['Sync Vol Unit1', vol1Email, null, pwHash]
    );
    const vol1UserId = insVol1User.insertId;
    createdUserIds.push(vol1UserId);

    const aadhaar1 = String(400000000000 + (ts % 90000000));
    const aadhaarApp = String(600000000000 + (ts % 90000000));

    const regCode1 = `SYNCTEST-V1-${ts}`;
    const regRow1 = await RegistrationModel.create(
      {
        registration_id: regCode1,
        unit_number: 'UNIT 1',
        department: 'Department of Computer Science',
        course: 'M.Sc.',
        year_of_study: '1st Year',
        applicant_name: 'Sync Vol Unit1',
        univ_reg_no: `24CS${ts % 10000}`,
        email: vol1Email,
        contact_number: '9876543210',
        alt_contact_number: null,
        gender: 'Male',
        dob: '2004-05-10',
        age: 21,
        blood_group: 'O+',
        aadhaar_number: aadhaar1,
        native_state: 'Puducherry',
        present_address: 'PU Campus',
        permanent_address: 'PU Campus',
        is_same_address: true,
        languages_spoken: ['English'],
        is_previous_volunteer: 'No',
        interested_in_media: 'No',
        media_roles: [],
        extra_curricular_skills: '',
        interested_in_leadership: 'No',
        declaration_accepted: true,
        batch: '2026-2028'
      },
      { status: 'Selected', returnRow: true }
    );
    createdRegIds.push(regRow1.id);

    const [insVol1] = await db.query(
      `INSERT INTO volunteers (user_id, registration_id, unit_number, department, year_of_study, total_hours, status)
       VALUES (?, ?, 'UNIT 1', 'Department of Computer Science', '1st Year', 0, 'active')`,
      [vol1UserId, regRow1.id]
    );
    const vol1Id = insVol1.insertId;

    console.log('4. Logging in Admin, Coordinator, and Volunteer in 3 separate browser cookie jars...');
    const adminJar = await loginJar(server, adminEmail, pw, adminId);
    const coordJar = await loginJar(server, coordEmail, pw, coordId);
    const vol1Jar = await loginJar(server, vol1Email, pw);

    console.log('5. Verifying /api/sync/version payload, no-store, session non-extension & rate-limit exemption...');
    const [beforeSess] = await db.query(
      `SELECT sid, expire, (sess::jsonb->>'lastActivity') AS last_activity
       FROM session
       WHERE sess::jsonb->'user'->>'id' = ?
       LIMIT 1`,
      [String(vol1UserId)]
    );
    assert(beforeSess.length === 1, 'Volunteer session row must exist in Postgres');

    let latestVersion = null;
    for (let batch = 0; batch < 5; batch++) {
      const results = await Promise.all(
        Array.from({ length: 13 }, () =>
          requestApp(server, 'GET', '/api/sync/version', { cookieJar: vol1Jar })
        )
      );
      for (const svRes of results) {
        assert.strictEqual(svRes.status, 200, '/api/sync/version rapid poll must succeed (no rate limit)');
        assert.deepStrictEqual(Object.keys(svRes.json), ['version'], '/api/sync/version must return ONLY { version }');
        assert.strictEqual(svRes.headers['set-cookie'], undefined, '/api/sync/version must NOT emit Set-Cookie');
        assert(String(svRes.headers['cache-control'] || '').includes('no-store'), 'Must set Cache-Control no-store');
        latestVersion = svRes.json.version;
      }
    }

    const [afterSess] = await db.query(
      `SELECT sid, expire, (sess::jsonb->>'lastActivity') AS last_activity
       FROM session
       WHERE sid = ?
       LIMIT 1`,
      [beforeSess[0].sid]
    );
    assert.strictEqual(
      new Date(afterSess[0].expire).getTime(),
      new Date(beforeSess[0].expire).getTime(),
      'Session expire timestamp must NOT be extended by /api/sync/version'
    );
    assert.strictEqual(
      afterSess[0].last_activity,
      beforeSess[0].last_activity,
      'Session lastActivity must NOT be updated by /api/sync/version'
    );

    console.log('6. Verifying volunteer ID card QR has no 5-minute browser cache...');
    const qrRes = await requestApp(server, 'GET', '/api/volunteer/profile/id-card/qr', { cookieJar: vol1Jar });
    assert.strictEqual(qrRes.status, 200, 'ID card QR must return 200');
    const qrCacheHeader = String(qrRes.headers['cache-control'] || '').toLowerCase();
    assert(qrCacheHeader.includes('no-store'), `QR Cache-Control must include no-store (got: ${qrCacheHeader})`);
    assert(!qrCacheHeader.includes('max-age=300'), 'QR Cache-Control must not keep max-age=300');

    console.log('7. Testing cross-role Scenario A: Warm cache -> Admin approves applicant -> version bumps & Coordinator sees fresh count...');
    // Warm dashboard caches for both Admin and Coordinator
    const warmAdminDash = await requestApp(server, 'GET', '/api/dashboard/admin', { cookieJar: adminJar });
    assert.strictEqual(warmAdminDash.status, 200);
    const warmCoordDash = await requestApp(server, 'GET', '/api/dashboard/coordinator', { cookieJar: coordJar });
    assert.strictEqual(warmCoordDash.status, 200);
    const initialSelectedCount = Number(
      (warmCoordDash.json?.selectedVsRejected || []).find((x) => x.name === 'Selected')?.value || 0
    );
    const initialVolCount = Number(warmCoordDash.json?.stats?.totalVolunteers || 0);

    const appRegCode = `SYNCTEST-APP-${ts}`;
    const appRegRow = await RegistrationModel.create(
      {
        registration_id: appRegCode,
        unit_number: 'UNIT 1',
        department: 'Department of Computer Science',
        course: 'M.Sc.',
        year_of_study: '1st Year',
        applicant_name: 'Sync Applicant',
        univ_reg_no: `24CS${(ts + 1) % 10000}`,
        email: applicantEmail,
        contact_number: '9876500011',
        alt_contact_number: null,
        gender: 'Female',
        dob: '2005-01-15',
        age: 20,
        blood_group: 'A+',
        aadhaar_number: aadhaarApp,
        native_state: 'Puducherry',
        present_address: 'PU',
        permanent_address: 'PU',
        is_same_address: true,
        languages_spoken: ['English'],
        is_previous_volunteer: 'No',
        interested_in_media: 'No',
        media_roles: [],
        extra_curricular_skills: '',
        interested_in_leadership: 'No',
        declaration_accepted: true,
        batch: '2026-2028'
      },
      { status: 'Active', returnRow: true }
    );
    createdRegIds.push(appRegRow.id);

    const adminCsrf = await getCsrf(server, adminJar);
    const approveRes = await requestApp(server, 'POST', `/api/applicants/${appRegRow.id}/status`, {
      cookieJar: adminJar,
      headers: { 'X-CSRF-Token': adminCsrf },
      body: { status: 'Selected' }
    });
    assert.strictEqual(approveRes.status, 200, `Admin applicant approval failed: ${approveRes.text}`);

    const svAfterApprove = await requestApp(server, 'GET', '/api/sync/version', { cookieJar: coordJar });
    assert(
      svAfterApprove.json.version > latestVersion,
      `Version must increase after approval (${svAfterApprove.json.version} > ${latestVersion})`
    );
    latestVersion = svAfterApprove.json.version;

    // Coordinator dashboard must immediately break old cache & reflect incremented Selected count
    const freshCoordDash = await requestApp(server, 'GET', '/api/dashboard/coordinator', { cookieJar: coordJar });
    assert.strictEqual(freshCoordDash.status, 200);
    const freshSelectedCount = Number(
      (freshCoordDash.json?.selectedVsRejected || []).find((x) => x.name === 'Selected')?.value || 0
    );
    assert(
      freshSelectedCount >= initialSelectedCount + 1,
      `Coordinator dashboard must immediately show updated Selected count after version bump (${freshSelectedCount} >= ${initialSelectedCount + 1})`
    );
    assert(
      Number(freshCoordDash.json?.stats?.totalVolunteers || 0) >= initialVolCount + 1,
      'Coordinator dashboard totalVolunteers must increment after selection'
    );

    // Track created user for cleanup
    const [appUserRows] = await db.query('SELECT id FROM users WHERE LOWER(email) = ?', [applicantEmail]);
    if (appUserRows[0]?.id) createdUserIds.push(appUserRows[0].id);

    console.log('8. Testing cross-role Scenario B: Coordinator adds UNIT 1 event & Admin adds UNIT 2 event...');
    // Warm Volunteer events & calendar caches first
    await requestApp(server, 'GET', '/api/volunteer/events', { cookieJar: vol1Jar });
    await requestApp(server, 'GET', '/api/calendar', { cookieJar: vol1Jar });

    const coordCsrf = await getCsrf(server, coordJar);
    const evDate = futureIstDateYmd(7);
    const createEvRes = await requestApp(server, 'POST', '/api/events', {
      cookieJar: coordJar,
      headers: { 'X-CSRF-Token': coordCsrf },
      body: {
        title: `Sync Test Camp ${ts}`,
        description: 'Automated cross-role sync event test',
        event_date: evDate,
        start_time: '09:00',
        end_time: '12:00',
        venue: 'PU Ground',
        hours_credit: 3,
        unit_number: 'UNIT 1',
        status: 'open'
      }
    });
    assert.strictEqual(createEvRes.status, 201, `Create event failed: ${createEvRes.text}`);
    const event1Id = createEvRes.json?.event?.id;
    createdEventIds.push(event1Id);

    // Also create a UNIT 2 event by Admin to verify Task 10 unit scoping
    const createEv2Res = await requestApp(server, 'POST', '/api/events', {
      cookieJar: adminJar,
      headers: { 'X-CSRF-Token': adminCsrf },
      body: {
        title: `Unit 2 Secret Event ${ts}`,
        event_date: evDate,
        start_time: '14:00',
        end_time: '16:00',
        venue: 'Unit 2 Hall',
        hours_credit: 2,
        unit_number: 'UNIT 2',
        status: 'open'
      }
    });
    assert.strictEqual(createEv2Res.status, 201);
    const event2Id = createEv2Res.json?.event?.id;
    createdEventIds.push(event2Id);

    const svAfterEvent = await requestApp(server, 'GET', '/api/sync/version', { cookieJar: vol1Jar });
    assert(svAfterEvent.json.version > latestVersion, 'Version must increase after event creation');
    latestVersion = svAfterEvent.json.version;

    const volEventsRes = await requestApp(server, 'GET', '/api/volunteer/events', { cookieJar: vol1Jar });
    assert.strictEqual(volEventsRes.status, 200);
    const volEventIds = new Set((volEventsRes.json?.events || []).map((e) => e.id));
    assert(volEventIds.has(event1Id), 'Volunteer must immediately see newly created UNIT 1 event (cache invalidated)');
    assert(!volEventIds.has(event2Id), 'UNIT 1 Volunteer must NEVER see UNIT 2 event (Task 10 unit scoping)');

    const volCalRes = await requestApp(server, 'GET', '/api/calendar', { cookieJar: vol1Jar });
    assert.strictEqual(volCalRes.status, 200);
    const volCalIds = new Set((volCalRes.json?.events || []).map((e) => e.id));
    assert(volCalIds.has(event1Id), 'Volunteer calendar must immediately include new UNIT 1 event');
    assert(!volCalIds.has(event2Id), 'UNIT 1 Volunteer calendar must NOT leak UNIT 2 event');

    console.log('9. Testing cross-role Scenario C: OD application + Admin decision bumps version & clears dashboard OD cache...');
    // Create approved signup + verified attendance on event1 for vol1 so vol1 can apply for OD
    await db.query(
      "INSERT INTO event_signups (event_id, volunteer_id, status) VALUES (?, ?, 'approved')",
      [event1Id, vol1Id]
    );
    await db.query(
      "INSERT INTO attendance (event_id, volunteer_id, method, verified) VALUES (?, ?, 'manual', TRUE)",
      [event1Id, vol1Id]
    );

    const createWinRes = await requestApp(server, 'POST', '/api/od/admin/windows', {
      cookieJar: adminJar,
      headers: { 'X-CSRF-Token': adminCsrf },
      body: {
        event_id: event1Id,
        open_date: futureIstDateYmd(0),
        open_time: '00:00',
        close_date: futureIstDateYmd(10),
        close_time: '23:59',
        instructions: 'Sync test OD window',
        action: 'publish'
      }
    });
    assert.strictEqual(createWinRes.status, 201, `Create OD window failed: ${createWinRes.text}`);
    const odWinId = createWinRes.json?.window?.id;
    createdOdWindowIds.push(odWinId);

    const volCsrf = await getCsrf(server, vol1Jar);
    const applyOdRes = await requestApp(server, 'POST', `/api/od/volunteer/windows/${odWinId}/apply`, {
      cookieJar: vol1Jar,
      headers: { 'X-CSRF-Token': volCsrf },
      body: { reason: 'University NSS sync test duty' }
    });
    assert.strictEqual(applyOdRes.status, 201, `Volunteer OD apply failed: ${applyOdRes.text}`);
    const odAppId = applyOdRes.json?.applicationId;

    // Warm Admin dashboard before decision
    const preDecisionDash = await requestApp(server, 'GET', '/api/dashboard/admin', { cookieJar: adminJar });
    const pendingBefore = Number(preDecisionDash.json?.odSummary?.pendingApplications || 0);
    const approvedBefore = Number(preDecisionDash.json?.odSummary?.approvedApplications || 0);
    assert(pendingBefore >= 1, 'Admin dashboard must show pending OD application');

    const decideRes = await requestApp(server, 'PATCH', `/api/od/admin/applications/${odAppId}/decision`, {
      cookieJar: adminJar,
      headers: { 'X-CSRF-Token': adminCsrf },
      body: { decision: 'approved', admin_remarks: 'Approved in sync test' }
    });
    assert.strictEqual(decideRes.status, 200, `Admin OD decision failed: ${decideRes.text}`);

    const svAfterOd = await requestApp(server, 'GET', '/api/sync/version', { cookieJar: vol1Jar });
    assert(svAfterOd.json.version > latestVersion, 'Version must increase after OD decision');
    latestVersion = svAfterOd.json.version;

    const volOdRes = await requestApp(server, 'GET', '/api/od/volunteer/opportunities', { cookieJar: vol1Jar });
    assert.strictEqual(volOdRes.status, 200);
    const matchedApp = (volOdRes.json?.myApplications || []).find((a) => a.application?.id === odAppId);
    assert(matchedApp && matchedApp.application?.status === 'approved', 'Volunteer must immediately see approved OD decision');

    const postDecisionDash = await requestApp(server, 'GET', '/api/dashboard/admin', { cookieJar: adminJar });
    assert.strictEqual(
      Number(postDecisionDash.json?.odSummary?.approvedApplications || 0),
      approvedBefore + 1,
      'Admin dashboard OD summary cache must reflect approval immediately'
    );

    console.log('10. Testing scheduled job transition bumps sync_state version...');
    const pastOpen = new Date(Date.now() - 120 * 1000);
    const schedEvId = await EventModel.create({
      title: `Scheduled Auto Open ${ts}`,
      description: 'Auto transition sync check',
      event_date: futureIstDateYmd(1),
      start_time: '09:00',
      end_time: '23:55',
      venue: 'PU Auditorium',
      hours_credit: 2,
      unit_number: 'UNIT 1',
      signup_opening_at: pastOpen,
      status: 'scheduled',
      created_by: adminId
    });
    createdEventIds.push(schedEvId);

    const changedSched = await EventModel.syncScheduledStatuses(new Date());
    assert(changedSched >= 1, 'Due scheduled event must transition');
    const svAfterSched = await getSyncVersion();
    assert(svAfterSched > latestVersion, 'Scheduled event status transition must bump sync_state version');

    console.log('ALL SYNC VERSION & MULTI-ROLE INTEGRATION TESTS PASSED!');
  } finally {
    console.log('Cleaning up temporary test rows (leaving legacy_volunteers untouched)...');
    for (const wId of createdOdWindowIds) {
      await db.query('DELETE FROM od_applications WHERE od_window_id = ?', [wId]).catch(() => {});
      await db.query('DELETE FROM od_windows WHERE id = ?', [wId]).catch(() => {});
    }
    for (const eId of createdEventIds) {
      await db.query('DELETE FROM events WHERE id = ?', [eId]).catch(() => {});
    }
    for (const rId of createdRegIds) {
      await db.query('DELETE FROM registrations WHERE id = ?', [rId]).catch(() => {});
    }
    for (const uId of createdUserIds) {
      await db.query('DELETE FROM notifications WHERE user_id = ?', [uId]).catch(() => {});
      await db.query('DELETE FROM admin_trusted_devices WHERE user_id = ?', [uId]).catch(() => {});
      await db.query("DELETE FROM session WHERE sess::jsonb->'user'->>'id' = ?", [String(uId)]).catch(() => {});
      await db.query('DELETE FROM users WHERE id = ?', [uId]).catch(() => {});
    }
    for (const em of tempEmails) {
      await db.query('DELETE FROM audit_logs WHERE actor_identifier LIKE ?', [`%${ts}%`]).catch(() => {});
      await db.query('DELETE FROM registrations WHERE LOWER(email) = ?', [em]).catch(() => {});
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await db.pool.end().catch(() => {});
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('TEST FAILED:', err);
    process.exit(1);
  });
