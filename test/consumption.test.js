import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consumptionSegments, overallConsumption, consumptionByEndId } from '../src/domain/consumption.js';
import { fixture, near } from './helpers.js';

const wagon = () => fixture().entries.filter((e) => e.vehicleId === 'veh-wagon');
let n = 0;
const r = (odometer, liters, isFull = true, extra = {}) => ({
  id: `r${++n}`,
  type: 'refuel',
  date: new Date(Date.UTC(2024, 0, 1) + n * 86400000).toISOString(),
  odometer,
  liters,
  isFull,
  missedPrevious: false,
  ...extra,
});

test('fixture: segments match the hand-computed values', () => {
  const segs = consumptionSegments(wagon());
  assert.deepEqual(
    segs.map((s) => [s.startId, s.endId, s.km, s.liters]),
    [
      ['w-r1', 'w-r3', 800, 48],
      ['w-r3', 'w-r4', 600, 42],
      ['w-r5', 'w-r6', 500, 35],
      ['w-r6', 'w-r8', 1000, 55],
    ],
  );
  assert.deepEqual(
    segs.map((s) => Math.round(s.lPer100 * 100) / 100),
    [6, 7, 7, 5.5],
  );
});

test('fixture: overall consumption is total liters over total km', () => {
  const o = overallConsumption(consumptionSegments(wagon()));
  assert.equal(o.km, 2900);
  assert.equal(o.liters, 180);
  assert.ok(near(o.lPer100, (180 / 2900) * 100));
});

test('partial fills count toward liters but are never boundaries', () => {
  const segs = consumptionSegments([r(1000, 40), r(1200, 10, false), r(1400, 10, false), r(1600, 20)]);
  assert.equal(segs.length, 1);
  assert.equal(segs[0].km, 600);
  assert.equal(segs[0].liters, 40);
});

test('missedPrevious breaks the chain and restarts at a full fill', () => {
  const segs = consumptionSegments([r(1000, 40), r(1500, 30, true, { missedPrevious: true }), r(2000, 35)]);
  assert.deepEqual(
    segs.map((s) => [s.startOdometer, s.endOdometer, s.liters]),
    [[1500, 2000, 35]],
  );
});

test('missedPrevious on a partial fill leaves no open chain', () => {
  const segs = consumptionSegments([
    r(1000, 40),
    r(1500, 10, false, { missedPrevious: true }),
    r(2000, 35),
    r(2500, 30),
  ]);
  assert.deepEqual(
    segs.map((s) => [s.startOdometer, s.endOdometer]),
    [[2000, 2500]],
  );
});

test('unknown liters after the last full fill is ignored', () => {
  const segs = consumptionSegments([r(1000, 40), r(1500, 30), r(1800, null, false)]);
  assert.equal(segs.length, 1);
  assert.equal(segs[0].endOdometer, 1500);
});

test('unknown liters inside a segment drops only that segment', () => {
  const segs = consumptionSegments([r(1000, 40), r(1200, null, false), r(1500, 30), r(2000, 32)]);
  assert.deepEqual(
    segs.map((s) => [s.startOdometer, s.endOdometer]),
    [[1500, 2000]],
  );
});

test('a full fill with unknown liters starts a new chain', () => {
  const segs = consumptionSegments([r(1000, 40), r(1500, null), r(2000, 32)]);
  assert.deepEqual(
    segs.map((s) => [s.startOdometer, s.endOdometer, s.liters]),
    [[1500, 2000, 32]],
  );
});

test('a full fill with null odometer cannot be a boundary', () => {
  const segs = consumptionSegments([r(1000, 40), r(null, 30), r(2000, 32), r(2500, 30)]);
  assert.deepEqual(
    segs.map((s) => [s.startOdometer, s.endOdometer]),
    [[2000, 2500]],
  );
});

test('input order does not matter (sorted by date)', () => {
  const list = wagon();
  const shuffled = [...list].reverse();
  assert.deepEqual(consumptionSegments(shuffled), consumptionSegments(list));
});

test('consumptionByEndId maps closing refuel to its segment', () => {
  const m = consumptionByEndId(consumptionSegments(wagon()));
  assert.ok(near(m.get('w-r3'), 6));
  assert.equal(m.has('w-r2'), false);
  assert.equal(m.has('w-r5'), false);
});

test('no segments gives null consumption', () => {
  assert.equal(overallConsumption([]).lPer100, null);
});
