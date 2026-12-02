// Aggregations for the Stats screen. All amounts in RON; amounts in another
// currency without a rate are skipped (and counted).
import { entryRon } from './money.js';
import { CATEGORY_LABELS } from './enums.js';

export const GROUPS = ['fuel', 'service', 'expense'];
export const GROUP_LABELS = { fuel: 'Fuel', service: 'Service', expense: 'Expenses' };

const pad = (n) => String(n).padStart(2, '0');
export const monthKey = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const yearKey = (iso) => String(new Date(iso).getFullYear());

/** Category key used for the split: 'fuel' for refuels, else the category. */
export function categoryKey(e) {
  if (e.type === 'refuel') return 'fuel';
  return `${e.type}:${e.category || 'other'}`;
}

export function categoryLabel(key) {
  if (key === 'fuel') return 'Fuel';
  const [type, cat] = key.split(':');
  const base = CATEGORY_LABELS[cat] || cat;
  return cat === 'other' ? `${base} (${type === 'service' ? 'service' : 'expenses'})` : base;
}

const groupOf = (e) => (e.type === 'refuel' ? 'fuel' : e.type);

/** True when `iso` falls in [from, to]; a missing bound is open. */
export function inRange(iso, from, to) {
  const t = Date.parse(iso);
  return (from == null || t >= from.getTime()) && (to == null || t <= to.getTime());
}

/**
 * Sums costs by period. Returns [{ key, total, groups: {fuel, service, expense} }]
 * sorted by key, with empty periods filled in between the first and last.
 */
export function costsByPeriod(entries, period = 'month') {
  const keyOf = period === 'year' ? yearKey : monthKey;
  const map = new Map();
  let unconverted = 0;
  for (const e of entries) {
    if (e.amount == null || !GROUPS.includes(groupOf(e))) continue;
    const ron = entryRon(e);
    if (ron == null) {
      unconverted++;
      continue;
    }
    const k = keyOf(e.date);
    if (!map.has(k)) map.set(k, { key: k, total: 0, groups: { fuel: 0, service: 0, expense: 0 } });
    const row = map.get(k);
    row.total += ron;
    row.groups[groupOf(e)] += ron;
  }
  const keys = [...map.keys()].sort();
  if (!keys.length) return { rows: [], unconverted };
  const all =
    period === 'year' ? yearRange(keys[0], keys[keys.length - 1]) : monthRange(keys[0], keys[keys.length - 1]);
  const rows = all.map((k) => map.get(k) || { key: k, total: 0, groups: { fuel: 0, service: 0, expense: 0 } });
  return { rows, unconverted };
}

