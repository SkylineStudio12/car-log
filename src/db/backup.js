// Backup file: { schemaVersion, exportedAt, vehicles, entries, reminders, storage, settings }
// See docs/data-model.md. Pure functions; no IndexedDB or DOM here.
import {
  SCHEMA_VERSION,
  READABLE_SCHEMA_VERSIONS,
  ENTRY_TYPES,
  FUEL_TYPES,
  BRANDS,
  VEHICLE_STATUSES,
  ENTRY_SOURCES,
  categoriesFor,
} from '../domain/enums.js';
import { toIsoLocal } from '../domain/format.js';
import { DEFAULT_SETTINGS } from './schema.js';
import { STORAGE_UNITS } from '../domain/storage.js';

export function buildBackup({ vehicles, entries, reminders, storage = [], settings }, now = new Date()) {
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: toIsoLocal(now),
    vehicles,
    entries,
    reminders,
    storage,
    settings: { ...DEFAULT_SETTINGS, ...settings },
  };
}

export function backupFileName(now = new Date()) {
  return `car-log-backup-${toIsoLocal(now).slice(0, 10)}.json`;
}

const isObj = (x) => x != null && typeof x === 'object' && !Array.isArray(x);
const isStr = (x) => typeof x === 'string' && x.length > 0;
const isNumOrNull = (x) => x === null || x === undefined || (typeof x === 'number' && Number.isFinite(x));
const isDate = (x) => typeof x === 'string' && !Number.isNaN(Date.parse(x));
const isDateOrNull = (x) => x == null || isDate(x);

/**
 * Validates a parsed backup and returns normalized data.
 * @returns {{ ok: boolean, errors: string[], warnings: string[], data?: object }}
 */
