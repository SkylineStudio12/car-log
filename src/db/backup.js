// Backup file: { schemaVersion, exportedAt, vehicles, entries, reminders, settings }
// See docs/data-model.md. Pure functions; no IndexedDB or DOM here.
import {
  SCHEMA_VERSION,
  ENTRY_TYPES,
  FUEL_TYPES,
  BRANDS,
  VEHICLE_STATUSES,
  ENTRY_SOURCES,
  categoriesFor,
} from '../domain/enums.js';
import { toIsoLocal } from '../domain/format.js';
import { DEFAULT_SETTINGS } from './schema.js';

export function buildBackup({ vehicles, entries, reminders, settings }, now = new Date()) {
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: toIsoLocal(now),
    vehicles,
    entries,
    reminders,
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

  if (!isObj(raw)) return { ok: false, errors: ['Fișierul nu conține un obiect JSON.'], warnings };
  if (raw.schemaVersion !== SCHEMA_VERSION) {
    const msg =
      typeof raw.schemaVersion === 'number' && raw.schemaVersion > SCHEMA_VERSION
        ? `Fișierul e dintr-o versiune mai nouă (schemaVersion ${raw.schemaVersion}). Actualizează aplicația.`
        : `schemaVersion lipsă sau necunoscut (${JSON.stringify(raw.schemaVersion)}), aștept ${SCHEMA_VERSION}.`;
    return { ok: false, errors: [msg], warnings };
  }
  for (const k of ['vehicles', 'entries', 'reminders']) {
    if (!Array.isArray(raw[k])) err(`Lipsește lista „${k}”.`);
  }
  if (raw.settings != null && !isObj(raw.settings)) err('„settings” nu e un obiect.');
  if (errors.length) return { ok: false, errors, warnings };

  // Vehicles
  const vehicleIds = new Set();
  const vehicles = raw.vehicles.map((v, i) => {
    const at = `Mașina #${i + 1}`;
    if (!isObj(v)) return (err(`${at}: nu e un obiect.`), v);
    if (!isStr(v.id)) err(`${at}: id lipsă.`);
    else if (vehicleIds.has(v.id)) err(`${at}: id duplicat „${v.id}”.`);
    else vehicleIds.add(v.id);
    if (!isStr(v.name)) err(`${at}: nume lipsă.`);
    if (v.fuelType != null && !FUEL_TYPES.includes(v.fuelType)) err(`${at}: fuelType necunoscut „${v.fuelType}”.`);
    if (!VEHICLE_STATUSES.includes(v.status)) err(`${at}: status necunoscut „${v.status}”.`);
    for (const k of ['year', 'tankCapacityL']) if (!isNumOrNull(v[k])) err(`${at}: ${k} nu e număr.`);
    for (const part of ['purchase', 'sale']) {
      const p = v[part];
      if (p == null) continue;
      if (!isObj(p)) {
        err(`${at}: ${part} nu e un obiect.`);
        continue;
      }
      if (!isDateOrNull(p.date)) err(`${at}: ${part}.date invalid.`);
      for (const k of ['price', 'rateToRon', 'odometer'])
        if (!isNumOrNull(p[k])) err(`${at}: ${part}.${k} nu e număr.`);
      if (p.currency != null && p.currency !== 'RON' && p.price != null && p.rateToRon == null)
        warnings.push(`${v.name || at}: ${part} în ${p.currency} fără curs, nu intră în costuri.`);
    }
    if (v.photo != null && !(typeof v.photo === 'string' && v.photo.startsWith('data:image/')))
      err(`${at}: photo trebuie să fie data URL.`);
    return {
      ...v,
      fuelType: v.fuelType ?? null,
      year: v.year ?? null,
      tankCapacityL: v.tankCapacityL ?? null,
      purchase: v.purchase ?? null,
      sale: v.sale ?? null,
    };
  });

  // Entries
  const entryIds = new Set();
  let zeroOdo = 0;
  let unconverted = 0;
  const entries = raw.entries.map((e, i) => {
    const at = `Înregistrarea #${i + 1}`;
    if (!isObj(e)) return (err(`${at}: nu e un obiect.`), e);
    if (!isStr(e.id)) err(`${at}: id lipsă.`);
    else if (entryIds.has(e.id)) err(`${at}: id duplicat „${e.id}”.`);
    else entryIds.add(e.id);
    if (!vehicleIds.has(e.vehicleId)) err(`${at}: mașină inexistentă „${e.vehicleId}”.`);
    if (!ENTRY_TYPES.includes(e.type)) err(`${at}: tip necunoscut „${e.type}”.`);
    if (!isDate(e.date)) err(`${at}: dată invalidă.`);
    for (const k of ['odometer', 'amount', 'rateToRon', 'liters', 'unitPrice'])
      if (!isNumOrNull(e[k])) err(`${at}: ${k} nu e număr.`);
    if (e.category != null && !categoriesFor(e.type).includes(e.category))
      err(`${at}: categorie „${e.category}” invalidă pentru ${e.type}.`);
    if (e.brand != null && (e.type !== 'refuel' || !BRANDS.includes(e.brand)))
      err(`${at}: brand „${e.brand}” invalid.`);
    if (e.source != null && !ENTRY_SOURCES.includes(e.source)) err(`${at}: source „${e.source}” invalid.`);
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
    if (e.type === 'refuel') {
      out.liters = e.liters ?? null;
      out.unitPrice = e.unitPrice ?? null;
      out.isFull = e.isFull !== false;
      out.missedPrevious = !!e.missedPrevious;
    }
    return out;
  });
  if (zeroOdo) warnings.push(`${zeroOdo} înregistrări cu kilometraj 0 vor fi importate cu kilometraj necunoscut.`);
  if (unconverted) warnings.push(`${unconverted} sume în altă monedă fără curs, nu intră în costuri.`);

  // Reminders
  const reminders = raw.reminders.map((r, i) => {
    const at = `Mementoul #${i + 1}`;
    if (!isObj(r)) return (err(`${at}: nu e un obiect.`), r);
    if (!isStr(r.id)) err(`${at}: id lipsă.`);
    if (!vehicleIds.has(r.vehicleId)) err(`${at}: mașină inexistentă „${r.vehicleId}”.`);
    if (!isStr(r.title)) err(`${at}: titlu lipsă.`);
    for (const k of ['intervalKm', 'intervalMonths', 'lastDoneOdometer'])
      if (!isNumOrNull(r[k])) err(`${at}: ${k} nu e număr.`);
    if (!isDateOrNull(r.lastDoneDate)) err(`${at}: lastDoneDate invalid.`);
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
  return { ok: true, errors, warnings, data: { vehicles, entries, reminders, settings } };
}

/** Summary shown before import. */
export function summarize({ vehicles, entries, reminders }) {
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
    from,
    to,
  };
}
