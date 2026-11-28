import { useMemo, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { useRoute, match, back, navigate } from '../router.js';
import { VehiclePicker } from '../components/VehiclePicker.jsx';
import { Field, NumInput, TextInput, Select } from '../components/Fields.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { Icon } from '../components/Icons.jsx';
import { nextDue, sortByUrgency } from '../domain/reminders.js';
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
    const list = reminders.filter((r) => r.vehicleId === vehicle.id).map((r) => ({ ...r, due: nextDue(r, odo) }));
    return sortByUrgency(list);
  }, [reminders, entries, vehicle]);
}

/** Romanian: 1 zi, 2-19 zile, 20+ de zile (also 101-119 without "de"). */
export function days(n) {
  if (n === 1) return '1 zi';
  const r = n % 100;
  return r === 0 || r >= 20 ? `${n} de zile` : `${n} zile`;
}

export function dueText(due) {
  const parts = [];
  if (due.daysLeft != null) {
    const d = due.daysLeft;
    parts.push(
      d < 0 ? `depășit cu ${days(-d)}` : d === 0 ? 'azi' : `în ${days(d)} (${formatDate(due.dueDate.toISOString())})`,
    );
  }
  if (due.kmLeft != null) {
    parts.push(due.kmLeft < 0 ? `depășit cu ${formatKm(-due.kmLeft)}` : `peste ${formatKm(due.kmLeft)}`);
  } else if (due.dueKm != null) {
    parts.push(`la ${formatKm(due.dueKm)}`);
  }
  return parts.length ? parts.join(' · ') : 'Completează când a fost făcut ultima dată.';
}

export const STATUS_LABELS = { overdue: 'Depășit', soon: 'În curând', ok: 'OK', unknown: '–' };

function ReminderList() {
  const [vehicle] = useActiveVehicle();
  const items = useDueReminders(vehicle);

  return (
    <main className="screen">
      <header className="screen-header">
        <span />
        {vehicle && (
          <a className="circle" href="#/reminder/new" aria-label="Adaugă memento">
            <Icon name="plus" />
          </a>
        )}
      </header>
      <h1 className="screen-title">Mementouri</h1>
      <VehiclePicker sub />
      {!vehicle && <p className="empty">Nicio mașină.</p>}
      {vehicle && items.length === 0 && (
        <p className="empty">Niciun memento. Adaugă de exemplu schimbul de ulei, ITP sau RCA.</p>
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
  { value: '', label: 'Fără categorie' },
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
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  if (!vehicle || (id && !original)) {
    return (
      <main className="screen">
        <p className="empty">Mementoul nu există.</p>
        <a className="btn" href="#/reminders">
          Înapoi
        </a>
      </main>
    );
  }

  function build() {
    const errs = {};
    const intervalKm = f.intervalKm ? parseDecimal(f.intervalKm) : null;
    const intervalMonths = f.intervalMonths ? parseDecimal(f.intervalMonths) : null;
    const lastDoneOdometer = f.lastDoneOdometer ? parseDecimal(f.lastDoneOdometer) : null;
    if (!f.title.trim()) errs.title = 'Titlul e obligatoriu.';
    if (f.intervalKm && !(intervalKm > 0)) errs.intervalKm = 'Interval invalid.';
    if (f.intervalMonths && !(intervalMonths > 0 && Number.isInteger(intervalMonths)))
      errs.intervalMonths = 'Număr întreg de luni.';
    if (intervalKm == null && intervalMonths == null) errs.intervalKm = 'Completează km, luni sau ambele.';
    const lastDoneDate =
      original?.lastDoneDate && toInputDate(original.lastDoneDate) === f.lastDoneDate
        ? original.lastDoneDate
        : fromInputDate(f.lastDoneDate);
    const reminder = {
      id: original?.id || newId(),
      vehicleId: vehicle.id,
      title: f.title.trim(),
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
  const due = nextDue(preview, odo);

  return (
    <main className="screen">
      <header className="screen-header">
        <button type="button" className="circle" aria-label="Înapoi" onClick={() => back('/reminders')}>
          <Icon name="back" />
        </button>
        <span className="muted small">{vehicle.name}</span>
      </header>
      <h1 className="screen-title screen-title-md">{original ? 'Memento' : 'Memento nou'}</h1>
      <form className="form" onSubmit={save} noValidate>
        <section className="card">
          <Field label="Titlu" error={errors.title}>
            <TextInput value={f.title} onChange={set('title')} placeholder="ex. Schimb ulei" />
          </Field>
          <Field label="Categorie">
            <Select value={f.category} onChange={set('category')} options={CATEGORY_OPTIONS} />
          </Field>
        </section>
        <h2 className="section-title">Interval</h2>
        <section className="card">
          <div className="field-row">
            <Field label="La fiecare (km)" error={errors.intervalKm}>
              <NumInput integer value={f.intervalKm} onChange={set('intervalKm')} placeholder="15000" />
            </Field>
            <Field label="La fiecare (luni)" error={errors.intervalMonths}>
              <NumInput integer value={f.intervalMonths} onChange={set('intervalMonths')} placeholder="12" />
            </Field>
          </div>
          <p className="muted small">Completează unul sau ambele. Contează ce vine primul.</p>
        </section>
        <h2 className="section-title">Ultima dată</h2>
        <section className="card">
          <div className="field-row">
            <Field label="Data">
              <input
                className="input"
                type="date"
                value={f.lastDoneDate}
                onChange={(e) => set('lastDoneDate')(e.target.value)}
              />
            </Field>
            <Field label="Kilometraj">
              <NumInput integer value={f.lastDoneOdometer} onChange={set('lastDoneOdometer')} />
            </Field>
          </div>
          <button type="button" className="btn btn-block" onClick={markDone}>
            Făcut azi{odo != null ? ` la ${formatKm(odo)}` : ''}
          </button>
          <p className="small">
            <span className={`badge status-${due.status}`}>{STATUS_LABELS[due.status]}</span> {dueText(due)}
          </p>
        </section>
        <button type="submit" className="btn btn-primary btn-block">
          Salvează
        </button>
        {original && (
          <button type="button" className="btn btn-danger btn-block" onClick={() => setConfirmDelete(true)}>
            Șterge mementoul
          </button>
        )}
      </form>
      {confirmDelete && (
        <Dialog title="Ștergi mementoul?" onClose={() => setConfirmDelete(false)}>
          <div className="btn-row">
            <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
              Anulează
            </button>
            <button type="button" className="btn btn-primary" onClick={remove}>
              Șterge
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
