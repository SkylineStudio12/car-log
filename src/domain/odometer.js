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
