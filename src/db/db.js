// Thin data layer over IndexedDB (via idb). The whole dataset is small
// (hundreds of entries), so the app loads everything into memory and writes
// through these helpers.
import { openDB } from 'idb';
import { DB_NAME, DB_VERSION, DEFAULT_SETTINGS, SETTINGS_KEY, upgrade } from './schema.js';

let dbp = null;
export function db() {
  if (!dbp) dbp = openDB(DB_NAME, DB_VERSION, { upgrade });
  return dbp;
}

export async function loadAll() {
  const d = await db();
  const [vehicles, entries, reminders, settings] = await Promise.all([
    d.getAll('vehicles'),
    d.getAll('entries'),
    d.getAll('reminders'),
    d.get('meta', SETTINGS_KEY),
  ]);
  return { vehicles, entries, reminders, settings: { ...DEFAULT_SETTINGS, ...(settings || {}) } };
}

export const putVehicle = async (v) => (await db()).put('vehicles', v);
export const putEntry = async (e) => (await db()).put('entries', e);
export const deleteEntry = async (id) => (await db()).delete('entries', id);
export const putReminder = async (r) => (await db()).put('reminders', r);
export const deleteReminder = async (id) => (await db()).delete('reminders', id);

export async function saveSettings(patch) {
  const d = await db();
  const cur = (await d.get('meta', SETTINGS_KEY)) || DEFAULT_SETTINGS;
  const next = { ...DEFAULT_SETTINGS, ...cur, ...patch };
  await d.put('meta', next, SETTINGS_KEY);
  return next;
}

/** Deletes a vehicle with all its entries and reminders, atomically. */
export async function deleteVehicle(id) {
  const d = await db();
  const tx = d.transaction(['vehicles', 'entries', 'reminders'], 'readwrite');
  for (const store of ['entries', 'reminders']) {
    const keys = await tx.objectStore(store).index('vehicleId').getAllKeys(id);
    for (const k of keys) tx.objectStore(store).delete(k);
  }
  tx.objectStore('vehicles').delete(id);
  await tx.done;
}

/** Replaces all data in one transaction. Either everything lands or nothing. */
export async function replaceAll({ vehicles, entries, reminders, settings }) {
  const d = await db();
  const tx = d.transaction(['vehicles', 'entries', 'reminders', 'meta'], 'readwrite');
  for (const s of ['vehicles', 'entries', 'reminders', 'meta']) tx.objectStore(s).clear();
  for (const v of vehicles) tx.objectStore('vehicles').put(v);
  for (const e of entries) tx.objectStore('entries').put(e);
  for (const r of reminders) tx.objectStore('reminders').put(r);
  tx.objectStore('meta').put({ ...DEFAULT_SETTINGS, ...settings }, SETTINGS_KEY);
  await tx.done;
}

/** Asks the browser not to evict our data. Safe to call on every launch. */
export async function requestPersistence() {
  const s = typeof navigator !== 'undefined' && navigator.storage;
  if (!s || !s.persist) return null;
  try {
    if (await s.persisted()) return true;
    return await s.persist();
  } catch {
    return null;
  }
}

export async function isPersisted() {
  const s = typeof navigator !== 'undefined' && navigator.storage;
  if (!s || !s.persisted) return null;
  try {
    return await s.persisted();
  } catch {
    return null;
  }
}
