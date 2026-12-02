import { useEffect, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { useRoute, match, navigate, back } from '../router.js';
import { FUEL_TYPES, FUEL_TYPE_LABELS } from '../domain/enums.js';
import { formatKm, parseDecimal, toInputNumber, toInputDate, fromInputDate } from '../domain/format.js';
import { currentOdometer } from '../domain/odometer.js';
import { newId } from '../id.js';
import { resizePhoto, imageSize } from '../photo.js';

// The Home photo is ~1170 px wide on a 3x iPhone; below this it looks soft.
const LOW_RES_WIDTH = 1000;
import { Field, NumInput, TextInput, TextArea, Select, Toggle, MoneyFields } from '../components/Fields.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Icon } from '../components/Icons.jsx';
import { ThemedImage } from '../components/ThemedImage.jsx';
import { useDueReminders } from './Reminders.jsx';
import { StorageShelf, storageSummary, STORAGE_LIST } from './Storage.jsx';
import { isUsedUp } from '../domain/storage.js';

export function Vehicles() {
  const path = useRoute();
  if (path === '/vehicle/new') return <VehicleForm />;
  const m = match('/vehicle/:id', path);
  if (m) return <VehicleForm id={m.id} />;
  return <Garage tab={path === STORAGE_LIST ? 'storage' : 'cars'} />;
}

// ---------- Garage: Cars and Storage tabs ----------

// Each tab has its own route, so Back from a car or a storage item returns to
// the tab it was opened from. Switching tabs replaces the history entry: Back
// from the Garage still goes Home.
const TABS = [
  { key: 'cars', label: 'Cars', path: '/vehicles', add: '/vehicle/new', addLabel: 'Add car' },
  { key: 'storage', label: 'Storage', path: STORAGE_LIST, add: '/storage/new', addLabel: 'Add storage item' },
];

/** Km driven since purchase; null when the purchase odometer is unknown. */
function kmDriven(v, entries) {
  const start = v.purchase?.odometer;
  const end = currentOdometer(v, entries);
  return start != null && end != null ? Math.max(0, end - start) : null;
}

function garageSummary(vehicles, entries) {
  if (vehicles.length === 0) return 'No cars yet';
  const cars = vehicles.filter((v) => v.status !== 'sold').length;
  const sold = vehicles.length - cars;
  const km = vehicles.reduce((s, v) => s + (kmDriven(v, entries) || 0), 0);
  return [`${cars} car${cars === 1 ? '' : 's'}`, sold > 0 && `${sold} sold`, km > 0 && `${formatKm(km)} together`]
    .filter(Boolean)
    .join(' · ');
}

function Garage({ tab }) {
  const { vehicles, entries, storage } = useData();
  const current = TABS.find((t) => t.key === tab);
  const counts = { cars: vehicles.length, storage: storage.filter((i) => !isUsedUp(i)).length };

  return (
    <main className="screen">
      <PageHeader
        back="#/"
        title="Garage"
        subtitle={tab === 'cars' ? garageSummary(vehicles, entries) : storageSummary(storage)}
        right={
          <a className="circle page-head-btn" href={`#${current.add}`} aria-label={current.addLabel}>
            <Icon name="plus" />
          </a>
        }
      />
      <div className="tabs" role="group" aria-label="Garage">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={t.key === tab}
            onClick={() => navigate(t.path, { replace: true })}
          >
            {t.label}
            <span className="count">{counts[t.key]}</span>
          </button>
        ))}
      </div>
      {tab === 'cars' ? <CarList /> : <StorageShelf />}
    </main>
  );
}

function CarList() {
  const { vehicles } = useData();
  const [active] = useActiveVehicle();
  const current = vehicles.filter((v) => v.status !== 'sold');
  const sold = vehicles.filter((v) => v.status === 'sold');
  // With one car there is nothing to choose, so no "On Home" tag.
  const activeId = vehicles.length > 1 && active ? active.id : null;

  return (
    <>
      {vehicles.length === 0 && <p className="empty">No cars. Add one or import a backup in Settings.</p>}
      {current.length > 0 && (
        <div className="garage-cards">
          {current.map((v) => (
            <CarCard key={v.id} vehicle={v} onHome={v.id === activeId} />
          ))}
        </div>
      )}
      {sold.length > 0 && (
        <>
          <h2 className="section-title">Sold</h2>
          <div className="garage-cards">
            {sold.map((v) => (
              <CarCard key={v.id} vehicle={v} onHome={v.id === activeId} />
            ))}
          </div>
        </>
      )}
      {activeId && (
        <p className="muted small">
          Switch the car shown on Home from its name on Home.
          {current.length === 0 && ' All cars are sold; they are shown from the archive.'}
        </p>
      )}
    </>
  );
}

