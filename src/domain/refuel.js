// Refuel form helpers: liters, unit price and total, any two fill in the third.
import { parseDecimal, toInputNumber } from './format.js';

export const REFUEL_FIELDS = ['liters', 'unitPrice', 'total'];
const DECIMALS = { liters: 2, unitPrice: 3, total: 2 };

/** Most recently edited first, unique, max two. */
export function touch(order, field) {
  return [field, ...order.filter((f) => f !== field)].slice(0, 2);
}

/**
 * Given input strings and the two most recently edited fields, computes the
 * third field. Returns the input unchanged when the two are not both valid.
 */
export function fillThird(values, order) {
  if (order.length < 2) return values;
  const [a, b] = order;
  const target = REFUEL_FIELDS.find((f) => f !== a && f !== b);
  const n = Object.fromEntries(REFUEL_FIELDS.map((f) => [f, parseDecimal(values[f])]));
  if (n[a] == null || n[b] == null) return values;
  let v = null;
  if (target === 'total') v = n.liters * n.unitPrice;
  else if (target === 'liters') v = n.unitPrice > 0 ? n.total / n.unitPrice : null;
  else v = n.liters > 0 ? n.total / n.liters : null;
  if (v == null || !Number.isFinite(v)) return values;
  return { ...values, [target]: toInputNumber(v, DECIMALS[target]) };
}

/** Recent brand+place pairs from refuels, newest first, unique. */
export function recentStations(entries, limit = 4) {
  const seen = new Set();
  const out = [];
  const list = entries.filter((e) => e.type === 'refuel' && (e.brand || e.place));
  list.sort((x, y) => Date.parse(y.date) - Date.parse(x.date));
  for (const e of list) {
    const key = `${e.brand || ''}|${e.place || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ brand: e.brand || null, place: e.place || null });
    if (out.length >= limit) break;
  }
  return out;
}

/** Distinct places, newest first, optionally limited to one type or brand. */
export function recentPlaces(entries, { type, brand } = {}) {
  const list = entries.filter((e) => e.place && (!type || e.type === type) && (!brand || e.brand === brand));
  list.sort((x, y) => Date.parse(y.date) - Date.parse(x.date));
  return [...new Set(list.map((e) => e.place))];
}

/** Price per liter of the newest refuel at this brand and place, or null. */
export function lastUnitPrice(entries, { brand, place }) {
  let best = null;
  for (const e of entries) {
    if (e.type !== 'refuel' || e.unitPrice == null) continue;
    if ((e.brand || null) !== (brand || null) || (e.place || '') !== (place || '')) continue;
    if (!best || Date.parse(e.date) > Date.parse(best.date)) best = e;
  }
  return best ? best.unitPrice : null;
}
