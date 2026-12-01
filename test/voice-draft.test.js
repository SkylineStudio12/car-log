import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDraft, applyDraft, setDraft, takeDraft } from '../src/voice/draft.js';

const blank = () => ({
  date: '2026-12-01T10:00',
  odometer: '254000',
  odometerEstimated: false,
  money: { amount: '', currency: 'RON', rateToRon: '' },
  category: '',
  brand: null,
  place: '',
  notes: '',
  liters: '',
  unitPrice: '',
  isFull: true,
  missedPrevious: false,
});

const draft = (o) =>
  normalizeDraft({
    type: 'refuel',
    date: null,
    odometer: null,
    liters: null,
    unitPrice: null,
    total: null,
    currency: null,
    isFull: null,
    brand: null,
    place: null,
    category: null,
    notes: null,
    ...o,
  });

test('normalizeDraft drops invalid values and rejects unknown types', () => {
  assert.equal(normalizeDraft({ type: 'fuel' }), null);
  assert.equal(normalizeDraft(null), null);
  const d = draft({ liters: -3, brand: 'Shell', currency: 'XYZ', date: 'yesterday', odometer: 254300.4, place: '  ' });
  assert.equal(d.liters, null);
  assert.equal(d.brand, null);
  assert.equal(d.currency, null);
  assert.equal(d.date, null);
  assert.equal(d.odometer, 254300);
  assert.equal(d.place, null);
});

test('refuel with liters and price computes the total', () => {
  const { form, order } = applyDraft(blank(), draft({ liters: 45, unitPrice: 7.45, brand: 'Petrom', odometer: 254300 }));
  assert.equal(form.liters, '45');
  assert.equal(form.unitPrice, '7,45');
  assert.equal(form.money.amount, '335,25');
  assert.equal(form.brand, 'Petrom');
  assert.equal(form.odometer, '254300');
  assert.deepEqual(order, ['unitPrice', 'liters']);
});

test('refuel with liters and total computes the price', () => {
  const { form } = applyDraft(blank(), draft({ liters: 40, total: 300, isFull: false }));
  assert.equal(form.unitPrice, '7,5');
  assert.equal(form.isFull, false);
});

test('all three spoken values are kept as said', () => {
  const { form } = applyDraft(blank(), draft({ liters: 45, unitPrice: 7.45, total: 335 }));
  assert.equal(form.money.amount, '335');
});

test('cost fills category and amount; date from the draft', () => {
  const d = normalizeDraft({ ...draft({}), type: 'cost', category: 'insurance', total: 2310.74, date: '2026-11-30T09:15' });
  const { form } = applyDraft(blank(), d);
  assert.equal(form.category, 'insurance');
  assert.equal(form.money.amount, '2310,74');
  assert.equal(form.date, '2026-11-30T09:15');
});

test('the hand-off is taken once, and only by the matching type', () => {
  setDraft(draft({ liters: 10 }), 'zece litri');
  assert.equal(takeDraft('cost'), null);
  assert.equal(takeDraft('refuel').transcript, 'zece litri');
  assert.equal(takeDraft('refuel'), null);
});