/** Bike Log's garage card: the whole photo across the top at its own aspect
 * ratio, a blurred copy of it filling the card behind, and a frosted bar just
 * under the photo with the name, the odometer and a chevron. The bar only
 * overlaps the photo's bottom edge, so it never covers the car. Opens the
 * car's page. */
function CarCard({ vehicle: v, onHome }) {
  const { entries } = useData();
  const due = useDueReminders(v);
  const sold = v.status === 'sold';
  // Sold cars keep their reminders but nothing is due on them any more.
  const overdue = !sold && due.some((r) => r.due.status === 'overdue');
  const odo = currentOdometer(v, entries);
  const km = (sold && v.sale?.odometerEstimated ? '~' : '') + formatKm(odo);
  const hasPhoto = !!(v.photo || v.photoDark);
  return (
    <a
      className={`garage-card${sold ? ' garage-card-sold' : ''}${hasPhoto ? ' garage-card-has-photo' : ''}`}
      href={`#/vehicle/${encodeURIComponent(v.id)}`}
    >
      {hasPhoto ? (
        <>
          <span className="garage-card-backdrop" aria-hidden="true">
            <ThemedImage className="garage-card-blur" light={v.photo} dark={v.photoDark} />
          </span>
          <span className="garage-card-frame" data-vt="car-photo" data-vt-id={v.id}>
            <ThemedImage className="garage-card-photo" light={v.photo} dark={v.photoDark} />
          </span>
        </>
      ) : (
        <span className="garage-card-empty">
          <Icon name="vehicles" />
        </span>
      )}
      {onHome && <span className="garage-card-tag">On Home</span>}
      <span className="garage-card-glass">
        <span className="garage-card-name">
          {v.name}
          <span>{sold ? `Sold · ${km}` : km}</span>
        </span>
        {overdue && <span className="garage-card-alert" role="img" aria-label="Reminder overdue" />}
        <span className="circle circle-sm garage-card-go" aria-hidden="true">
          <Icon name="chevronRight" />
        </span>
      </span>
    </a>
  );
}

// ---------- Form ----------

const money = (p) => ({
  amount: toInputNumber(p?.price, 2),
  currency: p?.currency || 'RON',
  rateToRon: toInputNumber(p?.rateToRon, 4),
});

function toForm(v) {
  return {
    name: v?.name || '',
    make: v?.make || '',
    model: v?.model || '',
    year: v?.year != null ? String(v.year) : '',
    fuelType: v?.fuelType || 'diesel',
    tankCapacityL: toInputNumber(v?.tankCapacityL, 1),
    photo: v?.photo || null,
    photoDark: v?.photoDark || null,
    sold: v?.status === 'sold',
    purchaseDate: toInputDate(v?.purchase?.date),
    purchaseMoney: money(v?.purchase),
    purchaseOdometer: v?.purchase?.odometer != null ? String(v.purchase.odometer) : '',
    purchaseNotes: v?.purchase?.notes || '',
    saleDate: toInputDate(v?.sale?.date),
    saleMoney: money(v?.sale),
    saleOdometer: v?.sale?.odometer != null ? String(v.sale.odometer) : '',
    saleOdometerEstimated: !!v?.sale?.odometerEstimated,
    saleNotes: v?.sale?.notes || '',
  };
}

function moneyOut(m, errors, key) {
  const price = parseDecimal(m.amount);
  const currency = m.currency || 'RON';
  const rateToRon = currency === 'RON' ? null : parseDecimal(m.rateToRon);
  if (m.amount && price == null) errors[key] = 'Invalid amount.';
  if (currency !== 'RON' && price != null && rateToRon == null) errors[key] = `Enter the ${currency} → RON rate.`;
  return { price, currency, rateToRon };
}

/** Keeps the original time of day when the date did not change. */
function keepDate(original, inputValue) {
  if (original && toInputDate(original) === inputValue) return original;
  return fromInputDate(inputValue);
}

