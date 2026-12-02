// Thin data layer over IndexedDB (via idb). The whole dataset is small
// (hundreds of entries), so the app loads everything into memory and writes
// through these helpers.
import { openDB } from 'idb';
import { DB_NAME, DB_VERSION, DEFAULT_SETTINGS, SETTINGS_KEY, upgrade } from './schema.js';
import { storageDeltas } from '../domain/storage.js';

let dbp = null;
export function db() {
  if (!dbp) dbp = openDB(DB_NAME, DB_VERSION, { upgrade });
  return dbp;
}

export async function loadAll() {
  const d = await db();
  const [vehicles, entries, reminders, storage, settings] = await Promise.all([
    d.getAll('vehicles'),
    d.getAll('entries'),
    d.getAll('reminders'),
    d.getAll('storage'),
    d.get('meta', SETTINGS_KEY),
  ]);
  return { vehicles, entries, reminders, storage, settings: { ...DEFAULT_SETTINGS, ...(settings || {}) } };
}

export const putVehicle = async (v) => (await db()).put('vehicles', v);
/**
 * Saves an entry and moves storage quantities by what changed in its
 * usedFromStorage, in one transaction (the stored entry is the 'before').
 */
export async function putEntry(e) {
  const d = await db();
  const tx = d.transaction(['entries', 'storage'], 'readwrite');
  const before = await tx.objectStore('entries').get(e.id);
  await shiftStorage(tx, storageDeltas(before?.usedFromStorage, e.usedFromStorage));
  tx.objectStore('entries').put(e);
  await tx.done;
}

/** Deletes an entry and puts back on the shelf what it had used. */
export async function deleteEntry(id) {
  const d = await db();
  const tx = d.transaction(['entries', 'storage'], 'readwrite');
  const before = await tx.objectStore('entries').get(id);
  await shiftStorage(tx, storageDeltas(before?.usedFromStorage, []));
  tx.objectStore('entries').delete(id);
  await tx.done;
}

async function shiftStorage(tx, deltas) {
  const store = tx.objectStore('storage');
  for (const [id, delta] of Object.entries(deltas)) {
    const item = await store.get(id);
    if (!item) continue;
    store.put({ ...item, quantity: Math.round(((item.quantity || 0) + delta) * 1000) / 1000 });
  }
}

export const putStorageItem = async (it) => (await db()).put('storage', it);
/** Deletes a storage item and drops it from the entries that used it. */
export async function deleteStorageItem(id) {
  const d = await db();
  const tx = d.transaction(['entries', 'storage'], 'readwrite');
  const entries = await tx.objectStore('entries').getAll();
  for (const e of entries) {
    if (!(e.usedFromStorage || []).some((u) => u.itemId === id)) continue;
    const rest = e.usedFromStorage.filter((u) => u.itemId !== id);
    const next = { ...e };
    if (rest.length) next.usedFromStorage = rest;
    else delete next.usedFromStorage;
    tx.objectStore('entries').put(next);
  }
  tx.objectStore('storage').delete(id);
  await tx.done;
}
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
export async function replaceAll({ vehicles, entries, reminders, storage = [], settings }) {
  const d = await db();
  const tx = d.transaction(['vehicles', 'entries', 'reminders', 'storage', 'meta'], 'readwrite');
  for (const s of ['vehicles', 'entries', 'reminders', 'storage', 'meta']) tx.objectStore(s).clear();
  for (const it of storage) tx.objectStore('storage').put(it);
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
