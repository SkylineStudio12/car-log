import { useEffect, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { useRoute, match, navigate, back } from '../router.js';
import { FUEL_TYPES, FUEL_TYPE_LABELS } from '../domain/enums.js';
import { formatKm, formatDate, parseDecimal, toInputNumber, toInputDate, fromInputDate } from '../domain/format.js';
import { currentOdometer } from '../domain/odometer.js';
import { newId } from '../id.js';
import { resizePhoto, imageSize } from '../photo.js';

// The Home photo is ~1170 px wide on a 3x iPhone; below this it looks soft.
const LOW_RES_WIDTH = 1000;
import { Field, NumInput, TextInput, TextArea, Select, Toggle, MoneyFields } from '../components/Fields.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { Icon } from '../components/Icons.jsx';
import { ThemedImage } from '../components/ThemedImage.jsx';

export function Vehicles() {
  const path = useRoute();
  if (path === '/vehicle/new') return <VehicleForm />;
  const m = match('/vehicle/:id', path);
  if (m) return <VehicleForm id={m.id} />;
  return <VehicleList />;
}

function VehicleList() {
  const { vehicles, entries } = useData();
  const [active] = useActiveVehicle();
  const current = vehicles.filter((v) => v.status !== 'sold');
  const sold = vehicles.filter((v) => v.status === 'sold');

  const row = (v) => (
    <li key={v.id}>
      <a className="row" href={`#/vehicle/${encodeURIComponent(v.id)}`}>
        <span className="vehicle-photo">
          <ThemedImage light={v.photo || v.cutout} dark={v.photoDark || v.cutoutDark} />
        </span>
        <span className="row-main">
          <span className="row-title">
            {v.name} {active && active.id === v.id && <span className="badge">selected</span>}
          </span>
          <span className="row-sub">
            {[v.make, v.model, v.year].filter(Boolean).join(' · ')}
            {v.status === 'sold' && v.sale?.date ? ` · sold ${formatDate(v.sale.date)}` : ''}
          </span>
        </span>
        <span className="row-end small muted">{formatKm(currentOdometer(v, entries))}</span>
      </a>
    </li>
  );

  return (
    <main className="screen">
      <header className="screen-header">
        <a className="circle" href="#/" aria-label="Home">
          <Icon name="back" />
        </a>
        <a className="circle" href="#/vehicle/new" aria-label="Add vehicle">
          <Icon name="plus" />
        </a>
      </header>
      <h1 className="screen-title">Vehicles</h1>
      {vehicles.length === 0 && <p className="empty">No vehicles. Add one or import a backup in Settings.</p>}
      {current.length > 0 && <ul className="list">{current.map(row)}</ul>}
      {sold.length > 0 && (
        <>
          <h2 className="section-title">Archive (sold)</h2>
          <ul className="list">{sold.map(row)}</ul>
        </>
      )}
      {vehicles.length > 1 && active && (
        <p className="muted small">
          Switch the vehicle shown on Home from the card on Home.
          {current.length === 0 && ' All vehicles are sold; they are shown from the archive.'}
        </p>
      )}
    </main>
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
    cutout: v?.cutout || null,
    cutoutDark: v?.cutoutDark || null,
    scene: v?.scene || null,
    sceneDark: v?.sceneDark || null,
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
  if (!f.name.trim()) errors.name = 'Name is required.';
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
    name: f.name.trim(),
    make: f.make.trim() || null,
    model: f.model.trim() || null,
    year,
    fuelType: f.fuelType,
    tankCapacityL: f.tankCapacityL ? parseDecimal(f.tankCapacityL) : null,
    status: f.sold ? 'sold' : 'active',
    purchase,
    sale: saleEmpty ? null : sale,
  };
  for (const k of ['photo', 'photoDark', 'cutout', 'cutoutDark', 'scene', 'sceneDark']) {
    if (f[k]) vehicle[k] = f[k];
    else delete vehicle[k];
  }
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
      <header className="screen-header">
        <button type="button" className="circle" aria-label="Back" onClick={() => back('/vehicles')}>
          <Icon name="back" />
        </button>
        <span />
      </header>
      <h1 className="screen-title screen-title-md">{original ? 'Edit vehicle' : 'New vehicle'}</h1>

      <form className="form" onSubmit={save} noValidate>
        <section className="card">
          <PhotoField label="Photo" hint="Shown on Home in the light theme." value={f.photo} onChange={set('photo')} />
          <PhotoField
            label="Photo for dark theme"
            hint="Optional. Shown instead in the dark theme, e.g. the same car on a dark background."
            value={f.photoDark}
            onChange={set('photoDark')}
          />
          <PhotoField
            label="Car cut-out"
            hint="Optional. The car alone on a transparent background (PNG). With it, Home shows the car over the scene below, animated on scroll."
            value={f.cutout}
            onChange={set('cutout')}
            alpha
          />
          <PhotoField
            label="Car cut-out for dark theme"
            hint="Optional. Transparent PNG used in the dark theme."
            value={f.cutoutDark}
            onChange={set('cutoutDark')}
            alpha
          />
          <PhotoField
            label="Scene"
            hint="Optional. The empty background the cut-out stands in."
            value={f.scene}
            onChange={set('scene')}
          />
          <PhotoField
            label="Scene for dark theme"
            hint="Optional. Background used in the dark theme."
            value={f.sceneDark}
            onChange={set('sceneDark')}
          />
          <Field label="Name" error={errors.name}>
            <TextInput value={f.name} onChange={set('name')} placeholder="e.g. BMW" />
          </Field>
          <div className="field-row">
            <Field label="Make">
              <TextInput value={f.make} onChange={set('make')} />
            </Field>
            <Field label="Model">
              <TextInput value={f.model} onChange={set('model')} />
            </Field>
          </div>
          <div className="field-row field-row-3">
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
            <Field label="Tank (L)">
              <NumInput value={f.tankCapacityL} onChange={set('tankCapacityL')} />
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
function PhotoField({ label, hint, value, onChange, alpha = false }) {
  const [error, setError] = useState(null);
  const [size, setSize] = useState(null);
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
      onChange(await resizePhoto(file, undefined, undefined, { alpha }));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="field" role="group" aria-label={label}>
      <span className="field-label">{label}</span>
      <div className="vehicle-header">
        <span className="vehicle-photo">{value && <img src={value} alt="" />}</span>
        <div className="btn-row">
          <label className="btn btn-small">
            {value ? 'Change' : 'Add'}
            <input type="file" accept="image/*" hidden onChange={onFile} />
          </label>
          {value && (
            <button type="button" className="btn btn-small btn-danger" onClick={() => onChange(null)}>
              Delete
            </button>
          )}
        </div>
      </div>
      {error && <span className="field-error">{error}</span>}
      {value && size ? (
        <span className={size.width < LOW_RES_WIDTH ? 'field-error' : 'field-hint'}>
          Stored at {size.width} × {size.height} px
          {size.width < LOW_RES_WIDTH && '. Low resolution: pick a larger photo for a sharp Home screen.'}
        </span>
      ) : (
        <span className="field-hint">{hint}</span>
      )}
    </div>
  );
}
