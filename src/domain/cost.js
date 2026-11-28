// Cost per km, as defined in docs/data-model.md:
// (purchase - sale + all entry amounts in RON) / (sale or current odometer - purchase odometer)
import { toRon, entryRon } from './money.js';
import { currentOdometer } from './odometer.js';

/**
 * @returns {{purchaseRon, saleRon, entriesRon, total, km, perKm, unconverted}}
 * `unconverted` counts amounts that could not be converted (foreign currency
 * without a rate); they are left out of the totals.
 */
export function costOfOwnership(vehicle, entries) {
  const own = entries.filter((e) => e.vehicleId === vehicle.id);
  let unconverted = 0;

  const p = vehicle.purchase;
  const s = vehicle.status === 'sold' ? vehicle.sale : null;
  let purchaseRon = p && p.price != null ? toRon(p.price, p.currency, p.rateToRon) : 0;
  if (purchaseRon == null) {
    unconverted++;
    purchaseRon = 0;
  }
  let saleRon = s && s.price != null ? toRon(s.price, s.currency, s.rateToRon) : 0;
  if (saleRon == null) {
    unconverted++;
    saleRon = 0;
  }

  let entriesRon = 0;
  for (const e of own) {
    if (e.amount == null) continue;
    const r = entryRon(e);
    if (r == null) unconverted++;
    else entriesRon += r;
  }

  const total = purchaseRon - saleRon + entriesRon;
  const endOdo = s && s.odometer != null ? s.odometer : currentOdometer(vehicle, own);
  const startOdo = p ? p.odometer : null;
  const km = endOdo != null && startOdo != null ? endOdo - startOdo : null;
  const perKm = km && km > 0 ? total / km : null;
  return { purchaseRon, saleRon, entriesRon, total, km, perKm, unconverted };
}
