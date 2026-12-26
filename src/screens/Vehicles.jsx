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
import { Field, NumInput, TextInput, TextArea, Select, Toggle, MoneyFields, DateInput } from '../components/Fields.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Icon } from '../components/Icons.jsx';
import { SaveButton } from '../components/SaveButton.jsx';
import { useHomePicture, setHomePicture, coverHome } from '../cover.js';
import { ThemedImage } from '../components/ThemedImage.jsx';
import { useDueReminders } from './Reminders.jsx';
import { StorageShelf, storageSummary, STORAGE_LIST } from './Storage.jsx';
import { isUsedUp } from '../domain/storage.js';

export function Vehicles() {
  const path = useRoute();
  // Keyed by route: going from one car's form to another's (or from New)
  // starts over instead of keeping the last car's fields.
  if (path === '/vehicle/new') return <VehicleForm key="new" />;
  const m = match('/vehicle/:id', path);
  if (m) return <VehicleForm key={m.id} id={m.id} />;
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
          <a className="circle" href={`#${current.add}`} aria-label={current.addLabel}>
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
            {t.label} {counts[t.key]}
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
  const hasPhoto = useHomePicture() === 'photo' && !!(v.photo || v.photoDark);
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
        <img className="garage-card-cover" src={coverHome} alt="" />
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
  const [active, setActive] = useActiveVehicle();
  // A new vehicle goes on Home once added, unless switched off in the header.
  const [showOnHome, setShowOnHome] = useState(true);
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
    if (!original && (showOnHome || data.vehicles.length === 0)) setActive(vehicle.id);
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
        title={original ? original.name : 'New vehicle'}
        subtitle={original ? editSubtitle(original) : 'Add a vehicle to your garage.'}
        right={
          <HomeButton
            original={original}
            count={data.vehicles.length}
            onHome={original ? active?.id === original.id : showOnHome}
            onToggle={original ? () => setActive(original.id) : () => setShowOnHome((on) => !on)}
          />
        }
      />

      <form className="form veh-form" onSubmit={save} noValidate>
        <section className="card set-card">
          <CardTitle>Photos</CardTitle>
          <PictureChoice hasPhoto={!!(f.photo || f.photoDark)} />
          <PhotoRow
            title="Main photo"
            sub="Light theme"
            value={f.photo}
            onChange={setPhoto('photo')}
            vtId={original?.id}
          />
          <PhotoRow
            title="Dark theme"
            sub="Optional"
            value={f.photoDark}
            onChange={setPhoto('photoDark')}
            vtId={original?.id}
          />
          <p className="muted small">
            The dark theme photo replaces the main one in the dark theme, e.g. the same car on a dark background.
            {original && ' Photo changes save right away.'}
          </p>
        </section>

        <section className="card set-card">
          <CardTitle>Vehicle details</CardTitle>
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

        <section className="card set-card">
          <CardTitle>Purchase</CardTitle>
          <div className="field-row">
            <Field label="Date">
              <DateInput value={f.purchaseDate} onChange={set('purchaseDate')} />
            </Field>
            <Field label="Odometer">
              <NumInput
                integer
                value={f.purchaseOdometer}
                onChange={set('purchaseOdometer')}
                placeholder="e.g. 120000 km"
              />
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

        <section className="card set-card">
          <CardTitle>Sale</CardTitle>
          <div className="set-toggle">
            <Toggle label="Vehicle has been sold" checked={f.sold} onChange={toggleSold} />
          </div>
          {f.sold && (
            <>
              <div className="field-row">
                <Field label="Date">
                  <DateInput value={f.saleDate} onChange={set('saleDate')} />
                </Field>
                <Field label="Odometer" error={errors.saleOdometer}>
                  <NumInput integer value={f.saleOdometer} onChange={set('saleOdometer')} />
                </Field>
              </div>
              <div className="set-toggle">
                <Toggle
                  label="Estimated odometer"
                  checked={f.saleOdometerEstimated}
                  onChange={set('saleOdometerEstimated')}
                />
              </div>
              <MoneyFields label="Price" value={f.saleMoney} onChange={set('saleMoney')} error={errors.saleMoney} />
              <Field label="Note">
                <TextArea value={f.saleNotes} onChange={set('saleNotes')} />
              </Field>
            </>
          )}
        </section>

        <SaveButton>{original ? 'Save' : 'Add vehicle'}</SaveButton>
        {original && (
          <button type="button" className="btn btn-block veh-delete" onClick={() => setConfirmDelete(true)}>
            <Icon name="trash" />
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
            <button type="button" className="btn btn-delete" onClick={remove}>
              Delete
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

/** "Sold · BMW 320d 2015"; "Edit details and photos." when there is nothing to say. */
function editSubtitle(v) {
  const what = [v.make, v.model, v.year].filter(Boolean).join(' ');
  return [v.status === 'sold' && 'Sold', what].filter(Boolean).join(' · ') || 'Edit details and photos.';
}

/** Top right: which car Home shows, filled while on. For a new vehicle it
 * says whether the car goes on Home once added (asked only when there are
 * other cars; the first car is on Home anyway). For an existing one it puts
 * the car on Home at once, like the switcher on Home (shown only when there
 * is more than one car, as the Garage's "On Home" tag). */
function HomeButton({ original, count, onHome, onToggle }) {
  if (original ? count < 2 : count < 1) return null;
  let label = 'Show on Home after adding';
  if (original) label = onHome ? 'Shown on Home' : 'Show on Home';
  return (
    <button
      type="button"
      className="circle veh-home"
      aria-label={label}
      title={label}
      aria-pressed={onHome}
      onClick={onToggle}
    >
      <Icon name="bookmark" />
    </button>
  );
}

function CardTitle({ children }) {
  return (
    <div className="set-head">
      <h2 className="set-title">{children}</h2>
    </div>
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

/** What Home and the Garage show: the covered car or the car's own photo. */
function PictureChoice({ hasPhoto }) {
  const picture = useHomePicture();
  return (
    <div className="segmented" role="group" aria-label="Picture on Home">
      {[
        ['cover', 'Covered car'],
        ['photo', 'My photo'],
      ].map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={(hasPhoto ? picture : 'cover') === key}
          disabled={key === 'photo' && !hasPhoto}
          onClick={() => setHomePicture(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** One photo: thumbnail, title, the stored size, then change and delete
 * (Add while there is none). */
function PhotoRow({ title, sub, value, onChange, vtId }) {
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

  const lowRes = value && size && size.width < LOW_RES_WIDTH;
  let meta = null;
  if (value && size) meta = `${saved ? 'Saved · ' : ''}${size.width} × ${size.height} px`;
  else if (!value && saved) meta = 'Photo deleted';
  const picker = <input type="file" accept="image/*" hidden onChange={onFile} />;
  const what = title.toLowerCase();

  return (
    <div className="veh-photo" role="group" aria-label={title}>
      <div className="veh-photo-row">
        {/* The Garage card or the Home photo of this car shrinks into it
            (pageTransition.js). */}
        <span className="veh-thumb" {...(value && vtId ? { 'data-vt': 'car-photo', 'data-vt-id': vtId } : {})}>
          {value ? <img src={value} alt="" /> : <Icon name="camera" />}
        </span>
        <span className="veh-photo-text">
          <span className="veh-photo-title">{title}</span>
          <span className="veh-photo-sub">{sub}</span>
          {meta && (
            <span className={lowRes ? 'veh-photo-meta veh-photo-low' : 'veh-photo-meta'} title="Stored size">
              {meta}
            </span>
          )}
        </span>
        {value ? (
          <span className="veh-photo-btns">
            <label className="circle circle-sm veh-icon-btn" aria-label={`Change ${what}`} title={`Change ${what}`}>
              <Icon name="edit" />
              {picker}
            </label>
            <button
              type="button"
              className="circle circle-sm veh-icon-btn veh-icon-danger"
              aria-label={`Delete ${what}`}
              title={`Delete ${what}`}
              onClick={() => change(null)}
            >
              <Icon name="trash" />
            </button>
          </span>
        ) : (
          <label className="btn btn-small set-pill veh-add" aria-label={`Add ${what}`}>
            <Icon name="plus" />
            Add
            {picker}
          </label>
        )}
      </div>
      {error && <span className="field-error">{error}</span>}
      {lowRes && <span className="field-error">Low resolution: pick a larger photo for a sharp Home screen.</span>}
    </div>
  );
}
