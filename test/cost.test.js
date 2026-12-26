import { test } from 'node:test';
import assert from 'node:assert/strict';
import { costOfOwnership } from '../src/domain/cost.js';
import { toRon } from '../src/domain/money.js';
import { currentOdometer } from '../src/domain/odometer.js';
import { fixture, near } from './helpers.js';

test('toRon converts with the stored rate, null when unknown', () => {
  assert.equal(toRon(100), 100);
  assert.equal(toRon(100, 'RON', null), 100);
  assert.equal(toRon(30, 'EUR', 5), 150);
  assert.equal(toRon(30, 'EUR', null), null);
  assert.equal(toRon(null, 'RON'), null);
});

test('fixture: sold vehicle with EUR sale price', () => {
  const f = fixture();
  const v = f.vehicles.find((x) => x.id === 'veh-wagon');
  const c = costOfOwnership(v, f.entries);
  // refuels 1850 + services 1000 + insurance 1500 + vignette 30 EUR * 5 = 4500
  assert.equal(c.entriesRon, 4500);
  assert.equal(c.purchaseRon, 50000);
  assert.equal(c.saleRon, 40000);
  assert.equal(c.total, 14500);
  assert.equal(c.km, 4000); // sale odometer 104000 - purchase 100000
  assert.ok(near(c.perKm, 3.625));
  assert.equal(c.unconverted, 0);
});

test('active vehicle uses the current odometer and no sale', () => {
  const f = fixture();
  const v = f.vehicles.find((x) => x.id === 'veh-hatch');
  const own = f.entries.filter((e) => e.vehicleId === v.id);
  const c = costOfOwnership(v, f.entries);
  assert.equal(c.saleRon, 0);
  assert.ok(near(c.purchaseRon, 15000 * 4.97));
  assert.equal(c.km, currentOdometer(v, own) - 29800);
});

test('entries with null odometer still count toward cost', () => {
  const v = { id: 'v', status: 'active', purchase: { price: 0, currency: 'RON', odometer: 1000 } };
  const e = [
    { vehicleId: 'v', type: 'refuel', odometer: 1500, amount: 100, currency: 'RON' },
    { vehicleId: 'v', type: 'expense', odometer: null, amount: 400, currency: 'RON' },
  ];
  const c = costOfOwnership(v, e);
  assert.equal(c.total, 500);
  assert.equal(c.perKm, 1);
});

test('foreign amount without a rate is reported, not guessed', () => {
  const v = { id: 'v', status: 'active', purchase: { price: 1000, currency: 'RON', odometer: 0 } };
  const e = [
    { vehicleId: 'v', odometer: 100, amount: 10, currency: 'EUR', rateToRon: null },
    { vehicleId: 'v', odometer: 200, amount: 50, currency: 'RON' },
  ];
  const c = costOfOwnership(v, e);
  assert.equal(c.unconverted, 1);
  assert.equal(c.total, 1050);
});

test('missing purchase odometer gives null cost per km', () => {
  const c = costOfOwnership({ id: 'v', status: 'active', purchase: null }, [
    { vehicleId: 'v', odometer: 10, amount: 5 },
  ]);
  assert.equal(c.km, null);
  assert.equal(c.perKm, null);
});

test('sale details on an active vehicle are ignored', () => {
  const v = {
    id: 'v',
    status: 'active',
    purchase: { price: 10000, currency: 'RON', odometer: 1000 },
    sale: { price: 2000, currency: 'EUR', rateToRon: 5, odometer: 9000 },
  };
  const e = [{ vehicleId: 'v', odometer: 2000, amount: 1000, currency: 'RON' }];
  assert.equal(currentOdometer(v, e), 2000);
  const c = costOfOwnership(v, e);
  assert.equal(c.saleRon, 0);
  assert.equal(c.km, 1000);
  assert.equal(c.perKm, 11);
});

test('worth today replaces the full purchase price while the car is owned', () => {
  const f = fixture();
  const v = { ...f.vehicles.find((x) => x.status === 'active' && x.purchase?.price) };
  const before = costOfOwnership(v, f.entries);
  assert.equal(before.valueRon, null);
  assert.ok(near(before.parts.value, before.purchaseRon));
  v.valueToday = { price: 1000, currency: 'EUR', rateToRon: 5, date: '2026-01-01T00:00:00+02:00' };
  const after = costOfOwnership(v, f.entries);
  assert.ok(near(after.total, before.total - 5000));
  assert.ok(near(after.parts.value, before.purchaseRon - 5000));
});

test('the parts of a kilometer add up to the total', () => {
  const f = fixture();
  for (const v of f.vehicles) {
    const c = costOfOwnership(v, f.entries);
    assert.ok(
      near(
        Object.values(c.parts).reduce((a, b) => a + b, 0),
        c.total,
        1e-6,
      ),
      v.id,
    );
  }
});
