// "Coming up" on Home: reminders that are overdue or due soon, as cards in
// the Bike Log component style (used vs interval with a hatched bar), plus
// a row to the rest when they are in good shape.
import { useDueReminders, days } from '../screens/Reminders.jsx';
import { Icon } from './Icons.jsx';
import { formatNumber, formatKm, monthShort } from '../domain/format.js';
import { SERVICE_CATEGORIES, CATEGORY_LABELS } from '../domain/enums.js';

const DAY = 86400000;

const longDate = (d) => `${d.getDate()} ${monthShort(d.getMonth())} ${d.getFullYear()}`;

function iconFor(category) {
  if (!category) return 'reminders';
  return SERVICE_CATEGORIES.includes(category) ? 'service' : 'expense';
}

/**
 * The measure to show: km or time, whichever is further used up. Returns
 * { kind, used, interval, unit } plus the other measure's due text, if any.
 */
export function gauge(r) {
  const d = r.due;
  const km =
    r.intervalKm && d.kmLeft != null ? { kind: 'km', used: r.intervalKm - d.kmLeft, interval: r.intervalKm } : null;
  let time = null;
  if (d.dueDate && r.lastDoneDate) {
    const span = Math.round((d.dueDate.getTime() - Date.parse(r.lastDoneDate)) / DAY);
    if (span > 0) time = { kind: 'time', used: span - d.daysLeft, interval: span, months: r.intervalMonths };
  }
  const frac = (g) => (g ? g.used / g.interval : -Infinity);
  const main = frac(km) >= frac(time) ? km : time;
  const other = main === km ? time : km;
  return { main, other };
}

function Gauge({ g, status }) {
  const pct = Math.max(0, Math.min(100, (g.used / g.interval) * 100));
  const isKm = g.kind === 'km';
  // Time in months when the interval is in months (742 days -> 24,4), else days.
  const months = !isKm && g.months ? Math.max(0, g.used) / 30.44 : null;
  const value = isKm
    ? formatNumber(Math.max(0, g.used))
    : months != null
      ? formatNumber(months, 1, 0)
      : formatNumber(Math.max(0, g.used));
  const unit = isKm ? 'km' : months != null ? (months === 1 ? 'month' : 'months') : g.used === 1 ? 'day' : 'days';
  const interval = isKm ? formatKm(g.interval) : g.months ? `${g.months} months` : days(g.interval);
  return (
    <div className={`gauge gauge-${status}`}>
      <div className="gauge-head">
        <div>
          <div className="gauge-label">{isKm ? 'Distance used' : 'Time used'}</div>
          <div className="gauge-value">
            {value}
            <small>{unit}</small>
          </div>
        </div>
        <div className="gauge-interval">
          <div className="gauge-label">Interval</div>
          <div>{interval}</div>
        </div>
      </div>
      <div className="gauge-bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <span className="gauge-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="gauge-scale">
        <span>{isKm ? '0 km' : g.months ? '0 months' : '0 days'}</span>
        <span>{interval}</span>
      </div>
    </div>
  );
}

function ReminderCard({ r }) {
  const { main, other } = gauge(r);
  const last = [
    r.lastDoneDate ? `Last done ${longDate(new Date(r.lastDoneDate))}` : null,
    r.lastDoneOdometer != null ? formatKm(r.lastDoneOdometer) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  let also = null;
  if (other && other.kind === 'time') {
    also =
      r.due.daysLeft < 0
        ? `Also past its date (${longDate(r.due.dueDate)})`
        : `Or by ${longDate(r.due.dueDate)}, in ${days(r.due.daysLeft)}`;
  } else if (other && other.kind === 'km') {
    also = r.due.kmLeft < 0 ? `Also ${formatKm(-r.due.kmLeft)} over` : `Or in ${formatKm(r.due.kmLeft)}`;
  }
  return (
    <a className="card reminder-card" href={`#/reminder/${encodeURIComponent(r.id)}`}>
      <div className="reminder-card-head">
        <span className="type-icon">
          <Icon name={iconFor(r.category)} />
        </span>
        <span className="row-main">
          <span className="row-title">{r.title || CATEGORY_LABELS[r.category]}</span>
          {last && <span className="row-sub">{last}</span>}
        </span>
        <span className={`badge status-${r.due.status}`}>{r.due.status === 'overdue' ? 'Due' : 'Soon'}</span>
      </div>
      {main && <Gauge g={main} status={r.due.status} />}
      {also && <p className="muted small reminder-card-also">{also}</p>}
    </a>
  );
}

export function ComingUp({ vehicle }) {
  const all = useDueReminders(vehicle);
  const items = all.filter((r) => r.due.status === 'overdue' || r.due.status === 'soon');
  const good = all.filter((r) => r.due.status === 'ok').length;
  if (!items.length) return null;
  return (
    <section className="coming-up">
      <h2 className="month-header">Coming up</h2>
      {items.map((r) => (
        <ReminderCard key={r.id} r={r} />
      ))}
      {good > 0 && (
        <a className="card good-shape" href="#/reminders">
          <span className="row-main">
            <span className="row-title">In good shape</span>
            <span className="row-sub">{good === 1 ? '1 reminder' : `${good} reminders`}</span>
          </span>
          <Icon name="chevron" />
        </a>
      )}
    </section>
  );
}
