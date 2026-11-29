import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillThird, touch, recentStations, recentPlaces } from '../src/domain/refuel.js';

test('liters + unit price -> total', () => {
  assert.equal(fillThird({ liters: '50', unitPrice: '7,25', total: '' }, ['unitPrice', 'liters']).total, '362,5');
});

test('total + unit price -> liters', () => {
  assert.equal(fillThird({ liters: '', unitPrice: '5,88', total: '313,11' }, ['total', 'unitPrice']).liters, '53,25');
});

test('liters + total -> unit price', () => {
  assert.equal(fillThird({ liters: '53,25', unitPrice: '', total: '313,11' }, ['liters', 'total']).unitPrice, '5,88');
});

test('the two most recent edits win, the older one is recomputed', () => {
  let order = [];
  order = touch(order, 'liters');
  order = touch(order, 'unitPrice');
  order = touch(order, 'total');
  assert.deepEqual(order, ['total', 'unitPrice']);
  const v = fillThird({ liters: '10', unitPrice: '7', total: '140' }, order);
  assert.equal(v.liters, '20');
});

test('does nothing with fewer than two valid fields', () => {
  const v = { liters: '50', unitPrice: '', total: '' };
  assert.equal(fillThird(v, ['liters']), v);
  assert.equal(fillThird(v, ['liters', 'unitPrice']), v);
  assert.equal(fillThird({ liters: '', unitPrice: '0', total: '100' }, ['total', 'unitPrice']).liters, '');
});

test('recent stations and places, newest first and unique', () => {
  const e = [
    { type: 'refuel', date: '2024-01-01T00:00:00Z', brand: 'Petrom', place: 'A' },
    { type: 'refuel', date: '2024-02-01T00:00:00Z', brand: 'Lukoil', place: 'B' },
    { type: 'refuel', date: '2024-03-01T00:00:00Z', brand: 'Petrom', place: 'A' },
    { type: 'service', date: '2024-04-01T00:00:00Z', place: 'Service' },
  ];
  assert.deepEqual(recentStations(e), [
    { brand: 'Petrom', place: 'A' },
    { brand: 'Lukoil', place: 'B' },
  ]);
  assert.deepEqual(recentPlaces(e, { type: 'refuel' }), ['A', 'B']);
  assert.deepEqual(recentPlaces(e, { brand: 'Lukoil' }), ['B']);
});

import { lastUnitPrice } from '../src/domain/refuel.js';

test('last price per liter at the same brand and place', () => {
  const e = [
    { type: 'refuel', brand: 'Petrom', place: 'Centru', unitPrice: 7.1, date: '2026-01-01T10:00:00+02:00' },
    { type: 'refuel', brand: 'Petrom', place: 'Centru', unitPrice: 7.4, date: '2026-03-01T10:00:00+02:00' },
    { type: 'refuel', brand: 'OMV', place: 'Centru', unitPrice: 9, date: '2026-04-01T10:00:00+03:00' },
  ];
  assert.equal(lastUnitPrice(e, { brand: 'Petrom', place: 'Centru' }), 7.4);
  assert.equal(lastUnitPrice(e, { brand: 'MOL', place: null }), null);
});
