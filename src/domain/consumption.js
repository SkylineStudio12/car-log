// Full-to-full consumption, as defined in docs/data-model.md:
// - Sum the liters of all refuels after a full fill, up to and including the
//   next full fill, and divide by the km between the two full fills.
// - Partial fills count toward liters but are never boundaries.
// - A missedPrevious refuel breaks the chain (a new chain starts at it if it
//   is itself a full fill with a known odometer).
// - A refuel with unknown liters after the last full fill is ignored.
//
// Cases the doc does not spell out, handled conservatively so a segment never
// mixes known km with unknown liters:
// - Unknown liters inside a segment that later closes: that segment is
//   dropped (its liters would be undercounted).
// - A full fill with unknown liters or unknown odometer cannot close a
//   segment; the open segment is dropped. If its odometer is known it starts
//   the next chain (the tank is full either way).

import { inRange } from './stats.js';

const byDate = (a, b) => {
  const d = Date.parse(a.date) - Date.parse(b.date);
  if (d) return d;
  if (a.odometer != null && b.odometer != null) return a.odometer - b.odometer;
  return 0;
};

/**
 * @param {Array} refuels refuel entries of one vehicle, any order
 * @returns {Array<{startId, endId, startOdometer, endOdometer, endDate, km, liters, lPer100}>}
 */
export function consumptionSegments(refuels) {
  const list = refuels
    .filter((e) => e.type === 'refuel')
    .slice()
    .sort(byDate);
  const segments = [];
  let start = null;
  let liters = 0;
  let tainted = false;

  const restartAt = (r) => {
    start = r.isFull && r.odometer != null ? r : null;
    liters = 0;
    tainted = false;
  };

  for (const r of list) {
    if (r.missedPrevious) {
      restartAt(r);
      continue;
    }
    if (start == null) {
      restartAt(r);
      continue;
    }
    if (r.liters == null) {
      if (r.isFull) restartAt(r);
      else tainted = true;
      continue;
    }
    liters += r.liters;
    if (!r.isFull) continue;
    if (r.odometer == null) {
      start = null;
      liters = 0;
      tainted = false;
      continue;
    }
    const km = r.odometer - start.odometer;
    if (!tainted && km > 0) {
      segments.push({
        startId: start.id,
        endId: r.id,
        startOdometer: start.odometer,
        endOdometer: r.odometer,
        endDate: r.date,
        km,
        liters,
        lPer100: (liters / km) * 100,
      });
    }
    restartAt(r);
  }
  return segments;
}

/** Segments that end in [from, to]; a missing bound is open. */
export function segmentsInRange(segments, from, to) {
  return segments.filter((s) => inRange(s.endDate, from, to));
}

/** Overall consumption: total liters over total km of all valid segments. */
export function overallConsumption(segments) {
  let km = 0;
  let liters = 0;
  for (const s of segments) {
    km += s.km;
    liters += s.liters;
  }
  return { km, liters, lPer100: km > 0 ? (liters / km) * 100 : null };
}

/** Map of refuel id -> L/100 km for the segment that refuel closes. */
export function consumptionByEndId(segments) {
  const m = new Map();
  for (const s of segments) m.set(s.endId, s.lPer100);
  return m;
}
