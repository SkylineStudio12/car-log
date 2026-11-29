import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, nextDue, sortByUrgency } from '../src/domain/reminders.js';

const now = new Date('2026-11-28T12:00:00+02:00');

test('addMonths clamps to the end of the month', () => {
  const d = addMonths('2026-01-31T00:00:00+02:00', 1);
  assert.equal(d.getMonth(), 1);
  assert.equal(d.getDate(), 28);
  assert.equal(addMonths('2025-12-15T00:00:00+02:00', 12).getFullYear(), 2026);
});

test('by date only', () => {
  const d = nextDue({ intervalMonths: 12, lastDoneDate: '2025-12-15T00:00:00+02:00' }, null, now);
  assert.equal(d.daysLeft, 17);
  assert.equal(d.status, 'soon');
  assert.equal(d.kmLeft, null);
});

test('by km only', () => {
  const d = nextDue({ intervalKm: 15000, lastDoneOdometer: 40000 }, 56000, now);
  assert.equal(d.dueKm, 55000);
  assert.equal(d.kmLeft, -1000);
  assert.equal(d.status, 'overdue');
});

test('both: whichever comes first decides', () => {
  const r = {
    intervalKm: 15000,
    lastDoneOdometer: 40000,
    intervalMonths: 12,
    lastDoneDate: '2026-06-01T00:00:00+03:00',
  };
  assert.equal(nextDue(r, 45000, now).status, 'ok');
  assert.equal(nextDue(r, 54500, now).status, 'soon');
});

test('missing last done gives unknown', () => {
  assert.equal(nextDue({ intervalMonths: 12, lastDoneDate: null }, 1000, now).status, 'unknown');
  assert.equal(nextDue({ intervalKm: 1000, lastDoneOdometer: 500 }, null, now).status, 'unknown');
});

test('sort by urgency', () => {
  const items = [
    { id: 'ok', due: { status: 'ok', daysLeft: 200, kmLeft: null } },
    { id: 'late', due: { status: 'overdue', daysLeft: -3, kmLeft: null } },
    { id: 'soon-km', due: { status: 'soon', daysLeft: null, kmLeft: 200 } },
    { id: 'soon-days', due: { status: 'soon', daysLeft: 25, kmLeft: null } },
  ];
  assert.deepEqual(
    sortByUrgency(items).map((i) => i.id),
    ['late', 'soon-km', 'soon-days', 'ok'],
  );
});

import { withLastDone, REMINDER_DEFAULTS } from '../src/domain/reminders.js';

test('last done comes from the newest matching entry when it is more recent', () => {
  const r = {
    vehicleId: 'v',
    category: 'oil-service',
    intervalKm: 15000,
    lastDoneDate: '2025-01-10T10:00:00+02:00',
    lastDoneOdometer: 40000,
  };
  const entries = [
    {
      id: 'a',
      vehicleId: 'v',
      type: 'service',
      category: 'oil-service',
      date: '2025-09-01T10:00:00+03:00',
      odometer: 52000,
    },
    { id: 'b', vehicleId: 'v', type: 'service', category: 'tires', date: '2025-10-01T10:00:00+03:00', odometer: 53000 },
    {
      id: 'c',
      vehicleId: 'w',
      type: 'service',
      category: 'oil-service',
      date: '2025-11-01T10:00:00+02:00',
      odometer: 9000,
    },
  ];
  const x = withLastDone(r, entries, now);
  assert.equal(x.lastDoneFrom, 'entry');
  assert.equal(x.lastDoneEntryId, 'a');
  assert.equal(x.lastDoneOdometer, 52000);
  assert.equal(nextDue(x, 60000, now).kmLeft, 7000);
});

test('stored last done wins when it is newer; missing entry odometer is estimated', () => {
  const r = {
    vehicleId: 'v',
    category: 'itp',
    intervalMonths: 24,
    lastDoneDate: '2026-03-01T10:00:00+02:00',
    lastDoneOdometer: null,
  };
  const older = [{ id: 'a', vehicleId: 'v', type: 'expense', category: 'itp', date: '2025-03-01T10:00:00+02:00' }];
  assert.equal(withLastDone(r, older, now).lastDoneFrom, 'manual');
  const newer = [
    { id: 'r', vehicleId: 'v', type: 'refuel', date: '2026-05-01T10:00:00+03:00', odometer: 61000 },
    { id: 'a', vehicleId: 'v', type: 'expense', category: 'itp', date: '2026-05-02T10:00:00+03:00' },
  ];
  const x = withLastDone(r, newer, now);
  assert.equal(x.lastDoneFrom, 'entry');
  assert.equal(x.lastDoneOdometer, 61000);
});

test('defaults exist for the common categories', () => {
  assert.equal(REMINDER_DEFAULTS['oil-service'].intervalKm, 15000);
  assert.equal(REMINDER_DEFAULTS.itp.intervalMonths, 24);
});
