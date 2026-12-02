/** Highest known odometer for a vehicle (entries, purchase, sale), or null. */
export function currentOdometer(vehicle, entries) {
  let max = null;
  const see = (v) => {
    if (v != null && (max == null || v > max)) max = v;
  };
  see(vehicle?.purchase?.odometer);
  if (vehicle?.status === 'sold') see(vehicle.sale?.odometer);
  for (const e of entries) if (e.vehicleId === vehicle?.id || vehicle == null) see(e.odometer);
  return max;
}

/** Last known odometer at or before a date (for prefilling forms). */
export function lastOdometerBefore(entries, isoDate) {
  const t = Date.parse(isoDate);
  let best = null;
  for (const e of entries) {
    if (e.odometer == null || Date.parse(e.date) > t) continue;
    if (best == null || e.odometer > best) best = e.odometer;
  }
  return best;
}

/**
 * Km driven in [from, to]: highest reading in the range minus the last reading
 * at or before `from` (or, without one, the lowest reading in the range).
 * Null when fewer than two readings are known.
 */
export function kmInRange(entries, from, to) {
  const f = from.getTime();
  const t = to.getTime();
  let base = null;
  let lo = null;
  let hi = null;
  for (const e of entries) {
    if (e.odometer == null) continue;
    const d = Date.parse(e.date);
    if (d <= f) {
      if (base == null || e.odometer > base) base = e.odometer;
    } else if (d <= t) {
      if (lo == null || e.odometer < lo) lo = e.odometer;
      if (hi == null || e.odometer > hi) hi = e.odometer;
    }
  }
  if (hi == null) return null;
  const start = base != null ? base : lo;
  return hi > start ? hi - start : null;
}