export function validateBackup(raw) {
  const errors = [];
  const warnings = [];
  const err = (m) => {
    if (errors.length < 30) errors.push(m);
  };

  if (!isObj(raw)) return { ok: false, errors: ['The file does not contain a JSON object.'], warnings };
  if (!READABLE_SCHEMA_VERSIONS.includes(raw.schemaVersion)) {
    const msg =
      typeof raw.schemaVersion === 'number' && raw.schemaVersion > SCHEMA_VERSION
        ? `The file is from a newer version (schemaVersion ${raw.schemaVersion}). Update the app.`
        : `Missing or unknown schemaVersion (${JSON.stringify(raw.schemaVersion)}), expected ${READABLE_SCHEMA_VERSIONS.join(' or ')}.`;
    return { ok: false, errors: [msg], warnings };
  }
  for (const k of ['vehicles', 'entries', 'reminders']) {
    if (!Array.isArray(raw[k])) err(`Missing list "${k}".`);
  }
  if (raw.storage != null && !Array.isArray(raw.storage)) err('"storage" is not a list.');
  if (raw.settings != null && !isObj(raw.settings)) err('"settings" is not an object.');
  const avatar = raw.settings && raw.settings.avatar;
  if (avatar != null && !(typeof avatar === 'string' && avatar.startsWith('data:image/')))
    err('settings.avatar must be a data URL.');
  if (errors.length) return { ok: false, errors, warnings };

  // Vehicles
  const vehicleIds = new Set();
  const vehicles = raw.vehicles.map((v, i) => {
    const at = `Vehicle #${i + 1}`;
    if (!isObj(v)) return (err(`${at}: not an object.`), v);
    if (!isStr(v.id)) err(`${at}: missing id.`);
    else if (vehicleIds.has(v.id)) err(`${at}: duplicate id "${v.id}".`);
    else vehicleIds.add(v.id);
    if (!isStr(v.name)) err(`${at}: missing name.`);
    if (v.fuelType != null && !FUEL_TYPES.includes(v.fuelType)) err(`${at}: unknown fuelType "${v.fuelType}".`);
    if (!VEHICLE_STATUSES.includes(v.status)) err(`${at}: unknown status "${v.status}".`);
    for (const k of ['year', 'tankCapacityL']) if (!isNumOrNull(v[k])) err(`${at}: ${k} is not a number.`);
    for (const part of ['purchase', 'sale']) {
      const p = v[part];
      if (p == null) continue;
      if (!isObj(p)) {
        err(`${at}: ${part} is not an object.`);
        continue;
      }
      if (!isDateOrNull(p.date)) err(`${at}: invalid ${part}.date.`);
      for (const k of ['price', 'rateToRon', 'odometer'])
        if (!isNumOrNull(p[k])) err(`${at}: ${part}.${k} is not a number.`);
      if (p.currency != null && p.currency !== 'RON' && p.price != null && p.rateToRon == null)
        warnings.push(`${v.name || at}: ${part} in ${p.currency} has no rate, left out of costs.`);
    }
    if (v.valueToday != null) {
      if (!isObj(v.valueToday)) err(`${at}: valueToday is not an object.`);
      else {
        if (!isDateOrNull(v.valueToday.date)) err(`${at}: invalid valueToday.date.`);
        for (const k of ['price', 'rateToRon'])
          if (!isNumOrNull(v.valueToday[k])) err(`${at}: valueToday.${k} is not a number.`);
      }
    }
    if (v.photo != null && !(typeof v.photo === 'string' && v.photo.startsWith('data:image/')))
      err(`${at}: photo must be a data URL.`);
    if (v.photoDark != null && !(typeof v.photoDark === 'string' && v.photoDark.startsWith('data:image/')))
      err(`${at}: photoDark must be a data URL.`);
    return {
      ...v,
      fuelType: v.fuelType ?? null,
      year: v.year ?? null,
      tankCapacityL: v.tankCapacityL ?? null,
      purchase: v.purchase ?? null,
      sale: v.sale ?? null,
    };
  });

  // Storage (v2; a v1 backup has none)
  const storageIds = new Set();
  const storage = (raw.storage || []).map((it, i) => {
    const at = `Storage item #${i + 1}`;
    if (!isObj(it)) return (err(`${at}: not an object.`), it);
    if (!isStr(it.id)) err(`${at}: missing id.`);
    else if (storageIds.has(it.id)) err(`${at}: duplicate id "${it.id}".`);
    else storageIds.add(it.id);
    if (!isStr(it.name)) err(`${at}: missing name.`);
    if (typeof it.quantity !== 'number' || !Number.isFinite(it.quantity)) err(`${at}: quantity is not a number.`);
    if (!STORAGE_UNITS.includes(it.unit)) err(`${at}: unknown unit "${it.unit}".`);
    if (it.vehicleId != null && !vehicleIds.has(it.vehicleId)) err(`${at}: unknown vehicle "${it.vehicleId}".`);
    if (!isNumOrNull(it.price) || !isNumOrNull(it.rateToRon)) err(`${at}: price is not a number.`);
    if (!isDateOrNull(it.purchasedAt)) err(`${at}: invalid purchasedAt.`);
    return {
      id: it.id,
      name: it.name,
      category: it.category ?? null,
      quantity: it.quantity,
      unit: it.unit,
      vehicleId: it.vehicleId ?? null,
      price: it.price ?? null,
      currency: it.currency || 'RON',
      rateToRon: it.rateToRon ?? null,
      purchasedAt: it.purchasedAt ?? null,
      place: it.place ?? null,
      notes: it.notes ?? null,
    };
  });

  // Entries
  const entryIds = new Set();
  let zeroOdo = 0;
  let unconverted = 0;
  const entries = raw.entries.map((e, i) => {
    const at = `Entry #${i + 1}`;
    if (!isObj(e)) return (err(`${at}: not an object.`), e);
    if (!isStr(e.id)) err(`${at}: missing id.`);
    else if (entryIds.has(e.id)) err(`${at}: duplicate id "${e.id}".`);
    else entryIds.add(e.id);
    if (!vehicleIds.has(e.vehicleId)) err(`${at}: unknown vehicle "${e.vehicleId}".`);
    if (!ENTRY_TYPES.includes(e.type)) err(`${at}: unknown type "${e.type}".`);
    if (!isDate(e.date)) err(`${at}: invalid date.`);
    for (const k of ['odometer', 'amount', 'rateToRon', 'liters', 'unitPrice'])
      if (!isNumOrNull(e[k])) err(`${at}: ${k} is not a number.`);
    if (e.category != null && !categoriesFor(e.type).includes(e.category))
      err(`${at}: category "${e.category}" is not valid for ${e.type}.`);
    if (e.brand != null && (e.type !== 'refuel' || !BRANDS.includes(e.brand)))
      err(`${at}: invalid brand "${e.brand}".`);
    if (e.source != null && !ENTRY_SOURCES.includes(e.source)) err(`${at}: invalid source "${e.source}".`);
    const currency = e.currency || 'RON';
    if (currency !== 'RON' && e.amount != null && e.rateToRon == null) unconverted++;
    let odometer = e.odometer ?? null;
    if (odometer === 0) {
      odometer = null;
      zeroOdo++;
    }
    const out = {
      id: e.id,
      vehicleId: e.vehicleId,
      type: e.type,
      date: e.date,
      odometer,
      odometerEstimated: !!e.odometerEstimated,
      amount: e.amount ?? null,
      currency,
      rateToRon: currency === 'RON' ? null : (e.rateToRon ?? null),
      category: e.category ?? null,
      brand: e.type === 'refuel' ? (e.brand ?? null) : null,
      place: e.place ?? null,
      notes: e.notes ?? null,
      source: e.source || 'app',
    };
    if (e.usedFromStorage != null) {
      if (!Array.isArray(e.usedFromStorage)) err(`${at}: usedFromStorage is not a list.`);
      else {
        for (const u of e.usedFromStorage) {
          if (!isObj(u) || !storageIds.has(u.itemId)) err(`${at}: usedFromStorage names an unknown item.`);
          else if (!(typeof u.quantity === 'number' && u.quantity > 0))
            err(`${at}: usedFromStorage quantity is invalid.`);
        }
        if (e.usedFromStorage.length)
          out.usedFromStorage = e.usedFromStorage.map((u) => ({ itemId: u.itemId, quantity: u.quantity }));
      }
    }
    if (e.type === 'refuel') {
      out.liters = e.liters ?? null;
      out.unitPrice = e.unitPrice ?? null;
      out.isFull = e.isFull !== false;
      out.missedPrevious = !!e.missedPrevious;
    }
    return out;
  });
  if (zeroOdo) warnings.push(`${zeroOdo} entries with odometer 0 will be imported with an unknown odometer.`);
  if (unconverted) warnings.push(`${unconverted} amounts in another currency have no rate and are left out of costs.`);

  // Reminders
  const reminders = raw.reminders.map((r, i) => {
    const at = `Reminder #${i + 1}`;
    if (!isObj(r)) return (err(`${at}: not an object.`), r);
    if (!isStr(r.id)) err(`${at}: missing id.`);
    if (!vehicleIds.has(r.vehicleId)) err(`${at}: unknown vehicle "${r.vehicleId}".`);
    if (!isStr(r.title)) err(`${at}: missing title.`);
    for (const k of ['intervalKm', 'intervalMonths', 'lastDoneOdometer'])
      if (!isNumOrNull(r[k])) err(`${at}: ${k} is not a number.`);
    if (!isDateOrNull(r.lastDoneDate)) err(`${at}: invalid lastDoneDate.`);
    return {
      id: r.id,
      vehicleId: r.vehicleId,
      title: r.title,
      category: r.category ?? null,
      intervalKm: r.intervalKm ?? null,
      intervalMonths: r.intervalMonths ?? null,
      lastDoneDate: r.lastDoneDate ?? null,
      lastDoneOdometer: r.lastDoneOdometer ?? null,
    };
  });

  const settings = { ...DEFAULT_SETTINGS, ...(raw.settings || {}), baseCurrency: 'RON' };
  if (errors.length) return { ok: false, errors, warnings };
  return { ok: true, errors, warnings, data: { vehicles, entries, reminders, storage, settings } };
}

/** Summary shown before import. */
export function summarize({ vehicles, entries, reminders, storage = [] }) {
  const byType = Object.fromEntries(ENTRY_TYPES.map((t) => [t, 0]));
  // ISO strings with different offsets do not sort lexically; compare timestamps.
  let from = null;
  let to = null;
  for (const e of entries) {
    byType[e.type] = (byType[e.type] || 0) + 1;
    const t = Date.parse(e.date);
    if (from == null || t < Date.parse(from)) from = e.date;
    if (to == null || t > Date.parse(to)) to = e.date;
  }
  return {
    vehicles: vehicles.map((v) => ({ id: v.id, name: v.name, status: v.status })),
    entries: entries.length,
    byType,
    reminders: reminders.length,
    storage: storage.length,
    from,
    to,
  };
}
