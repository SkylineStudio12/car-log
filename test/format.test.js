import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatNumber,
  formatMoney,
  formatKm,
  formatDate,
  formatConsumption,
  parseDecimal,
  toIsoLocal,
  toInputNumber,
} from '../src/domain/format.js';

test('number formatting: comma decimals, dot grouping', () => {
  assert.equal(formatNumber(1234.5, 2, 0), '1.234,5');
  assert.equal(formatMoney(1234.5), '1.234,50\u00a0RON');
  assert.equal(formatMoney(8500, 'EUR'), '8.500,00\u00a0EUR');
  assert.equal(formatKm(146773), '146.773\u00a0km');
  assert.equal(formatConsumption(6.806), '6,81\u00a0L/100\u00a0km');
  assert.equal(formatNumber(null), '–');
});

test('dates are dd.mm.yyyy in local time', () => {
  assert.equal(formatDate('2021-04-28T16:15:00+03:00'), '28.04.2021');
  assert.equal(formatDate(null), '–');
});

test('parseDecimal accepts comma and dot decimals', () => {
  assert.equal(parseDecimal('53,25'), 53.25);
  assert.equal(parseDecimal('5.89'), 5.89);
  assert.equal(parseDecimal('1.234,5'), 1234.5);
  assert.equal(parseDecimal(' 146773 '), 146773);
  assert.equal(parseDecimal(''), null);
  assert.equal(parseDecimal('abc'), null);
});

test('toInputNumber uses a comma', () => {
  assert.equal(toInputNumber(5.4899), '5,49');
  assert.equal(toInputNumber(5.4899, 4), '5,4899');
  assert.equal(toInputNumber(null), '');
});

test('toIsoLocal keeps the local offset', () => {
  const iso = toIsoLocal(new Date('2026-11-28T07:30:00Z'));
  assert.equal(iso, '2026-11-28T09:30:00+02:00'); // TZ=Europe/Bucharest in npm test
  assert.equal(toIsoLocal(new Date('2026-07-01T07:30:00Z')), '2026-07-01T10:30:00+03:00');
});