function fromForm(f, original) {
  const errors = {};
  // The name is what Home shows large; without one, the model (or make) is used.
  const name = f.name.trim() || f.model.trim() || f.make.trim();
  if (!name) errors.name = 'Enter a name, make or model.';
  const year = f.year ? parseDecimal(f.year) : null;
  if (f.year && (year == null || year < 1900 || year > 2100)) errors.year = 'Invalid year.';
  const purchaseOdometer = f.purchaseOdometer ? parseDecimal(f.purchaseOdometer) : null;
  const saleOdometer = f.saleOdometer ? parseDecimal(f.saleOdometer) : null;
  if (f.sold && purchaseOdometer != null && saleOdometer != null && saleOdometer < purchaseOdometer)
    errors.saleOdometer = 'Lower than the purchase odometer.';

  const purchase = {
    date: keepDate(original?.purchase?.date, f.purchaseDate),
    ...moneyOut(f.purchaseMoney, errors, 'purchaseMoney'),
    odometer: purchaseOdometer,
    notes: f.purchaseNotes.trim() || null,
  };
  // Sale details are kept even when "sold" is switched off, so switching it
  // back on restores them. Only `status` decides whether the sale counts.
  const sale = {
    date: keepDate(original?.sale?.date, f.saleDate),
    ...moneyOut(f.saleMoney, f.sold ? errors : {}, 'saleMoney'),
    odometer: saleOdometer,
    odometerEstimated: f.saleOdometerEstimated,
    notes: f.saleNotes.trim() || null,
  };
  const saleEmpty = sale.date == null && sale.price == null && sale.odometer == null && sale.notes == null;

  const vehicle = {
    ...(original || {}),
    id: original?.id || newId(),
    name,
    make: f.make.trim() || null,
    model: f.model.trim() || null,
    year,
    fuelType: f.fuelType,
    tankCapacityL: f.tankCapacityL ? parseDecimal(f.tankCapacityL) : null,
    status: f.sold ? 'sold' : 'active',
    purchase,
    sale: saleEmpty ? null : sale,
  };
  for (const k of ['photo', 'photoDark']) {
    if (f[k]) vehicle[k] = f[k];
    else delete vehicle[k];
  }
  // Images left by the removed animated hero (cut-out and scene): dropped on
  // save so they stop taking space in the database and the backup.
  for (const k of ['cutout', 'cutoutDark', 'scene', 'sceneDark']) delete vehicle[k];
  return { vehicle, errors };
}

