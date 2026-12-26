// Reminder due computation (docs/data-model.md): next due date and km are
// computed from the last time it was done plus the interval. Never stored.
// "Last done" is the later of what the reminder stores and the newest
// service/expense entry of the same category, so logging the job updates it.
import { lastOdometerBefore } from './odometer.js';

export const SOON_DAYS = 30;
export const SOON_KM = 1000;
const DAY = 86400000;

/** Adds calendar months, clamping to the last day of the target month. */
export function addMonths(iso, months) {
  const d = new Date(iso);
  const day = d.getDate();
  const t = new Date(d.getTime());
  t.setDate(1);
  t.setMonth(t.getMonth() + months);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(day, last));
  return t;
}

/**
 * @returns {{ dueDate: Date|null, dueKm: number|null, daysLeft: number|null,
 *   kmLeft: number|null, status: 'overdue'|'soon'|'ok'|'unknown' }}
 */
export function nextDue(r, currentOdometer, now = new Date()) {
  const dueDate = r.intervalMonths && r.lastDoneDate ? addMonths(r.lastDoneDate, r.intervalMonths) : null;
  const dueKm = r.intervalKm && r.lastDoneOdometer != null ? r.lastDoneOdometer + r.intervalKm : null;
  const daysLeft = dueDate ? Math.ceil((dueDate.getTime() - now.getTime()) / DAY) : null;
  const kmLeft = dueKm != null && currentOdometer != null ? dueKm - currentOdometer : null;
  let status = 'unknown';
  if (daysLeft != null || kmLeft != null) {
    if ((daysLeft != null && daysLeft < 0) || (kmLeft != null && kmLeft < 0)) status = 'overdue';
    else if ((daysLeft != null && daysLeft <= SOON_DAYS) || (kmLeft != null && kmLeft <= SOON_KM)) status = 'soon';
    else status = 'ok';
  }
  return { dueDate, dueKm, daysLeft, kmLeft, status };
}

const RANK = { overdue: 0, soon: 1, ok: 2, unknown: 3 };

/** Most urgent first. Within a status, the nearer of days and km (scaled). */
export function sortByUrgency(items) {
  const score = (d) =>
    Math.min(d.daysLeft != null ? d.daysLeft / SOON_DAYS : Infinity, d.kmLeft != null ? d.kmLeft / SOON_KM : Infinity);
  return items.slice().sort((a, b) => RANK[a.due.status] - RANK[b.due.status] || score(a.due) - score(b.due));
}

/** Usual intervals per category, offered when a reminder is created. */
export const REMINDER_DEFAULTS = {
  'oil-service': { intervalKm: 15000, intervalMonths: 12 },
  itp: { intervalMonths: 24 },
  insurance: { intervalMonths: 12 },
  vignette: { intervalMonths: 12 },
  tax: { intervalMonths: 12 },
  tires: { intervalMonths: 6 },
  brakes: { intervalKm: 40000 },
};

/**
 * The reminder with lastDoneDate/lastDoneOdometer taken from the newest
 * matching entry when that is more recent than the stored values. Adds
 * lastDoneFrom: 'entry' (with lastDoneEntryId) or 'manual'.
 */
export function withLastDone(r, entries, now = new Date()) {
  let latest = null;
  if (r.category) {
    for (const e of entries) {
      if (e.vehicleId !== r.vehicleId || e.category !== r.category) continue;
      if (e.type !== 'service' && e.type !== 'expense') continue;
      if (Date.parse(e.date) > now.getTime()) continue;
      if (!latest || Date.parse(e.date) > Date.parse(latest.date)) latest = e;
    }
  }
  if (!latest || (r.lastDoneDate && Date.parse(r.lastDoneDate) >= Date.parse(latest.date))) {
    return { ...r, lastDoneFrom: 'manual' };
  }
  const own = entries.filter((e) => e.vehicleId === r.vehicleId);
  const odometer = latest.odometer ?? lastOdometerBefore(own, latest.date);
  return {
    ...r,
    lastDoneDate: latest.date,
    lastDoneOdometer: odometer ?? r.lastDoneOdometer ?? null,
    lastDoneFrom: 'entry',
    lastDoneEntryId: latest.id,
  };
}

/**
 * The measure to show: km or time, whichever is further used up. Returns
 * { kind, used, interval, unit } plus the other measure's due text, if any.
 */
export function gauge(r) {
  const d = r.due;
  const km =
    r.intervalKm && d.kmLeft != null ? { kind: 'km', used: r.intervalKm - d.kmLeft, interval: r.intervalKm } : null;
  let time = null;
  if (d.dueDate && r.lastDoneDate) {
    const span = Math.round((d.dueDate.getTime() - Date.parse(r.lastDoneDate)) / DAY);
    if (span > 0) time = { kind: 'time', used: span - d.daysLeft, interval: span, months: r.intervalMonths };
  }
  const frac = (g) => (g ? g.used / g.interval : -Infinity);
  const main = frac(km) >= frac(time) ? km : time;
  const other = main === km ? time : km;
  return { main, other };
}
