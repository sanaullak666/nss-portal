require('../config/env').validateEnv({ requireSessionSecret: false, requireAadhaarKey: true });
const assert = require('assert');
const crypto = require('crypto');
const db = require('../config/database');
const EventModel = require('../models/eventModel');
const VolunteerModel = require('../models/volunteerModel');
const AuditModel = require('../models/auditModel');
const NotificationModel = require('../models/notificationModel');
const attendanceController = require('../controllers/attendanceController');
const { generateLiveToken } = require('../utils/qrToken');
const {
  calculateDistanceMeters,
  evaluateGeofence,
  normalizeRadiusMeters,
  parseCoordinates
} = require('../utils/geofence');

function makeRes() {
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

async function runTests() {
  console.log('1. Testing geofence coordinate & distance utilities...');

  assert.deepStrictEqual(parseCoordinates(12.0155, 79.8555), {
    valid: true,
    lat: 12.0155,
    lng: 79.8555
  });
  assert.strictEqual(parseCoordinates('', 79.8555).valid, false);
  assert.strictEqual(parseCoordinates(95, 79.8555).valid, false);
  assert.strictEqual(parseCoordinates(12.01, -185).valid, false);
  assert.strictEqual(parseCoordinates(NaN, 79.8555).valid, false);

  assert.strictEqual(normalizeRadiusMeters(''), 150);
  assert.strictEqual(normalizeRadiusMeters(29), null);
  assert.strictEqual(normalizeRadiusMeters(30), 30);
  assert.strictEqual(normalizeRadiusMeters(5000), 5000);
  assert.strictEqual(normalizeRadiusMeters(5001), null);

  // Exact same Pondicherry University point = 0m
  assert.strictEqual(Math.round(calculateDistanceMeters(12.0155, 79.8555, 12.0155, 79.8555)), 0);

  // Inside 150m (~83m north)
  const inside = evaluateGeofence({
    venueLat: 12.0155,
    venueLng: 79.8555,
    radiusMeters: 150,
    userLat: 12.01625,
    userLng: 79.8555
  });
  assert.strictEqual(inside.ok, true);
  assert.ok(inside.distanceMeters >= 75 && inside.distanceMeters <= 95, `Unexpected distance ${inside.distanceMeters}`);

  // Outside 150m (~500m north)
  const outside = evaluateGeofence({
    venueLat: 12.0155,
    venueLng: 79.8555,
    radiusMeters: 150,
    userLat: 12.02,
    userLng: 79.8555
  });
  assert.strictEqual(outside.ok, false);
  assert.strictEqual(outside.status, 403);
  assert.strictEqual(outside.code, 'GEOFENCE_OUT_OF_RANGE');
  assert.ok(outside.distanceMeters >= 480 && outside.distanceMeters <= 520);
  assert.ok(outside.error.includes(`${outside.distanceMeters}m away`));

  // Missing volunteer GPS
  const missingGps = evaluateGeofence({
    venueLat: 12.0155,
    venueLng: 79.8555,
    radiusMeters: 150,
    userLat: undefined,
    userLng: undefined
  });
  assert.strictEqual(missingGps.ok, false);
  assert.strictEqual(missingGps.status, 400);
  assert.strictEqual(missingGps.code, 'GEOFENCE_LOCATION_REQUIRED');

  // Unconfigured venue GPS
  const unconfigured = evaluateGeofence({
    venueLat: null,
    venueLng: null,
    radiusMeters: 150,
    userLat: 12.0155,
    userLng: 79.8555
  });
  assert.strictEqual(unconfigured.ok, false);
  assert.strictEqual(unconfigured.status, 400);
  assert.strictEqual(unconfigured.code, 'GEOFENCE_NOT_CONFIGURED');

  console.log('2. Testing EventModel DB persistence of geofence fields...');
  const [admins] = await db.query(
    "SELECT id FROM users WHERE role = 'admin' AND status = 'active' LIMIT 1"
  );
  const creatorId = admins[0]?.id || null;
  const createdEventIds = [];

  try {
    const newId = await EventModel.create({
      title: '__TEST_GEOFENCE_EVENT__',
      description: 'Geo-fence persistence check',
      event_date: '2099-12-25',
      start_time: '09:00',
      end_time: '12:00',
      venue: 'PU Cultural Auditorium',
      hours_credit: 3,
      unit_number: 'UNIT 1',
      status: 'open',
      geofence_enabled: true,
      venue_lat: 12.015512,
      venue_lng: 79.855498,
      geofence_radius_m: 100,
      created_by: creatorId
    });
    createdEventIds.push(newId);

    const fetched = await EventModel.findById(newId, { skipSync: true });
    assert.strictEqual(fetched.geofence_enabled, true);
    assert.strictEqual(fetched.venue_lat, 12.015512);
    assert.strictEqual(fetched.venue_lng, 79.855498);
    assert.strictEqual(fetched.geofence_radius_m, 100);

    await EventModel.update(newId, {
      title: '__TEST_GEOFENCE_EVENT_UPDATED__',
      description: 'Updated',
      event_date: '2099-12-25',
      start_time: '09:00',
      end_time: '12:00',
      venue: 'PU Stadium',
      hours_credit: 3,
      unit_number: 'UNIT 1',
      signup_opening_at: null,
      status: 'open',
      geofence_enabled: false,
      venue_lat: 12.016,
      venue_lng: 79.856,
      geofence_radius_m: 250
    });

    const updated = await EventModel.findById(newId, { skipSync: true });
    assert.strictEqual(updated.geofence_enabled, false);
    assert.strictEqual(updated.geofence_radius_m, 250);
  } finally {
    for (const id of createdEventIds) {
      await EventModel.remove(id).catch(() => {});
    }
  }

  console.log('3. Testing volunteerQrCheckin controller enforcement...');
  const origFindVol = VolunteerModel.findByUserId;
  const origFindEv = EventModel.findById;
  const origFindSignup = EventModel.findSignup;
  const origPoolConnect = db.pool.connect;
  const origAuditLog = AuditModel.log;
  const origNotifyCreate = NotificationModel.createMany;

  const qrSecret = crypto.randomBytes(32).toString('hex');
  const insertedParams = [];

  try {
    VolunteerModel.findByUserId = async () => ({
      id: 777,
      user_id: 888,
      status: 'active',
      unit_number: 'UNIT 1'
    });
    EventModel.findSignup = async () => ({ id: 999, status: 'approved' });
    AuditModel.log = async () => {};
    NotificationModel.createMany = async () => [];
    db.pool.connect = async () => ({
      async query(sql, params) {
        if (/SELECT id FROM attendance/i.test(sql)) return { rows: [] };
        if (/INSERT INTO attendance/i.test(sql)) {
          insertedParams.push(params);
          return { rows: [{ id: 555 }] };
        }
        return { rows: [] };
      },
      release() {}
    });

    const geoEvent = {
      id: 101,
      title: 'Beach Clean-Up',
      status: 'live',
      qr_secret: qrSecret,
      hours_credit: 2,
      geofence_enabled: true,
      venue_lat: 12.0155,
      venue_lng: 79.8555,
      geofence_radius_m: 150
    };
    EventModel.findById = async () => geoEvent;
    const token = generateLiveToken(qrSecret, geoEvent.id);

    // Case A: Missing GPS on geofenced event -> 400
    console.log('  - Case A: missing GPS...');
    const resMissing = makeRes();
    await attendanceController.volunteerQrCheckin(
      { user: { id: 888, email: 'vol@test.local' }, body: { eventId: geoEvent.id, code: token.code } },
      resMissing
    );
    assert.strictEqual(resMissing.statusCode, 400);
    assert.strictEqual(resMissing.body.code, 'GEOFENCE_LOCATION_REQUIRED');
    assert.strictEqual(insertedParams.length, 0);

    // Case B: Out-of-range GPS (~500m away) -> 403
    console.log('  - Case B: out-of-range GPS...');
    const resOut = makeRes();
    await attendanceController.volunteerQrCheckin(
      {
        user: { id: 888, email: 'vol@test.local' },
        body: { qrPayload: token.payload, lat: 12.02, lng: 79.8555 }
      },
      resOut
    );
    assert.strictEqual(resOut.statusCode, 403);
    assert.strictEqual(resOut.body.code, 'GEOFENCE_OUT_OF_RANGE');
    assert.ok(resOut.body.distanceMeters > 150);
    assert.strictEqual(insertedParams.length, 0);

    // Case C: Inside range (~50m away) -> 201 and saves distance + geofence_verified
    console.log('  - Case C: inside range GPS...');
    const resIn = makeRes();
    await attendanceController.volunteerQrCheckin(
      {
        user: { id: 888, email: 'vol@test.local' },
        body: { qrPayload: token.payload, lat: 12.01595, lng: 79.8555 }
      },
      resIn
    );
    assert.strictEqual(resIn.statusCode, 201);
    assert.strictEqual(resIn.body.success, true);
    assert.strictEqual(resIn.body.geofenceVerified, true);
    assert.ok(resIn.body.distanceMeters <= 60);
    assert.strictEqual(insertedParams.length, 1);
    assert.strictEqual(insertedParams[0][2], 12.01595);
    assert.strictEqual(insertedParams[0][3], 79.8555);
    assert.strictEqual(insertedParams[0][4], resIn.body.distanceMeters);
    assert.strictEqual(insertedParams[0][5], true);

    // Case D: Non-geofenced event succeeds without GPS
    console.log('  - Case D: non-geofenced event...');
    EventModel.findById = async () => ({ ...geoEvent, geofence_enabled: false });
    const resNonGeo = makeRes();
    await attendanceController.volunteerQrCheckin(
      { user: { id: 888, email: 'vol@test.local' }, body: { eventId: geoEvent.id, code: token.code } },
      resNonGeo
    );
    assert.strictEqual(resNonGeo.statusCode, 201);
    assert.strictEqual(resNonGeo.body.geofenceVerified, false);
    assert.strictEqual(resNonGeo.body.distanceMeters, null);
    console.log('  - All controller assertions complete!');
  } finally {
    VolunteerModel.findByUserId = origFindVol;
    EventModel.findById = origFindEv;
    EventModel.findSignup = origFindSignup;
    db.pool.connect = origPoolConnect;
    AuditModel.log = origAuditLog;
    NotificationModel.createMany = origNotifyCreate;
  }

  console.log('ALL GEOFENCE ATTENDANCE TESTS PASSED SUCCESSFULLY!');
}

let completed = false;
process.on('beforeExit', (code) => {
  if (!completed && code === 0) {
    console.error('TEST FAILED: exited early before completing all assertions!');
    process.exit(1);
  }
});

runTests()
  .then(async () => {
    completed = true;
    await db.pool.end();
  })
  .catch(async (err) => {
    completed = true;
    console.error('TEST FAILED:', err);
    await db.pool.end().catch(() => {});
    process.exit(1);
  });
