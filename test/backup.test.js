import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, validateBackup, summarize, backupFileName } from '../src/db/backup.js';
import { fixture } from './helpers.js';

test('fixture validates and round-trips through buildBackup', () => {
  const f = fixture();
  const v = validateBackup(f);
  assert.equal(v.ok, true, v.errors.join('\n'));
  const again = validateBackup(JSON.parse(JSON.stringify(buildBackup(v.data))));
  assert.equal(again.ok, true);
  assert.deepEqual(again.data, v.data);
});

test('buildBackup has the documented top-level shape', () => {
  const b = buildBackup({ vehicles: [], entries: [], reminders: [], settings: {} }, new Date('2026-11-28T07:00:00Z'));
  assert.deepEqual(Object.keys(b), [
    'schemaVersion',
    'exportedAt',
    'vehicles',
    'entries',
    'reminders',
    'storage',
    'settings',
  ]);
  assert.equal(b.schemaVersion, 2);
  assert.deepEqual(b.storage, []);
  assert.equal(b.exportedAt, '2026-11-28T09:00:00+02:00');
  assert.deepEqual(b.settings, { baseCurrency: 'RON', lastBackupAt: null, avatar: null });
  assert.equal(backupFileName(new Date('2026-11-28T07:00:00Z')), 'car-log-backup-2026-11-28.json');
});

test('rejects wrong or missing schemaVersion', () => {
  assert.equal(validateBackup({ ...fixture(), schemaVersion: 3 }).ok, false);
  assert.match(validateBackup({ ...fixture(), schemaVersion: 3 }).errors[0], /newer version/);
  // v1 (no storage) and v2 both import.
  assert.equal(validateBackup({ ...fixture(), schemaVersion: 1 }).ok, true);
  assert.equal(validateBackup({ ...fixture(), schemaVersion: 2, storage: [] }).ok, true);
  assert.equal(validateBackup({ vehicles: [], entries: [], reminders: [] }).ok, false);
  assert.equal(validateBackup(null).ok, false);
  assert.equal(validateBackup([]).ok, false);
});

test('rejects broken structure', () => {
  const f = fixture();
  assert.equal(validateBackup({ ...f, entries: 'x' }).ok, false);
  const badEntry = { ...f, entries: [...f.entries, { ...f.entries[0], id: 'zz', vehicleId: 'nope' }] };
  assert.match(validateBackup(badEntry).errors.join(), /unknown vehicle/);
  const dup = { ...f, entries: [...f.entries, f.entries[0]] };
  assert.match(validateBackup(dup).errors.join(), /duplicate id/);
  const badCat = { ...f, entries: [{ ...f.entries[0], type: 'service', category: 'insurance' }] };
  assert.match(validateBackup(badCat).errors.join(), /category/);
  const badType = { ...f, entries: [{ ...f.entries[0], type: 'trip' }] };
  assert.equal(validateBackup(badType).ok, false);
});

test('odometer 0 becomes null with a warning', () => {
  const f = fixture();
  const e = { ...f.entries[0], odometer: 0 };
  const v = validateBackup({ ...f, entries: [e] });
  assert.equal(v.ok, true);
  assert.equal(v.data.entries[0].odometer, null);
  assert.match(v.warnings.join(), /odometer 0/);
});

test('summary counts entries per type and the date range', () => {
  const s = summarize(validateBackup(fixture()).data);
  assert.equal(s.vehicles.length, 2);
  assert.equal(s.entries, 73);
  assert.equal(s.byType.odometer, 1);
  assert.equal(s.byType.note, 1);
  assert.equal(s.from, '2022-01-11T10:00:00+02:00');
  assert.equal(s.byType.refuel + s.byType.service + s.byType.expense + s.byType.odometer + s.byType.note, 73);
});

test('settings.avatar must be a data URL when present', () => {
  const f = fixture();
  assert.equal(validateBackup({ ...f, settings: { ...f.settings, avatar: 'data:image/jpeg;base64,AAAA' } }).ok, true);
  assert.equal(validateBackup({ ...f, settings: { ...f.settings, avatar: 'https://example.com/a.jpg' } }).ok, false);
});

test('worth today is kept by a backup and checked', () => {
  const f = fixture();
  f.vehicles[0].valueToday = { price: 9000, currency: 'EUR', rateToRon: 5, date: '2026-01-01T00:00:00+02:00' };
  const ok = validateBackup(f);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.data.vehicles[0].valueToday, f.vehicles[0].valueToday);
  f.vehicles[0].valueToday = { price: 'a lot' };
  assert.equal(validateBackup(f).ok, false);
});
