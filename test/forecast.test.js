import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forecastCosts, kmPerMonth } from '../src/domain/forecast.js';
import { fixture } from './helpers.js';

const setup = () => {
  const f = fixture();
  return {
    hatch: f.vehicles.find((v) => v.id === 'veh-hatch'),
    wagon: f.vehicles.find((v) => v.id === 'veh-wagon'),
    entries: f.entries,
    reminders: f.reminders,
  };
};
const NOW = new Date('2025-07-01T12:00:00+03:00');

test('no forecast for a sold vehicle', () => {
  const { wagon, entries } = setup();
  assert.equal(forecastCosts({ vehicle: wagon, entries, now: NOW }), null);
});

test('needs at least 6 months of history', () => {
  const { hatch, entries } = setup();
  const r = forecastCosts({ vehicle: hatch, entries, now: new Date('2024-05-01T00:00:00Z') });
  assert.equal(r.insufficient, true);
});

test('six monthly bands, low <= high, fuel in every month', () => {
  const { hatch, entries, reminders } = setup();
  const r = forecastCosts({ vehicle: hatch, entries, reminders, now: NOW });
  assert.equal(r.months.length, 6);
  assert.equal(r.months[0].key, '2025-08');
  assert.equal(r.months[5].key, '2026-01');
  for (const m of r.months) {
    assert.ok(m.low <= m.high);
    assert.ok(m.parts.some((p) => p.kind === 'fuel'));
  }
  assert.ok(r.low > 0 && r.high > r.low);
  assert.ok(Math.abs(r.low - r.months.reduce((s, m) => s + m.low, 0)) < 1e-6);
});

test('yearly costs repeat a year after their date', () => {
  const { hatch, entries } = setup();
  const ins = entries.filter((e) => e.vehicleId === 'veh-hatch' && e.category === 'insurance');
  const last = ins.sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
  const d = new Date(last.date);
  d.setMonth(d.getMonth() + 12);
  // Forecast from a month before the anniversary so it lands in the horizon.
  const now = new Date(d);
  now.setMonth(now.getMonth() - 2);
  const r = forecastCosts({ vehicle: hatch, entries, now });
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const m = r.months.find((x) => x.key === key);
  assert.ok(m, `month ${key} in horizon`);
  const part = m.parts.find((p) => p.kind === 'recurring' && p.label === 'Insurance');
  assert.ok(part);
  assert.equal(part.low, last.amount);
});

test('a reminder already covered by a yearly cost is not counted twice', () => {
  const { hatch, entries, reminders } = setup();
  const r = forecastCosts({ vehicle: hatch, entries, reminders, now: NOW });
  const parts = r.months.flatMap((m) => m.parts);
  assert.ok(parts.some((p) => p.kind === 'recurring' && p.label === 'Insurance'));
  assert.ok(!parts.some((p) => p.kind === 'reminder' && p.label === 'Insurance'));
  // The oil-service reminder has no yearly counterpart, so it is counted.
  assert.ok(parts.some((p) => p.kind === 'reminder' && p.label === 'Oil service'));
});

test('km per month from odometer readings', () => {
  const e = [
    { date: '2025-01-01T00:00:00Z', odometer: 10000 },
    { date: '2025-07-02T00:00:00Z', odometer: 16000 },
  ];
  const v = kmPerMonth(e, new Date('2024-12-01T00:00:00Z'), new Date('2025-08-01T00:00:00Z'));
  assert.ok(v > 990 && v < 1010);
});

test('no forecast without entries in the last 12 months', () => {
  const { hatch, entries } = setup();
  const r = forecastCosts({ vehicle: hatch, entries, now: new Date('2027-01-01T00:00:00Z') });
  assert.equal(r.insufficient, true);
});
