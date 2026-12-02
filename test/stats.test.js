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

import { inRange, consumptionByPeriod, PERIODS, DEFAULT_PERIOD } from '../src/domain/stats.js';
import { segmentsInRange } from '../src/domain/consumption.js';
import { kmInRange } from '../src/domain/odometer.js';

const d = (iso) => new Date(iso);

test('inRange includes both bounds; a missing bound is open', () => {
  const from = d('2022-03-01T00:00:00+02:00');
  const to = d('2022-03-31T00:00:00+03:00');
  assert.equal(inRange('2022-03-01T00:00:00+02:00', from, to), true);
  assert.equal(inRange('2022-03-31T00:00:00+03:00', from, to), true);
  assert.equal(inRange('2022-02-28T23:59:00+02:00', from, to), false);
  assert.equal(inRange('2022-04-01T00:00:00+03:00', from, to), false);
  assert.equal(inRange('1999-01-01T00:00:00Z', null, to), true);
  assert.equal(inRange('2099-01-01T00:00:00Z', from, undefined), true);
});

test('category split limited to a range', () => {
  const split = categorySplit(wagon(), d('2022-03-01T00:00:00+02:00'), d('2022-03-31T00:00:00+03:00'));
  // March: refuels 210 + 245 + 70, tires 200
  assert.deepEqual(
    split.map((c) => [c.key, c.total]),
    [
      ['fuel', 525],
      ['service:tires', 200],
    ],
  );
  assert.ok(near(split[0].share, 525 / 725));
  assert.deepEqual(categorySplit(wagon(), d('2023-01-01T00:00:00Z'), d('2023-02-01T00:00:00Z')), []);
  // No bounds: same as before
  assert.deepEqual(categorySplit(wagon(), undefined, undefined), categorySplit(wagon()));
});

test('consumption by month groups segments by the month they end in', () => {
  const m = consumptionByPeriod(consumptionSegments(wagon()), 'month');
  assert.deepEqual(
    m.map((r) => [r.key, r.km, r.liters]),
    [
      ['2022-01', 800, 48],
      ['2022-02', 600, 42],
      ['2022-03', 500, 35],
      ['2022-04', 1000, 55],
    ],
  );
  assert.ok(near(m[3].lPer100, 5.5));
  assert.deepEqual(consumptionByPeriod(consumptionSegments(wagon())), consumptionByYear(consumptionSegments(wagon())));
});

test('segments in range are picked by their end date', () => {
  const segs = segmentsInRange(
    consumptionSegments(wagon()),
    d('2022-02-01T00:00:00+02:00'),
    d('2022-03-31T00:00:00+03:00'),
  );
  assert.deepEqual(
    segs.map((s) => s.endId),
    ['w-r4', 'w-r6'],
  );
  assert.equal(segmentsInRange(consumptionSegments(wagon())).length, 4);
});

test('last months stop at the month of `from`', () => {
  const rows = lastMonths(wagon(), d('2022-04-15T12:00:00+03:00'), 6, d('2022-02-10T00:00:00+02:00'));
  assert.deepEqual(
    rows.map((r) => r.key),
    ['2022-02', '2022-03', '2022-04'],
  );
  // `from` earlier than n months back changes nothing
  assert.equal(lastMonths(wagon(), d('2022-04-15T12:00:00+03:00'), 2, d('2020-01-01T00:00:00Z')).length, 2);
});

test('km in range: from the last reading at the start to the highest in the range', () => {
  const end = d('2022-04-15T12:00:00+03:00');
  // w-r5 at 102000 is exactly at the start, the note at 104000 is the last
  assert.equal(kmInRange(wagon(), d('2022-03-01T10:00:00+02:00'), end), 2000);
  assert.equal(kmInRange(wagon(), periodStart('ALL', end, wagon()), end), 3990);
  // No reading before the start: lowest reading in the range is the base
  assert.equal(kmInRange(wagon(), d('2021-01-01T00:00:00Z'), d('2022-01-31T00:00:00+02:00')), 800);
  assert.equal(kmInRange(wagon(), d('2023-01-01T00:00:00Z'), d('2023-02-01T00:00:00Z')), null);
});

