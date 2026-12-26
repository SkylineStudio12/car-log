// Reminders as the design shows them: the most urgent one on a large accent
// card (used vs interval with a hatched bar), the others as bars.
import { useDueReminders, days } from '../screens/Reminders.jsx';
import { Icon, iconFor } from './Icons.jsx';
import { formatNumber, formatKm } from '../domain/format.js';
import { gauge } from '../domain/reminders.js';
import { CATEGORY_LABELS } from '../domain/enums.js';

const nameOf = (r) => r.title || CATEGORY_LABELS[r.category];
const pctOf = (g) => (g ? Math.max(0, Math.min(100, (g.used / g.interval) * 100)) : 0);

/** "in 21 days", "820 km left", "12 days over": what is left on the measure shown. */
export function leftText(r) {
  const { main } = gauge(r);
  const { daysLeft: d, kmLeft: km } = r.due;
  const isKm = main ? main.kind === 'km' : km != null;
  if (isKm) return km < 0 ? `${formatKm(-km)} over` : `${formatKm(km)} left`;
  if (d == null) return 'Not tracked yet';
  return d < 0 ? `${days(-d)} over` : d === 0 ? 'today' : `${days(d)} left`;
}

export function HatchBar({ pct, className = '', label }) {
  return (
    <span
      className={`hatch-bar ${className}`.trim()}
      role={label ? 'progressbar' : undefined}
      aria-label={label}
      aria-valuenow={label ? Math.round(pct) : undefined}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
    >
      <i style={{ width: `${pct}%` }} />
    </span>
  );
}

export function DueCard({ r }) {
  const { main: g } = gauge(r);
  const isKm = g?.kind === 'km';
  // Time in months when the interval is in months (742 days -> 24,4), else days.
  const months = g && !isKm && g.months ? Math.max(0, g.used) / 30.44 : null;
  return (
    <a className={`due-card due-${r.due.status}`} href={`#/reminder/${encodeURIComponent(r.id)}`}>
      <span className="due-head">
        <span className="due-name">{nameOf(r)}</span>
        <span className="due-pill">{leftText(r)}</span>
      </span>
      {g && (
        <>
          <span className="due-row">
            <span className="due-value">
              {months != null ? formatNumber(months, 1, 0) : formatNumber(Math.max(0, g.used))}
              <small>{isKm ? 'km' : months != null ? 'months' : 'days'}</small>
            </span>
            <span className="due-of">of {isKm ? formatNumber(g.interval) : g.months || g.interval}</span>
          </span>
          <HatchBar pct={pctOf(g)} label={`${nameOf(r)}, share of the interval used`} />
        </>
      )}
    </a>
  );
}

export function ReminderBar({ r }) {
  const { main } = gauge(r);
  return (
    <a className={`rem-bar rem-bar-${r.due.status}`} href={`#/reminder/${encodeURIComponent(r.id)}`}>
      <span className="rem-bar-head">
        <span className="type-icon">
          <Icon name={iconFor(r)} />
        </span>
        <span className="rem-bar-name">{nameOf(r)}</span>
        <span className="rem-bar-left">{leftText(r)}</span>
      </span>
      {main && <HatchBar pct={pctOf(main)} />}
    </a>
  );
}

const isDue = (r) => r.due.status === 'overdue' || r.due.status === 'soon';

/** On Home: what is due, then a row to the rest. With nothing due, the next one. */
export function ComingUp({ vehicle }) {
  const all = useDueReminders(vehicle);
  const items = all.filter(isDue);
  const good = all.filter((r) => r.due.status === 'ok');
  if (!items.length && !good.length) return null;
  return (
    <section className="coming-up" aria-label="Coming up">
      {items.length > 0 ? <DueCard r={items[0]} /> : <ReminderBar r={good[0]} />}
      {items.slice(1).map((r) => (
        <ReminderBar key={r.id} r={r} />
      ))}
      <a className="good-shape" href="#/reminders">
        <span>
          <b>{good.length ? 'In good shape' : 'All reminders'}</b>
          <small>{(good.length || all.length) === 1 ? '1 reminder' : `${good.length || all.length} reminders`}</small>
        </span>
        <Icon name="chevronRight" />
      </a>
    </section>
  );
}
