// Storage: parts and consumables bought but not yet fitted (oil, filters,
// pads...). An entry's usedFromStorage [{ itemId, quantity }] takes them off
// the shelf. Pure functions; see docs/data-model.md.

export const STORAGE_UNITS = ['pcs', 'L', 'set'];
export const UNIT_LABELS = { pcs: 'pcs', L: 'L', set: 'set' };

/** Used up: nothing left on the shelf. */
export const isUsedUp = (item) => !(item.quantity > 0);

/** Sum of quantities per itemId from a usedFromStorage list. */
function totals(used) {
  const m = new Map();
  for (const u of used || []) {
    if (!u || !u.itemId || !(u.quantity > 0)) continue;
    m.set(u.itemId, (m.get(u.itemId) || 0) + u.quantity);
  }
  return m;
}

/**
 * How much each item's quantity changes when an entry goes from oldUsed to
 * newUsed: { itemId: delta }, negative = taken off the shelf. Deleting an
 * entry is newUsed = [] (everything goes back).
 */
export function storageDeltas(oldUsed, newUsed) {
  const before = totals(oldUsed);
  const after = totals(newUsed);
  const out = {};
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const d = (before.get(id) || 0) - (after.get(id) || 0);
    if (Math.abs(d) > 1e-9) out[id] = round(d);
  }
  return out;
}

const round = (n) => Math.round(n * 1000) / 1000;

/** Items with the deltas applied (only the changed ones are returned). */
export function applyDeltas(items, deltas) {
  const out = [];
  for (const it of items) {
    if (deltas[it.id] == null) continue;
    out.push({ ...it, quantity: round((it.quantity || 0) + deltas[it.id]) });
  }
  return out;
}

/** What an entry may take of an item: what is left plus what it already holds. */
export function available(item, originalUsed) {
  return round((item.quantity || 0) + (totals(originalUsed).get(item.id) || 0));
}

/** Shelf first (by name), then used up. */
export function sortStorage(items) {
  const byName = (a, b) => a.name.localeCompare(b.name);
  return [...items.filter((i) => !isUsedUp(i)).sort(byName), ...items.filter(isUsedUp).sort(byName)];
}
