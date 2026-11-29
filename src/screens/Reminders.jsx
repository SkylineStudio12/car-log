import { useMemo, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { useRoute, match, back, navigate } from '../router.js';
import { VehiclePicker } from '../components/VehiclePicker.jsx';
import { Field, NumInput, TextInput, Select } from '../components/Fields.jsx';
import { Dialog } from '../components/Dialog.jsx';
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
    parts.push(`la ${formatKm(due.dueKm)}`);
  }
  return parts.length ? parts.join(' · ') : 'Enter when it was last done.';
}

export const STATUS_LABELS = { overdue: 'Overdue', soon: 'Soon', ok: 'OK', unknown: '–' };

function ReminderList() {
  const [vehicle] = useActiveVehicle();
  const items = useDueReminders(vehicle);

  return (
    <main className="screen">
      <header className="screen-header">
        <a className="circle" href="#/" aria-label="Home">
          <Icon name="back" />
        </a>
        {vehicle && (
          <a className="circle" href="#/reminder/new" aria-label="Add reminder">
            <Icon name="plus" />
          </a>
        )}
      </header>
      <h1 className="screen-title">Reminders</h1>
      <VehiclePicker sub />
      {!vehicle && <p className="empty">No vehicles.</p>}
      {vehicle && items.length === 0 && (
        <p className="empty">No reminders. Add, for example, an oil service, ITP or insurance.</p>
      )}
      {items.length > 0 && <ReminderRows items={items} />}
    </main>
  );
}

export function ReminderRows({ items }) {
  return (
    <ul className="list">
      {items.map((r) => (
        <li key={r.id}>
          <a className="row" href={`#/reminder/${encodeURIComponent(r.id)}`}>
            <span className="row-main">
              <span className="row-title">{r.title}</span>
              <span className="row-sub">{dueText(r.due)}</span>
            </span>
            <span className={`badge status-${r.due.status}`}>{STATUS_LABELS[r.due.status]}</span>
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
      <header className="screen-header">
        <button type="button" className="circle" aria-label="Back" onClick={() => back('/reminders')}>
          <Icon name="back" />
        </button>
        <span className="muted small">{vehicle.name}</span>
      </header>
      <h1 className="screen-title screen-title-md">{original ? 'Reminder' : 'New reminder'}</h1>
      <form className="form" onSubmit={save} noValidate>
        <section className="card">
          <Field label="Category">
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
        <h2 className="section-title">Interval</h2>
        <section className="card">
          <div className="field-row">
            <Field label="Every (km)" error={errors.intervalKm}>
              <NumInput integer value={f.intervalKm} onChange={set('intervalKm')} placeholder="15000" />
            </Field>
            <Field label="Every (months)" error={errors.intervalMonths}>
              <NumInput integer value={f.intervalMonths} onChange={set('intervalMonths')} placeholder="12" />
            </Field>
          </div>
        </section>
        <h2 className="section-title">Last done</h2>
        <section className="card">
          {fromEntry ? (
            <>
              <p className="small">
                From your entry on {formatDate(effective.lastDoneDate)}
                {effective.lastDoneOdometer != null ? ` at ${formatKm(effective.lastDoneOdometer)}` : ''}. Logging the
                next one updates it.
              </p>
              <button type="button" className="btn btn-small" onClick={() => setManual(true)}>
                Correct manually
              </button>
            </>
          ) : (
            <>
              <div className="field-row">
                <Field label="Date">
                  <input
                    className="input"
                    type="date"
                    value={f.lastDoneDate}
                    onChange={(e) => set('lastDoneDate')(e.target.value)}
                  />
                </Field>
                <Field label="Odometer">
                  <NumInput integer value={f.lastDoneOdometer} onChange={set('lastDoneOdometer')} />
                </Field>
              </div>
              <button type="button" className="btn btn-block" onClick={markDone}>
                Done today{odo != null ? ` at ${formatKm(odo)}` : ''}
              </button>
            </>
          )}
          <p className="small">
            <span className={`badge status-${due.status}`}>{STATUS_LABELS[due.status]}</span> {dueText(due)}
          </p>
        </section>
        <button type="submit" className="btn btn-primary btn-block">
          Save
        </button>
        {original && (
          <button type="button" className="btn btn-danger btn-block" onClick={() => setConfirmDelete(true)}>
            Delete reminder
          </button>
        )}
      </form>
      {confirmDelete && (
        <Dialog title="Delete reminder?" onClose={() => setConfirmDelete(false)}>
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
