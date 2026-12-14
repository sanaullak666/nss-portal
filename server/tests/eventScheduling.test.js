const assert = require('assert');
const db = require('../config/database');
const EventModel = require('../models/eventModel');
const { computeEventScheduledStatus, parseIstDateTime } = require('../utils/eventScheduleHelper');

async function runTests() {
  console.log('1. Running pure IST event scheduling state tests...');

  const openAt = parseIstDateTime('2026-12-15', '08:00');
  const baseEvent = {
    event_date: '2026-12-15',
    start_time: '10:00',
    end_time: '13:00',
    signup_opening_at: openAt,
    status: 'scheduled'
  };

  assert.strictEqual(
    computeEventScheduledStatus(baseEvent, parseIstDateTime('2026-12-15', '07:59')),
    'scheduled'
  );
  assert.strictEqual(
    computeEventScheduledStatus(baseEvent, parseIstDateTime('2026-12-15', '08:00')),
    'open'
  );
  assert.strictEqual(
    computeEventScheduledStatus(baseEvent, parseIstDateTime('2026-12-15', '09:59')),
    'open'
  );
  assert.strictEqual(
    computeEventScheduledStatus(baseEvent, parseIstDateTime('2026-12-15', '10:00')),
    'live'
  );
  assert.strictEqual(
    computeEventScheduledStatus(baseEvent, parseIstDateTime('2026-12-15', '12:59')),
    'live'
  );
  assert.strictEqual(
    computeEventScheduledStatus(baseEvent, parseIstDateTime('2026-12-15', '13:00')),
    'closed'
  );

  // Early manual 'live' stays live until end_time, then closes
  assert.strictEqual(
    computeEventScheduledStatus(
      { ...baseEvent, status: 'live' },
      parseIstDateTime('2026-12-15', '09:30')
    ),
    'live'
  );
  assert.strictEqual(
    computeEventScheduledStatus(
      { ...baseEvent, status: 'live' },
      parseIstDateTime('2026-12-15', '13:01')
    ),
    'closed'
  );

  // Draft & cancelled stay untouched even past end_time
  assert.strictEqual(
    computeEventScheduledStatus(
      { ...baseEvent, status: 'draft' },
      parseIstDateTime('2026-12-15', '18:00')
    ),
    'draft'
  );
  assert.strictEqual(
    computeEventScheduledStatus(
      { ...baseEvent, status: 'cancelled' },
      parseIstDateTime('2026-12-15', '18:00')
    ),
    'cancelled'
  );

  console.log('2. Running DB-backed EventModel.syncScheduledStatuses integration tests...');
  const createdIds = [];
  const [admins] = await db.query(
    "SELECT id FROM users WHERE role = 'admin' AND status = 'active' LIMIT 1"
  );
  const creatorId = admins[0]?.id || null;

  try {
    const idFutureScheduled = await EventModel.create({
      title: '__TEST_SCHED_FUTURE__',
      description: 'Test',
      event_date: '2099-12-20',
      start_time: '10:00',
      end_time: '12:00',
      venue: 'Test Hall',
      hours_credit: 2,
      unit_number: 'UNIT 1',
      signup_opening_at: parseIstDateTime('2099-12-19', '09:00'),
      status: 'scheduled',
      created_by: creatorId
    });
    createdIds.push(idFutureScheduled);

    const idAutoOpen = await EventModel.create({
      title: '__TEST_SCHED_OPEN__',
      description: 'Test',
      event_date: '2099-12-20',
      start_time: '10:00',
      end_time: '12:00',
      venue: 'Test Hall',
      hours_credit: 2,
      unit_number: 'UNIT 1',
      signup_opening_at: parseIstDateTime('2020-01-01', '09:00'),
      status: 'scheduled',
      created_by: creatorId
    });
    createdIds.push(idAutoOpen);

    const idAutoClosed = await EventModel.create({
      title: '__TEST_AUTO_CLOSED__',
      description: 'Test',
      event_date: '2020-01-02',
      start_time: '09:00',
      end_time: '11:00',
      venue: 'Test Hall',
      hours_credit: 2,
      unit_number: 'UNIT 1',
      signup_opening_at: null,
      status: 'open',
      created_by: creatorId
    });
    createdIds.push(idAutoClosed);

    const idDraft = await EventModel.create({
      title: '__TEST_DRAFT_STAY__',
      description: 'Test',
      event_date: '2020-01-02',
      start_time: '09:00',
      end_time: '11:00',
      venue: 'Test Hall',
      hours_credit: 2,
      unit_number: 'UNIT 1',
      signup_opening_at: null,
      status: 'draft',
      created_by: creatorId
    });
    createdIds.push(idDraft);

    await EventModel.syncScheduledStatuses();

    const evFuture = await EventModel.findById(idFutureScheduled, { skipSync: true });
    const evOpen = await EventModel.findById(idAutoOpen, { skipSync: true });
    const evClosed = await EventModel.findById(idAutoClosed, { skipSync: true });
    const evDraft = await EventModel.findById(idDraft, { skipSync: true });

    assert.strictEqual(evFuture.status, 'scheduled', 'Future scheduled event must stay scheduled');
    assert.strictEqual(evOpen.status, 'open', 'Event past signup_opening_at must auto-open');
    assert.strictEqual(evClosed.status, 'closed', 'Expired open event must auto-close');
    assert.strictEqual(evDraft.status, 'draft', 'Draft event must remain draft');

    console.log('ALL EVENT SCHEDULING TESTS PASSED SUCCESSFULLY!');
  } finally {
    if (createdIds.length > 0) {
      await db.query('DELETE FROM events WHERE id = ANY(?)', [createdIds]).catch(() => {});
    }
    await db.pool.end().catch(() => {});
  }
}

runTests().catch(async (err) => {
  console.error('EVENT SCHEDULING TEST FAILED:', err);
  try {
    await db.pool.end();
  } catch {}
  process.exit(1);
});
