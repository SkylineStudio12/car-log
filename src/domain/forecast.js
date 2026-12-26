// Cost forecast for the next months, as a low-high band per month.
// Pure functions; inputs are one vehicle's entries and reminders.
//
// Model, from the last 12 months before `now`:
// - Fuel: mean monthly fuel spend +/- one standard deviation, scaled by the
//   ratio of recent fuel prices (last 3 months) to the 12-month average.
// - Yearly costs: insurance, tax, ITP, vignette and tire entries repeat one
//   year after their date, at their last amount (high end +10%).
// - Reminders: a reminder due within the horizon adds the last amount paid
//   for its category (+/-10%), unless a yearly cost of that category is
//   already projected. Km-based due dates use the average km per month.
import { entryRon } from './money.js';
import { monthKey, monthRange } from './stats.js';
import { nextDue, withLastDone } from './reminders.js';
import { currentOdometer } from './odometer.js';
import { CATEGORY_LABELS } from './enums.js';

export const MIN_HISTORY_MONTHS = 6;
export const RECURRING = {
  expense: ['insurance', 'tax', 'itp', 'vignette'],
  service: ['tires'],
};
const DAY = 86400000;
const MONTH = 30.44 * DAY;

const isRecurring = (e) => (RECURRING[e.type] || []).includes(e.category);

function addMonthsDate(d, n) {
  const x = new Date(d);
  x.setMonth(x.getMonth() + n);
  return x;
}

function monthKeysAhead(now, n) {
  const first = addMonthsDate(new Date(now.getFullYear(), now.getMonth(), 1), 1);
  const last = addMonthsDate(first, n - 1);
  return monthRange(monthKey(first.toISOString()), monthKey(last.toISOString()));
}

/** Average km per month over the history window, from odometer readings. */
export function kmPerMonth(entries, since, now) {
  const pts = entries
    .filter((e) => e.odometer != null && Date.parse(e.date) >= since.getTime() && Date.parse(e.date) <= now.getTime())
    .map((e) => ({ t: Date.parse(e.date), km: e.odometer }))
    .sort((a, b) => a.t - b.t);
  if (pts.length < 2) return null;
  const months = (pts[pts.length - 1].t - pts[0].t) / MONTH;
  return months > 0.5 ? (pts[pts.length - 1].km - pts[0].km) / months : null;
}

/**
 * @returns {null | { insufficient: true, historyMonths } | {
 *   months: [{ key, low, high, parts: [{ label, low, high, kind, category?, date? }] }],
 *   low, high, basis }}
 * null for a sold vehicle (no future to forecast).
 */
