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
