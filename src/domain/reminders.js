// Reminder due computation (docs/data-model.md): next due date and km are
// computed from the last time it was done plus the interval. Never stored.

export const SOON_DAYS = 30;
export const SOON_KM = 1000;
const DAY = 86400000;

/** Adds calendar months, clamping to the last day of the target month. */
export function addMonths(iso, months) {
  const d = new Date(iso);
  const day = d.getDate();
  const t = new Date(d.getTime());
  t.setDate(1);
  t.setMonth(t.getMonth() + months);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(day, last));
  return t;
}

/**
 * @returns {{ dueDate: Date|null, dueKm: number|null, daysLeft: number|null,
 *   kmLeft: number|null, status: 'overdue'|'soon'|'ok'|'unknown' }}
 */
export function nextDue(r, currentOdometer, now = new Date()) {
  const dueDate = r.intervalMonths && r.lastDoneDate ? addMonths(r.lastDoneDate, r.intervalMonths) : null;
  const dueKm = r.intervalKm && r.lastDoneOdometer != null ? r.lastDoneOdometer + r.intervalKm : null;
  const daysLeft = dueDate ? Math.ceil((dueDate.getTime() - now.getTime()) / DAY) : null;
  const kmLeft = dueKm != null && currentOdometer != null ? dueKm - currentOdometer : null;
  let status = 'unknown';
  if (daysLeft != null || kmLeft != null) {
    if ((daysLeft != null && daysLeft < 0) || (kmLeft != null && kmLeft < 0)) status = 'overdue';
    else if ((daysLeft != null && daysLeft <= SOON_DAYS) || (kmLeft != null && kmLeft <= SOON_KM)) status = 'soon';
    else status = 'ok';
  }
  return { dueDate, dueKm, daysLeft, kmLeft, status };
}

const RANK = { overdue: 0, soon: 1, ok: 2, unknown: 3 };

/** Most urgent first. Within a status, the nearer of days and km (scaled). */
export function sortByUrgency(items) {
  const score = (d) =>
    Math.min(d.daysLeft != null ? d.daysLeft / SOON_DAYS : Infinity, d.kmLeft != null ? d.kmLeft / SOON_KM : Infinity);
  return items.slice().sort((a, b) => RANK[a.due.status] - RANK[b.due.status] || score(a.due) - score(b.due));
}
