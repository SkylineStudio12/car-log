import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toForm, fromForm } from '../src/domain/entryForm.js';
import { fixture } from './helpers.js';

test('every fixture entry survives opening and saving its form', () => {
  for (const e of fixture().entries) {
    const { entry, errors } = fromForm(e.type, toForm(e.type, e, null), { original: e, vehicleId: e.vehicleId });
    assert.deepEqual(errors, {}, e.id);
    for (const k of ['id', 'date', 'odometer', 'amount', 'liters', 'unitPrice', 'category', 'isFull', 'source'])
      assert.deepEqual(entry[k] ?? null, e[k] ?? null, `${e.id} ${k}`);
  }
});

test('a new refuel needs liters or a total', () => {
  const f = toForm('refuel', null, 1000);
  assert.ok(fromForm('refuel', f, { vehicleId: 'v' }).errors.liters);
  const ok = fromForm('refuel', { ...f, liters: '42,5' }, { vehicleId: 'v' });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.entry.liters, 42.5);
  assert.equal(ok.entry.odometer, 1000);
});

test('a cost needs a category, a foreign amount needs its rate', () => {
  const f = toForm('cost', null, null);
  assert.ok(fromForm('expense', f, { vehicleId: 'v' }).errors.category);
  const eur = { ...f, category: 'tax', money: { amount: '10', currency: 'EUR', rateToRon: '' } };
  assert.ok(fromForm('expense', eur, { vehicleId: 'v' }).errors.amount);
});
