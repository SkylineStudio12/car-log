import { test } from 'node:test';
import assert from 'node:assert/strict';
import { costsByPeriod, categorySplit, consumptionByYear, monthRange, fuelTotals } from '../src/domain/stats.js';
import { consumptionSegments } from '../src/domain/consumption.js';
import { fixture, near } from './helpers.js';

const wagon = () => fixture().entries.filter((e) => e.vehicleId === 'veh-wagon');

test('monthly costs, gaps filled, EUR converted', () => {
  const { rows, unconverted } = costsByPeriod(wagon(), 'month');
  assert.equal(unconverted, 0);
  assert.deepEqual(
    rows.map((r) => r.key),
    ['2022-01', '2022-02', '2022-03', '2022-04'],
  );
  // Jan: refuels 280 + 70 + 266, insurance 1500
  assert.equal(rows[0].groups.fuel, 616);
  assert.equal(rows[0].groups.expense, 1500);
  // Feb: refuel 294, oil 800, vignette 30 EUR * 5
  assert.deepEqual(rows[1].groups, { fuel: 294, service: 800, expense: 150 });
  assert.equal(
    rows.reduce((s, r) => s + r.total, 0),
    4500,
  );
});

test('yearly costs', () => {
  const { rows } = costsByPeriod(wagon(), 'year');
  assert.deepEqual(
    rows.map((r) => [r.key, r.total]),
    [['2022', 4500]],
  );
});

test('category split sums to entries total', () => {
  const split = categorySplit(wagon());
  assert.equal(split[0].key, 'fuel');
  assert.equal(split[0].total, 1850);
  assert.ok(
    near(
      split.reduce((s, c) => s + c.share, 0),
      1,
    ),
  );
  assert.equal(split.find((c) => c.key === 'expense:vignette').total, 150);
});

test('consumption by year from segments', () => {
  const y = consumptionByYear(consumptionSegments(wagon()));
  assert.equal(y.length, 1);
  assert.equal(y[0].km, 2900);
  assert.equal(y[0].liters, 180);
});

test('monthRange crosses years', () => {
  assert.deepEqual(monthRange('2021-11', '2022-02'), ['2021-11', '2021-12', '2022-01', '2022-02']);
});

test('fuel totals ignore unknown liters but keep the amount', () => {
  const t = fuelTotals(wagon());
  assert.equal(t.liters, 250);
  assert.equal(t.cost, 1850);
});

import { statsEnd, periodStart, cumulativeCost, lastMonths } from '../src/domain/stats.js';

test('stats end: sale date for a sold vehicle, now for an active one', () => {
  const f = fixture();
  const sold = f.vehicles.find((v) => v.id === 'veh-wagon');
  assert.equal(statsEnd(sold, wagon()).toISOString(), new Date('2022-04-15T12:00:00+03:00').toISOString());
  const now = new Date('2026-01-01T00:00:00Z');
  assert.equal(statsEnd({ status: 'active' }, [], now), now);
});

test('period start goes back whole months; ALL starts at the first entry', () => {
  const end = new Date('2022-04-15T12:00:00+03:00');
  assert.equal(periodStart('3M', end, wagon()).getMonth(), 0);
  assert.equal(periodStart('ALL', end, wagon()).toISOString(), new Date('2022-01-11T10:00:00+02:00').toISOString());
});

test('cumulative cost adds up entries in the period, in RON', () => {
  const end = new Date('2022-04-15T12:00:00+03:00');
  const all = cumulativeCost(wagon(), periodStart('ALL', end, wagon()), end);
  assert.equal(all.total, 4500);
  assert.equal(all.points[0].y, 0);
  assert.equal(all.points[all.points.length - 1].y, 4500);
  assert.ok(all.points.every((p, i) => i === 0 || p.y >= all.points[i - 1].y));
  const feb = cumulativeCost(wagon(), new Date('2022-02-01T00:00:00+02:00'), new Date('2022-03-01T00:00:00+02:00'));
  assert.equal(feb.total, 294 + 800 + 150);
});

test('last months fills empty months and ends at the end month', () => {
  const rows = lastMonths(wagon(), new Date('2022-04-15T12:00:00+03:00'), 6);
  assert.deepEqual(
    rows.map((r) => r.key),
    ['2021-11', '2021-12', '2022-01', '2022-02', '2022-03', '2022-04'],
  );
  assert.equal(rows[0].total, 0);
  assert.equal(rows[3].total, 1244);
});

import { movingAverage } from '../src/domain/stats.js';

test('moving average is centered and shrinks at the edges', () => {
  const pts = [2, 4, 6, 8, 10].map((y, i) => ({ t: i, y }));
  assert.deepEqual(
    movingAverage(pts, 3).map((p) => p.y),
    [3, 4, 6, 8, 9],
  );
  assert.deepEqual(
    movingAverage(pts, 5).map((p) => p.y),
    [4, 5, 6, 7, 8],
  );
});