test('periods have drop-down labels; the default is a year', () => {
  assert.deepEqual(
    PERIODS.map((p) => p.label),
    ['1 month', '3 months', '6 months', '1 year', 'All time'],
  );
  assert.equal(PERIODS.find((p) => p.key === DEFAULT_PERIOD).since, 'last year');
});

import { isYearPeriod, periodRange, periodSince, yearTotals, monthsOfYear, yearSpan } from '../src/domain/stats.js';

test('a year period runs 1 Jan to 31 Dec, or to the end of the timeline', () => {
  assert.equal(isYearPeriod({ year: 2022 }), true);
  assert.equal(isYearPeriod('ALL'), false);
  assert.equal(isYearPeriod(null), false);
  const now = d('2025-07-01T12:00:00+03:00');
  const past = periodRange({ year: 2023 }, now, wagon());
  assert.equal(past.start.toISOString(), d('2023-01-01T00:00:00+02:00').toISOString());
  assert.equal(past.end.toISOString(), d('2023-12-31T23:59:59.999+02:00').toISOString());
  const current = periodRange({ year: 2025 }, now, wagon());
  assert.equal(current.start.toISOString(), d('2025-01-01T00:00:00+02:00').toISOString());
  assert.equal(current.end, now);
  // Presets are unchanged: periodStart up to `end`
  const all = periodRange('ALL', now, wagon());
  assert.equal(all.start.toISOString(), periodStart('ALL', now, wagon()).toISOString());
  assert.equal(all.end, now);
  // A year period filters like any other: the sold wagon's 2022
  const sold = d('2022-04-15T12:00:00+03:00');
  const y = periodRange({ year: 2022 }, sold, wagon());
  assert.equal(cumulativeCost(wagon(), y.start, y.end).total, 4500);
});

test('period labels: presets by their "since", a year as the year', () => {
  assert.equal(periodSince('3M'), 'last 3 months');
  assert.equal(periodSince('ALL'), 'all time');
  assert.equal(periodSince({ year: 2024 }), '2024');
  assert.equal(periodSince('nope'), 'last year');
});

test('year totals: one row per year from the first to the end year, gaps filled', () => {
  const rows = yearTotals(wagon(), d('2021-06-01T00:00:00+03:00'), d('2023-02-01T00:00:00+02:00'));
  assert.deepEqual(
    rows.map((r) => [r.key, r.total]),
    [
      ['2021', 0],
      ['2022', 4500],
      ['2023', 0],
    ],
  );
  assert.deepEqual(rows[1].groups, costsByPeriod(wagon(), 'year').rows[0].groups);
});

test('months of a year: 12 rows, months after `end` marked', () => {
  const rows = monthsOfYear(wagon(), 2022, d('2022-04-15T12:00:00+03:00'));
  assert.equal(rows.length, 12);
  assert.equal(rows[0].key, '2022-01');
  assert.equal(rows[11].key, '2022-12');
  assert.equal(rows[1].total, 1244);
  assert.deepEqual(
    rows.filter((r) => r.after).map((r) => r.key),
    ['2022-05', '2022-06', '2022-07', '2022-08', '2022-09', '2022-10', '2022-11', '2022-12'],
  );
  assert.equal(
    rows.reduce((s, r) => s + r.total, 0),
    4500,
  );
  // No end: nothing marked
  assert.equal(monthsOfYear(wagon(), 2021).filter((r) => r.after).length, 0);
});

test('year span: first entry year to the end year', () => {
  assert.deepEqual(yearSpan(wagon(), d('2025-07-01T12:00:00+03:00')), { first: 2022, last: 2025 });
  assert.deepEqual(yearSpan([], d('2025-07-01T12:00:00+03:00')), { first: 2025, last: 2025 });
});