export function monthRange(from, to) {
  const out = [];
  let [y, m] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${pad(m)}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

function yearRange(from, to) {
  const out = [];
  for (let y = Number(from); y <= Number(to); y++) out.push(String(y));
  return out;
}

/**
 * Totals per category key, largest first: [{ key, label, total, share }].
 * Optional `from`/`to` dates limit it to entries in that range.
 */
export function categorySplit(entries, from, to) {
  const map = new Map();
  let sum = 0;
  for (const e of entries) {
    if (e.amount == null || !GROUPS.includes(groupOf(e))) continue;
    if (!inRange(e.date, from, to)) continue;
    const ron = entryRon(e);
    if (ron == null) continue;
    const k = categoryKey(e);
    map.set(k, (map.get(k) || 0) + ron);
    sum += ron;
  }
  return [...map.entries()]
    .map(([key, total]) => ({ key, label: categoryLabel(key), total, share: sum ? total / sum : 0 }))
    .sort((a, b) => b.total - a.total);
}

/** Consumption per year, from segments grouped by the year they end in. */
export const consumptionByYear = (segments) => consumptionByPeriod(segments, 'year');

/** Consumption per 'year' or 'month', grouped by when each segment ends. */
export function consumptionByPeriod(segments, period = 'year') {
  const keyOf = period === 'month' ? monthKey : yearKey;
  const map = new Map();
  for (const s of segments) {
    const k = keyOf(s.endDate);
    const r = map.get(k) || { key: k, km: 0, liters: 0 };
    r.km += s.km;
    r.liters += s.liters;
    map.set(k, r);
  }
  return [...map.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((r) => ({ ...r, lPer100: (r.liters / r.km) * 100 }));
}

export function fuelTotals(entries) {
  let liters = 0;
  let cost = 0;
  for (const e of entries) {
    if (e.type !== 'refuel') continue;
    if (e.liters != null) liters += e.liters;
    const r = entryRon(e);
    if (r != null) cost += r;
  }
  return { liters, cost };
}

// ---------- Period views (Stats header chart and month columns) ----------

export const PERIODS = [
  { key: '1M', label: '1 month', since: 'last month', months: 1 },
  { key: '3M', label: '3 months', since: 'last 3 months', months: 3 },
  { key: '6M', label: '6 months', since: 'last 6 months', months: 6 },
  { key: '1Y', label: '1 year', since: 'last year', months: 12 },
  { key: 'ALL', label: 'All time', since: 'all time', months: null },
];
export const DEFAULT_PERIOD = '1Y';

/** End of the Stats timeline: the sale for a sold vehicle, otherwise now. */
export function statsEnd(vehicle, entries, now = new Date()) {
  if (vehicle.status === 'sold') {
    const last = Math.max(
      vehicle.sale?.date ? Date.parse(vehicle.sale.date) : -Infinity,
      ...entries.map((e) => Date.parse(e.date)),
    );
    if (Number.isFinite(last)) return new Date(last);
  }
  return now;
}

/**
 * A Stats period is a preset key from PERIODS ('1M' … 'ALL') or one calendar
 * year, { year: 2024 }, picked by tapping a year column under All time.
 */
export const isYearPeriod = (period) => period != null && typeof period === 'object' && Number.isInteger(period.year);

/** Start of a period ending at `end`. 'ALL' starts at the first entry, a year on 1 Jan. */
export function periodStart(period, end, entries) {
  if (isYearPeriod(period)) return new Date(period.year, 0, 1);
  const p = PERIODS.find((x) => x.key === period);
  if (!p || p.months == null) {
    const first = Math.min(...entries.map((e) => Date.parse(e.date)));
    return Number.isFinite(first) ? new Date(first) : new Date(end);
  }
  const d = new Date(end);
  d.setMonth(d.getMonth() - p.months);
  return d;
}

/**
 * The span of a period: { start, end }. `end` is the end of the Stats timeline
 * (see statsEnd); a year ends on 31 Dec, or at `end` when that comes first.
 */
export function periodRange(period, end, entries) {
  const start = periodStart(period, end, entries);
  if (!isYearPeriod(period)) return { start, end };
  const yearEnd = new Date(period.year, 11, 31, 23, 59, 59, 999);
  return { start, end: yearEnd < end ? yearEnd : end };
}

/**
 * Years a vehicle has Stats for: from the year of its first entry to the year
 * of `end`. { first, last } as numbers; both the year of `end` with no entries.
 */
export function yearSpan(entries, end) {
  const last = end.getFullYear();
  const first = periodStart('ALL', end, entries).getFullYear();
  return { first: Math.min(first, last), last };
}

/** "last 3 months", "all time", or the year: for "Running costs · …". */
export function periodSince(period) {
  if (isYearPeriod(period)) return String(period.year);
  return (PERIODS.find((x) => x.key === period) || PERIODS.find((x) => x.key === DEFAULT_PERIOD)).since;
}

/**
 * Running costs added up over [start, end]: [{ t, y }] starting at 0, one
 * point per entry with an amount, ending at `end`.
 */
export function cumulativeCost(entries, start, end) {
  const s = start.getTime();
  const e = end.getTime();
  const list = entries
    .filter((x) => x.amount != null)
    .map((x) => ({ t: Date.parse(x.date), ron: entryRon(x) }))
    .filter((x) => x.ron != null && x.t >= s && x.t <= e)
    .sort((a, b) => a.t - b.t);
  const points = [{ t: s, y: 0 }];
  let y = 0;
  for (const x of list) {
    y += x.ron;
    points.push({ t: x.t, y });
  }
  points.push({ t: e, y });
  return { points, total: y, count: list.length };
}

const emptyRow = (key) => ({ key, total: 0, groups: { fuel: 0, service: 0, expense: 0 } });

/** Cost rows for the given month or year keys, in that order; empty ones filled. */
function rowsFor(entries, unit, keys) {
  const byKey = new Map(costsByPeriod(entries, unit).rows.map((r) => [r.key, r]));
  return keys.map((k) => byKey.get(k) || emptyRow(k));
}

/**
 * Totals for the last `n` months ending with the month of `end`. With `from`,
 * months before the month of `from` are left out (so fewer than `n`).
 */
export function lastMonths(entries, end, n = 6, from) {
  const endKey = monthKey(end.toISOString());
  const d = new Date(end);
  d.setDate(1);
  d.setMonth(d.getMonth() - (n - 1));
  let startKey = monthKey(d.toISOString());
  if (from) startKey = [startKey, monthKey(from.toISOString())].sort()[1];
  return rowsFor(entries, 'month', monthRange(startKey, endKey));
}

/** Totals per year, from the year of `from` to the year of `end`. */
export function yearTotals(entries, from, end) {
  return rowsFor(entries, 'year', yearRange(yearKey(from.toISOString()), yearKey(end.toISOString())));
}

/**
 * Totals for the 12 months of `year`. Months after `end` (the future, or after
 * a sale) are marked `after: true`.
 */
export function monthsOfYear(entries, year, end) {
  const endKey = end ? monthKey(end.toISOString()) : null;
  return rowsFor(entries, 'month', monthRange(`${year}-01`, `${year}-12`)).map((r) =>
    endKey && r.key > endKey ? { ...r, after: true } : r,
  );
}

/** Centered moving average of { t, y } points (window in points, odd). */
export function movingAverage(points, window = 5) {
  const half = Math.floor(window / 2);
  return points.map((p, i) => {
    const from = Math.max(0, i - half);
    const to = Math.min(points.length - 1, i + half);
    let sum = 0;
    for (let k = from; k <= to; k++) sum += points[k].y;
    return { t: p.t, y: sum / (to - from + 1) };
  });
}
