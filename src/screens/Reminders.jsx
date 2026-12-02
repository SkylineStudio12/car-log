import { useMemo, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { useRoute, match, back, navigate } from '../router.js';
import { VehiclePicker } from '../components/VehiclePicker.jsx';
import { Field, NumInput, TextInput, Select, DateInput } from '../components/Fields.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Icon } from '../components/Icons.jsx';
import { nextDue, sortByUrgency, withLastDone, REMINDER_DEFAULTS } from '../domain/reminders.js';
import { currentOdometer } from '../domain/odometer.js';
import { SERVICE_CATEGORIES, EXPENSE_CATEGORIES, CATEGORY_LABELS } from '../domain/enums.js';
import { formatDate, formatKm, parseDecimal, toInputDate, fromInputDate, toIsoLocal } from '../domain/format.js';
import { newId } from '../id.js';

export function Reminders() {
  const path = useRoute();
  if (path === '/reminder/new') return <ReminderForm />;
  const m = match('/reminder/:id', path);
  if (m) return <ReminderForm id={m.id} />;
  return <ReminderList />;
}

/** Reminders of a vehicle with their computed due info, most urgent first. */
export function useDueReminders(vehicle) {
  const { reminders, entries } = useData();
  return useMemo(() => {
    if (!vehicle) return [];
    const odo = currentOdometer(
      vehicle,
      entries.filter((e) => e.vehicleId === vehicle.id),
    );
    const own = entries.filter((e) => e.vehicleId === vehicle.id);
    const list = reminders
      .filter((r) => r.vehicleId === vehicle.id)
      .map((r) => withLastDone(r, own))
      .map((r) => ({ ...r, due: nextDue(r, odo) }));
    return sortByUrgency(list);
  }, [reminders, entries, vehicle]);
}

export function days(n) {
  return n === 1 ? '1 day' : `${n} days`;
}

export function dueText(due) {
  const parts = [];
  if (due.daysLeft != null) {
    const d = due.daysLeft;
    parts.push(
      d < 0 ? `${days(-d)} overdue` : d === 0 ? 'today' : `in ${days(d)} (${formatDate(due.dueDate.toISOString())})`,
    );
  }
  if (due.kmLeft != null) {
    parts.push(due.kmLeft < 0 ? `${formatKm(-due.kmLeft)} overdue` : `in ${formatKm(due.kmLeft)}`);
  } else if (due.dueKm != null) {
    parts.push(`at ${formatKm(due.dueKm)}`);
  }
  return parts.length ? parts.join(' · ') : 'Enter when it was last done.';
}

export const STATUS_LABELS = { overdue: 'Overdue', soon: 'Soon', ok: 'OK', unknown: '–' };

/** List groups, in order; empty ones are left out. Each status has its own
 * pill except "unknown", whose group title already says it. */
const GROUPS = [
  { title: 'Due', statuses: ['overdue'] },
  { title: 'Coming up', statuses: ['soon'] },
  { title: 'In good shape', statuses: ['ok'] },
  { title: 'Not tracked yet', statuses: ['unknown'] },
];

function ReminderList() {
  const [vehicle] = useActiveVehicle();
  const items = useDueReminders(vehicle);

  return (
    <main className="screen">
      <PageHeader
        back="#/"
        title="Reminders"
        subtitle={<VehiclePicker sub />}
        right={
          vehicle && (
            <a className="circle page-head-btn" href="#/reminder/new" aria-label="Add reminder">
              <Icon name="plus" />
            </a>
          )
        }
      />
      {!vehicle && (
        <section className="card set-card">
          <p className="muted">No vehicles.</p>
        </section>
      )}
      {vehicle && items.length === 0 && (
        <section className="card set-card">
          <CardTitle>No reminders</CardTitle>
          <p className="muted small">Track an oil service, ITP or insurance.</p>
          <a className="btn btn-small set-pill rem-add" href="#/reminder/new">
            <Icon name="plus" />
            Add reminder
          </a>
        </section>
      )}
      {GROUPS.map((g) => {
        const group = items.filter((r) => g.statuses.includes(r.due.status));
        if (!group.length) return null;
        return (
          <section key={g.title} className="card set-card">
            <CardTitle>{g.title}</CardTitle>
            <ReminderRows items={group} />
          </section>
        );
      })}
    </main>
  );
}

function CardTitle({ children }) {
  return (
    <div className="set-head">
      <h2 className="set-title">{children}</h2>
    </div>
  );
}

function StatusPill({ status }) {
  if (status === 'unknown') return null;
  return <span className={`badge status-${status}`}>{STATUS_LABELS[status]}</span>;
}

function ReminderRows({ items }) {
  return (
    <ul className="rem-rows">
      {items.map((r) => (
        <li key={r.id}>
          <a className="set-row rem-row" href={`#/reminder/${encodeURIComponent(r.id)}`}>
            <span className="set-row-text">
              <span className="rem-row-title">{r.title}</span>
              <span className="set-row-sub">{dueText(r.due)}</span>
            </span>
            <StatusPill status={r.due.status} />
            <span className="set-chevron">
              <Icon name="chevronRight" />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

const CATEGORY_OPTIONS = [
  { value: '', label: 'No category' },
  ...SERVICE_CATEGORIES.filter((c) => c !== 'other').map((c) => ({ value: c, label: CATEGORY_LABELS[c] })),
  ...EXPENSE_CATEGORIES.filter((c) => c !== 'other').map((c) => ({ value: c, label: CATEGORY_LABELS[c] })),
  { value: 'other', label: CATEGORY_LABELS.other },
];

function ReminderForm({ id }) {
  const data = useData();
  const [active] = useActiveVehicle();
  const original = id ? data.reminders.find((r) => r.id === id) : null;
  const vehicle = original ? data.vehicles.find((v) => v.id === original.vehicleId) : active;
  const odo = vehicle
    ? currentOdometer(
        vehicle,
        data.entries.filter((e) => e.vehicleId === vehicle.id),
      )
    : null;
  const [f, setF] = useState(() => ({
    title: original?.title || '',
    category: original?.category || '',
    intervalKm: original?.intervalKm != null ? String(original.intervalKm) : '',
    intervalMonths: original?.intervalMonths != null ? String(original.intervalMonths) : '',
    lastDoneDate: toInputDate(original?.lastDoneDate),
    lastDoneOdometer: original?.lastDoneOdometer != null ? String(original.lastDoneOdometer) : '',
  }));
  const [errors, setErrors] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [manual, setManual] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  // Picking a category fills in the usual intervals when they are still empty.
  const pickCategory = (c) =>
    setF((s) => {
      const d = REMINDER_DEFAULTS[c] || {};
      return {
        ...s,
        category: c,
        intervalKm: s.intervalKm || (d.intervalKm != null ? String(d.intervalKm) : ''),
        intervalMonths: s.intervalMonths || (d.intervalMonths != null ? String(d.intervalMonths) : ''),
      };
    });

  if (!vehicle || (id && !original)) {
    return (
      <main className="screen">
        <p className="empty">Reminder not found.</p>
        <a className="btn" href="#/reminders">
          Back
        </a>
      </main>
    );
  }

  function build() {
    const errs = {};
    const intervalKm = f.intervalKm ? parseDecimal(f.intervalKm) : null;
    const intervalMonths = f.intervalMonths ? parseDecimal(f.intervalMonths) : null;
    const lastDoneOdometer = f.lastDoneOdometer ? parseDecimal(f.lastDoneOdometer) : null;
    const title = f.title.trim() || (f.category ? CATEGORY_LABELS[f.category] : '');
    if (!title) errs.title = 'Choose a category or enter a name.';
    if (f.intervalKm && !(intervalKm > 0)) errs.intervalKm = 'Invalid interval.';
    if (f.intervalMonths && !(intervalMonths > 0 && Number.isInteger(intervalMonths)))
      errs.intervalMonths = 'Whole number of months.';
    if (intervalKm == null && intervalMonths == null) errs.intervalKm = 'Enter km, months or both.';
    const lastDoneDate =
      original?.lastDoneDate && toInputDate(original.lastDoneDate) === f.lastDoneDate
        ? original.lastDoneDate
        : fromInputDate(f.lastDoneDate);
    const reminder = {
      id: original?.id || newId(),
      vehicleId: vehicle.id,
      title,
      category: f.category || null,
      intervalKm,
      intervalMonths,
      lastDoneDate,
      lastDoneOdometer,
    };
    return { reminder, errs };
  }

  async function save(e) {
    e.preventDefault();
    const { reminder, errs } = build();
    setErrors(errs);
    if (Object.keys(errs).length) return;
    await data.saveReminder(reminder);
    back('/reminders');
  }

  function markDone() {
    setF((s) => ({
      ...s,
      lastDoneDate: toInputDate(toIsoLocal()),
      lastDoneOdometer: odo != null ? String(odo) : s.lastDoneOdometer,
    }));
  }

  async function remove() {
    await data.deleteReminder(original.id);
    navigate('/reminders', { replace: true });
  }

  const preview = build().reminder;
  const ownEntries = data.entries.filter((e) => e.vehicleId === vehicle.id);
  const effective = withLastDone(preview, ownEntries);
  const due = nextDue(effective, odo);
  const fromEntry = effective.lastDoneFrom === 'entry' && !manual;

  return (
    <main className="screen">
      <PageHeader back="/reminders" title={original ? 'Reminder' : 'New reminder'} subtitle={vehicle.name} />
      <form className="form rem-form" onSubmit={save} noValidate>
        <section className="card set-card">
          <CardTitle>Reminder</CardTitle>
          <Field label="Category" hint="Fills in the usual interval.">
            <Select value={f.category} onChange={pickCategory} options={CATEGORY_OPTIONS} />
          </Field>
          <Field label="Name" error={errors.title}>
            <TextInput
              value={f.title}
              onChange={set('title')}
              placeholder={f.category ? CATEGORY_LABELS[f.category] : 'e.g. Oil service'}
            />
          </Field>
        </section>

        <section className="card set-card">
          <CardTitle>Interval</CardTitle>
          <div className="field-row">
            <Field label="Every (km)" error={errors.intervalKm}>
              <NumInput integer value={f.intervalKm} onChange={set('intervalKm')} placeholder="15000" />
            </Field>
            <Field label="Every (months)" error={errors.intervalMonths}>
              <NumInput integer value={f.intervalMonths} onChange={set('intervalMonths')} placeholder="12" />
            </Field>
          </div>
          <p className="muted small">Km, months or both; whichever comes first.</p>
        </section>

        <section className="card set-card">
          <CardTitle>Last done</CardTitle>
          {fromEntry ? (
            <>
              <p className="muted small">
                From your entry on {formatDate(effective.lastDoneDate)}
                {effective.lastDoneOdometer != null ? ` at ${formatKm(effective.lastDoneOdometer)}` : ''}. Logging the
                next one updates it.
              </p>
              <button type="button" className="btn btn-small set-pill rem-add" onClick={() => setManual(true)}>
                <Icon name="edit" />
                Correct manually
              </button>
            </>
          ) : (
            <>
              <div className="field-row">
                <Field label="Date">
                  <DateInput value={f.lastDoneDate} onChange={set('lastDoneDate')} />
                </Field>
                <Field label="Odometer">
                  <NumInput integer value={f.lastDoneOdometer} onChange={set('lastDoneOdometer')} placeholder="km" />
                </Field>
              </div>
              <button type="button" className="btn btn-small set-pill rem-add" onClick={markDone}>
                <Icon name="check" />
                Done today{odo != null ? ` at ${formatKm(odo)}` : ''}
              </button>
            </>
          )}
          <hr className="set-divider" />
          <div className="set-row" aria-live="polite">
            <span className="set-row-text">
              <span className="rem-row-title">Next due</span>
              <span className="set-row-sub">{dueText(due)}</span>
            </span>
            <StatusPill status={due.status} />
          </div>
        </section>

        <button type="submit" className="btn btn-primary btn-block rem-submit">
          {original ? 'Save' : 'Add reminder'}
        </button>
        {original && (
          <button type="button" className="btn btn-block rem-delete" onClick={() => setConfirmDelete(true)}>
            <Icon name="trash" />
            Delete reminder
          </button>
        )}
      </form>
      {confirmDelete && (
        <Dialog title="Delete reminder?" onClose={() => setConfirmDelete(false)}>
          <p>Deletes “{original.title}”. Your logged entries stay.</p>
          <div className="btn-row">
            <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={remove}>
              Delete
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
