// Cost per km, as defined in docs/data-model.md:
// (value lost + all entry amounts in RON) / (sale or current odometer - purchase odometer).
// Value lost is the purchase price minus the sale price, or minus what the
// car is worth today when that is filled in. Without either, the whole
// purchase price counts.
import { toRon, entryRon } from './money.js';
import { currentOdometer } from './odometer.js';

const FIXED = ['insurance', 'tax', 'itp', 'vignette'];

/** Which part of the cost per km an entry belongs to. */
export function costPart(e) {
  if (e.type === 'refuel') return 'fuel';
  if (e.type === 'service') return 'service';
  return FIXED.includes(e.category) ? 'fixed' : 'extras';
}

/**
 * @returns {{purchaseRon, saleRon, valueRon, valueLost, entriesRon, total, km, perKm, parts, unconverted}}
 * `valueRon` is what the car is worth today (null when not filled in, or once sold).
 * `parts` is RON per part: { value, fuel, service, fixed, extras }.
 * `unconverted` counts amounts that could not be converted (foreign currency
 * without a rate); they are left out of the totals.
 */
export function costOfOwnership(vehicle, entries) {
  const own = entries.filter((e) => e.vehicleId === vehicle.id);
  let unconverted = 0;
  const ron = (m) => {
    if (!m || m.price == null) return null;
    const r = toRon(m.price, m.currency, m.rateToRon);
    if (r == null) unconverted++;
    return r;
  };

  const p = vehicle.purchase;
  const s = vehicle.status === 'sold' ? vehicle.sale : null;
  const purchaseRon = ron(p) ?? 0;
  const saleRon = ron(s) ?? 0;
  // Worth today only means something next to a known purchase price.
  const valueRon = vehicle.status === 'sold' || !purchaseRon ? null : ron(vehicle.valueToday);

  const parts = { value: purchaseRon - saleRon - (valueRon ?? 0), fuel: 0, service: 0, fixed: 0, extras: 0 };
  let entriesRon = 0;
  for (const e of own) {
    if (e.amount == null) continue;
    const r = entryRon(e);
    if (r == null) unconverted++;
    else {
      entriesRon += r;
      parts[costPart(e)] += r;
    }
  }

  const total = parts.value + entriesRon;
  const endOdo = s && s.odometer != null ? s.odometer : currentOdometer(vehicle, own);
  const startOdo = p ? p.odometer : null;
  const km = endOdo != null && startOdo != null ? endOdo - startOdo : null;
  const perKm = km && km > 0 ? total / km : null;
  return { purchaseRon, saleRon, valueRon, valueLost: parts.value, entriesRon, total, km, perKm, parts, unconverted };
}