export function forecastCosts({ vehicle, entries, reminders = [], now = new Date(), months = 6 }) {
  if (vehicle.status === 'sold') return null;
  const own = entries.filter((e) => e.vehicleId === vehicle.id && Date.parse(e.date) <= now.getTime());
  if (!own.length) return { insufficient: true, historyMonths: 0 };
  const first = Math.min(...own.map((e) => Date.parse(e.date)));
  const historyMonths = (now.getTime() - first) / MONTH;
  if (historyMonths < MIN_HISTORY_MONTHS) return { insufficient: true, historyMonths };

  const since = addMonthsDate(now, -12);
  const window = own.filter((e) => Date.parse(e.date) > since.getTime());
  // Nothing logged in a year: there is no recent basis to project from.
  if (!window.length) return { insufficient: true, historyMonths };
  const keys = monthKeysAhead(now, months);
  const out = new Map(keys.map((k) => [k, { key: k, low: 0, high: 0, parts: [] }]));
  const add = (key, part) => {
    const m = out.get(key);
    if (!m) return;
    m.parts.push(part);
    m.low += part.low;
    m.high += part.high;
  };

  // Fuel
  const winMonths = Math.min(12, historyMonths);
  const histKeys = monthRange(
    monthKey(addMonthsDate(now, -Math.round(winMonths) + 1).toISOString()),
    monthKey(now.toISOString()),
  );
  const fuelByMonth = new Map(histKeys.map((k) => [k, 0]));
  for (const e of window) {
    if (e.type !== 'refuel') continue;
    const r = entryRon(e);
    const k = monthKey(e.date);
    if (r != null && fuelByMonth.has(k)) fuelByMonth.set(k, fuelByMonth.get(k) + r);
  }
  // The current month is partial: leave it out of the statistics.
  const nowKey = monthKey(now.toISOString());
  const series = [...fuelByMonth.entries()].filter(([k]) => k !== nowKey).map(([, v]) => v);
  const mean = series.reduce((s, v) => s + v, 0) / (series.length || 1);
  const sd = Math.sqrt(series.reduce((s, v) => s + (v - mean) ** 2, 0) / (series.length || 1));
  const prices = (from) =>
    window
      .filter((e) => e.type === 'refuel' && e.unitPrice != null && Date.parse(e.date) >= from)
      .map((e) => e.unitPrice);
  const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
  const yearPrice = avg(prices(since.getTime()));
  const recentPrice = avg(prices(addMonthsDate(now, -3).getTime()));
  const priceRatio = yearPrice && recentPrice ? recentPrice / yearPrice : 1;
  if (mean > 0) {
    for (const k of keys) {
      add(k, {
        label: 'Fuel',
        kind: 'fuel',
        low: Math.max(0, (mean - sd) * priceRatio),
        high: (mean + sd) * priceRatio,
      });
    }
  }

  // Yearly costs: latest entry per category in the window, repeated a year later.
  const latest = new Map();
  for (const e of window) {
    if (!isRecurring(e) || e.amount == null) continue;
    const id = `${e.type}:${e.category}`;
    if (!latest.has(id) || Date.parse(e.date) > Date.parse(latest.get(id).date)) latest.set(id, e);
  }
  const projectedCats = new Set();
  for (const e of window) {
    if (!isRecurring(e) || e.amount == null) continue;
    const r = entryRon(e);
    if (r == null) continue;
    const next = addMonthsDate(new Date(e.date), 12);
    if (next <= now) continue;
    const k = monthKey(next.toISOString());
    if (!out.has(k)) continue;
    projectedCats.add(e.category);
    const amount = entryRon(latest.get(`${e.type}:${e.category}`)) ?? r;
    add(k, {
      label: CATEGORY_LABELS[e.category],
      category: e.category,
      date: next,
      kind: 'recurring',
      low: amount,
      high: amount * 1.1,
    });
  }

  // Reminders
  const odo = currentOdometer(vehicle, own);
  const kmm = kmPerMonth(own, since, now);
  for (const rem of reminders) {
    if (rem.vehicleId !== vehicle.id || !rem.category || projectedCats.has(rem.category)) continue;
    const due = nextDue(withLastDone(rem, own, now), odo, now);
    let when = due.dueDate;
    if (due.kmLeft != null && kmm) {
      const byKm = new Date(now.getTime() + Math.max(0, due.kmLeft / kmm) * MONTH);
      if (!when || byKm < when) when = byKm;
    }
    if (!when) continue;
    if (when <= now) when = addMonthsDate(new Date(now.getFullYear(), now.getMonth(), 1), 1);
    const k = monthKey(when.toISOString());
    if (!out.has(k)) continue;
    const past = own
      .filter((e) => e.category === rem.category && e.amount != null)
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
    const amount = past ? entryRon(past) : null;
    if (amount == null) continue;
    add(k, {
      label: rem.title,
      category: rem.category,
      date: when,
      kind: 'reminder',
      low: amount * 0.9,
      high: amount * 1.1,
    });
  }

  const list = [...out.values()];
  return {
    months: list,
    low: list.reduce((s, m) => s + m.low, 0),
    high: list.reduce((s, m) => s + m.high, 0),
    basis: { fuelMean: mean, fuelSd: sd, priceRatio, kmPerMonth: kmm },
  };
}