function VehicleForm({ id }) {
  const data = useData();
  const original = id ? data.vehicles.find((v) => v.id === id) : null;
  const [f, setF] = useState(() => toForm(original));
  const [errors, setErrors] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [, setActive] = useActiveVehicle();
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  // Photos of an existing vehicle save as soon as they are picked or deleted,
  // on their own: the rest of the form still waits for Save.
  const setPhoto = (k) => async (v) => {
    set(k)(v);
    if (!original) return false;
    const next = { ...original };
    if (v) next[k] = v;
    else delete next[k];
    await data.saveVehicle(next);
    return true;
  };

  if (id && !original) return <NotFound />;
  const entryCount = original ? data.entries.filter((e) => e.vehicleId === original.id).length : 0;

  async function save(e) {
    e.preventDefault();
    const { vehicle, errors } = fromForm(f, original);
    setErrors(errors);
    if (Object.keys(errors).length) return;
    await data.saveVehicle(vehicle);
    if (!original) setActive(vehicle.id);
    back('/vehicles');
  }

  function toggleSold(sold) {
    setF((s) => {
      if (!sold || s.saleDate) return { ...s, sold };
      const odo = original ? currentOdometer(original, data.entries) : null;
      return {
        ...s,
        sold,
        saleDate: toInputDate(new Date().toISOString()),
        saleOdometer: s.saleOdometer || (odo != null ? String(odo) : ''),
      };
    });
  }

  async function remove() {
    await data.deleteVehicle(original.id);
    navigate('/vehicles', { replace: true });
  }

  return (
    <main className="screen">
      <PageHeader
        back="/vehicles"
        title={original ? 'Edit vehicle' : 'New vehicle'}
        subtitle={original ? original.name : 'Add a vehicle'}
      />

      <form className="form" onSubmit={save} noValidate>
        <section className="card">
          <PhotoField
            label="Photo"
            hint="Shown on Home in the light theme."
            value={f.photo}
            onChange={setPhoto('photo')}
            vtId={original?.id}
          />
          <PhotoField
            label="Photo for dark theme"
            hint="Optional. Shown instead in the dark theme, e.g. the same car on a dark background."
            value={f.photoDark}
            onChange={setPhoto('photoDark')}
            vtId={original?.id}
          />
          <Field label="Name" error={errors.name}>
            <TextInput
              value={f.name}
              onChange={set('name')}
              placeholder={f.model.trim() || f.make.trim() || 'e.g. 320d'}
            />
          </Field>
          <div className="field-row">
            <Field label="Make">
              <TextInput value={f.make} onChange={set('make')} />
            </Field>
            <Field label="Model">
              <TextInput value={f.model} onChange={set('model')} />
            </Field>
          </div>
          <div className="field-row">
            <Field label="Year" error={errors.year}>
              <NumInput integer value={f.year} onChange={set('year')} />
            </Field>
            <Field label="Fuel">
              <Select
                value={f.fuelType}
                onChange={set('fuelType')}
                options={FUEL_TYPES.map((t) => ({ value: t, label: FUEL_TYPE_LABELS[t] }))}
              />
            </Field>
          </div>
        </section>

        <h2 className="section-title">Purchase</h2>
        <section className="card">
          <div className="field-row">
            <Field label="Date">
              <input
                className="input"
                type="date"
                value={f.purchaseDate}
                onChange={(e) => set('purchaseDate')(e.target.value)}
              />
            </Field>
            <Field label="Odometer">
              <NumInput integer value={f.purchaseOdometer} onChange={set('purchaseOdometer')} />
            </Field>
          </div>
          <MoneyFields
            label="Price"
            value={f.purchaseMoney}
            onChange={set('purchaseMoney')}
            error={errors.purchaseMoney}
          />
          <Field label="Note">
            <TextArea value={f.purchaseNotes} onChange={set('purchaseNotes')} />
          </Field>
        </section>

        <h2 className="section-title">Sale</h2>
        <section className="card">
          <Toggle label="Vehicle has been sold" checked={f.sold} onChange={toggleSold} />
          {f.sold && (
            <>
              <div className="field-row">
                <Field label="Date">
                  <input
                    className="input"
                    type="date"
                    value={f.saleDate}
                    onChange={(e) => set('saleDate')(e.target.value)}
                  />
                </Field>
                <Field label="Odometer" error={errors.saleOdometer}>
                  <NumInput integer value={f.saleOdometer} onChange={set('saleOdometer')} />
                </Field>
              </div>
              <Toggle
                label="Estimated odometer"
                checked={f.saleOdometerEstimated}
                onChange={set('saleOdometerEstimated')}
              />
              <MoneyFields label="Price" value={f.saleMoney} onChange={set('saleMoney')} error={errors.saleMoney} />
              <Field label="Note">
                <TextArea value={f.saleNotes} onChange={set('saleNotes')} />
              </Field>
            </>
          )}
        </section>

        <button type="submit" className="btn btn-primary btn-block">
          Save
        </button>
        {original && (
          <button type="button" className="btn btn-danger btn-block" onClick={() => setConfirmDelete(true)}>
            Delete vehicle
          </button>
        )}
      </form>

      {confirmDelete && (
        <Dialog title="Delete vehicle?" onClose={() => setConfirmDelete(false)}>
          <p>
            Deletes “{original.name}” and all its {entryCount} entries. This can only be undone from a backup.
          </p>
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

function NotFound() {
  return (
    <main className="screen">
      <p className="empty">Vehicle not found.</p>
      <a className="btn" href="#/vehicles">
        Back to vehicles
      </a>
    </main>
  );
}

/** Photo picker with preview, delete and the stored size. */
function PhotoField({ label, hint, value, onChange, vtId }) {
  const [error, setError] = useState(null);
  const [size, setSize] = useState(null);
  const [saved, setSaved] = useState(false);
  async function change(v) {
    setSaved(false);
    setSaved(await onChange(v));
  }
  useEffect(() => {
    let live = true;
    if (value) imageSize(value).then((sz) => live && setSize(sz));
    else setSize(null);
    return () => {
      live = false;
    };
  }, [value]);

  async function onFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      setError(null);
      await change(await resizePhoto(file));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="field" role="group" aria-label={label}>
      <span className="field-label">{label}</span>
      <div className="vehicle-header">
        {/* The Garage card or the Home photo of this car shrinks into it
            (pageTransition.js). */}
        <span className="vehicle-photo" {...(value && vtId ? { 'data-vt': 'car-photo', 'data-vt-id': vtId } : {})}>
          {value && <img src={value} alt="" />}
        </span>
        <div className="btn-row">
          <label className="btn btn-small">
            {value ? 'Change' : 'Add'}
            <input type="file" accept="image/*" hidden onChange={onFile} />
          </label>
          {value && (
            <button type="button" className="btn btn-small btn-danger" onClick={() => change(null)}>
              Delete
            </button>
          )}
        </div>
      </div>
      {error && <span className="field-error">{error}</span>}
      {value && size ? (
        <span className={size.width < LOW_RES_WIDTH ? 'field-error' : 'field-hint'}>
          {saved ? 'Saved · ' : ''}Stored at {size.width} × {size.height} px
          {size.width < LOW_RES_WIDTH && '. Low resolution: pick a larger photo for a sharp Home screen.'}
        </span>
      ) : (
        <span className="field-hint">{saved ? 'Photo deleted.' : hint}</span>
      )}
    </div>
  );
}
