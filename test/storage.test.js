import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storageDeltas, applyDeltas, available, isUsedUp, sortStorage } from '../src/domain/storage.js';
import { validateBackup } from '../src/db/backup.js';
import { fixture } from './helpers.js';

const oil = { id: 'oil', name: 'Oil 5W-30', quantity: 7, unit: 'L' };
const filter = { id: 'flt', name: 'Oil filter', quantity: 2, unit: 'pcs' };

test('a new entry takes its quantities off the shelf', () => {
  const d = storageDeltas(null, [{ itemId: 'oil', quantity: 4.5 }, { itemId: 'flt', quantity: 1 }]);
  assert.deepEqual(d, { oil: -4.5, flt: -1 });
  const after = applyDeltas([oil, filter], d);
  assert.equal(after.find((i) => i.id === 'oil').quantity, 2.5);
  assert.equal(after.find((i) => i.id === 'flt').quantity, 1);
});

test('editing moves only the difference; deleting puts it all back', () => {
  const before = [{ itemId: 'oil', quantity: 4.5 }];
  assert.deepEqual(storageDeltas(before, [{ itemId: 'oil', quantity: 5 }]), { oil: -0.5 });
  assert.deepEqual(storageDeltas(before, [{ itemId: 'flt', quantity: 1 }]), { oil: 4.5, flt: -1 });
  assert.deepEqual(storageDeltas(before, []), { oil: 4.5 });
  assert.deepEqual(storageDeltas(before, before), {});
});

test('available counts what the entry already holds', () => {
  assert.equal(available({ ...oil, quantity: 2.5 }, [{ itemId: 'oil', quantity: 4.5 }]), 7);
  assert.equal(available(oil, null), 7);
});

test('used up items sort after the shelf', () => {
  const empty = { id: 'pad', name: 'Brake pads', quantity: 0, unit: 'set' };
  assert.equal(isUsedUp(empty), true);
  assert.deepEqual(
    sortStorage([empty, oil, filter]).map((i) => i.id),
    ['oil', 'flt', 'pad'],
  );
});

test('backup validates storage and usedFromStorage', () => {
  const f = fixture();
  const entry = f.entries.find((e) => e.type === 'service');
  const ok = validateBackup({
    ...f,
    schemaVersion: 2,
    storage: [{ ...oil }],
    entries: f.entries.map((e) => (e === entry ? { ...e, usedFromStorage: [{ itemId: 'oil', quantity: 4 }] } : e)),
  });
  assert.equal(ok.ok, true, ok.errors.join('; '));
  assert.equal(ok.data.storage[0].unit, 'L');
  assert.deepEqual(ok.data.entries.find((e) => e.id === entry.id).usedFromStorage, [{ itemId: 'oil', quantity: 4 }]);

  const bad = validateBackup({
    ...f,
    schemaVersion: 2,
    storage: [{ ...oil, unit: 'kg' }],
    entries: f.entries.map((e) => (e === entry ? { ...e, usedFromStorage: [{ itemId: 'nope', quantity: 1 }] } : e)),
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((m) => /unit/.test(m)));
  assert.ok(bad.errors.some((m) => /unknown item/.test(m)));
});
