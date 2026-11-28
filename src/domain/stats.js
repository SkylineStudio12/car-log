// Aggregations for the Stats screen. All amounts in RON; amounts in another
// currency without a rate are skipped (and counted).
import { entryRon } from './money.js';
import { CATEGORY_LABELS } from './enums.js';

export const GROUPS = ['fuel', 'service', 'expense'];
export const GROUP_LABELS = { fuel: 'Combustibil', service: 'Service', expense: 'Cheltuieli' };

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
  if (key === 'fuel') return 'Combustibil';
  const [type, cat] = key.split(':');
  const base = CATEGORY_LABELS[cat] || cat;
  return cat === 'other' ? `${base} (${type === 'service' ? 'service' : 'cheltuieli'})` : base;
}

const groupOf = (e) => (e.type === 'refuel' ? 'fuel' : e.type);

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

/** Totals per category key, largest first: [{ key, label, total, share }]. */
export function categorySplit(entries) {
  const map = new Map();
  let sum = 0;
  for (const e of entries) {
    if (e.amount == null || !GROUPS.includes(groupOf(e))) continue;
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
export function consumptionByYear(segments) {
  const map = new Map();
  for (const s of segments) {
    const k = yearKey(s.endDate);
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
