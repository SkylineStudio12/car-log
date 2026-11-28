import { useMemo, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { useRoute, match, back, navigate } from '../router.js';
import { ENTRY_TYPES, ENTRY_TYPE_LABELS, BRANDS, brandLabel, categoriesFor, CATEGORY_LABELS } from '../domain/enums.js';
import {
  parseDecimal,
  toInputNumber,
  toInputDateTime,
  fromInputDateTime,
  toIsoLocal,
  formatKm,
  formatDate,
} from '../domain/format.js';
import { currentOdometer, lastOdometerBefore } from '../domain/odometer.js';
import { fillThird, touch, recentStations, recentPlaces } from '../domain/refuel.js';
import { newId } from '../id.js';
import { Field, NumInput, TextInput, TextArea, Toggle, CurrencySelect, MoneyFields } from '../components/Fields.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { Icon } from '../components/Icons.jsx';

export function EntryRoute() {
  const path = useRoute();
  const { entries } = useData();
  const [vehicle] = useActiveVehicle();
  const n = match('/entry/new/:type', path);
  if (n) {
    if (!ENTRY_TYPES.includes(n.type)) return <Missing text="Tip necunoscut." />;
    if (!vehicle) return <Missing text="Adaugă întâi o mașină." href="#/vehicle/new" />;
    return <EntryForm key={path} type={n.type} vehicleId={vehicle.id} />;
  }
  const m = match('/entry/:id', path);
  const entry = m && entries.find((e) => e.id === m.id);
  if (!entry) return <Missing text="Înregistrarea nu există." />;
  return <EntryForm key={path} type={entry.type} vehicleId={entry.vehicleId} original={entry} />;
}

function Missing({ text, href = '#/' }) {
  return (
    <main className="screen">
      <p className="empty">{text}</p>
      <a className="btn" href={href}>
        Continuă
      </a>
    </main>
  );
}

const str = (n) => (n != null ? String(n) : '');

function toForm(type, e, prefillOdometer) {
  return {
    date: toInputDateTime(e?.date),
    odometer: e ? str(e.odometer) : str(prefillOdometer),
    odometerEstimated: !!e?.odometerEstimated,
    money: {
      amount: toInputNumber(e?.amount, 2),
      currency: e?.currency || 'RON',
      rateToRon: toInputNumber(e?.rateToRon, 4),
    },
    category: e?.category || '',
    brand: e?.brand || null,
    place: e?.place || '',
    notes: e?.notes || '',
    // refuel
    liters: toInputNumber(e?.liters, 2),
    unitPrice: toInputNumber(e?.unitPrice, 4),
    isFull: e ? e.isFull !== false : true,
    missedPrevious: !!e?.missedPrevious,
  };
}

function fromForm(type, f, { original, vehicleId }) {
  const errors = {};
  const date =
    original && toInputDateTime(original.date) === f.date ? original.date : fromInputDateTime(f.date) || toIsoLocal();
  const odometer = f.odometer.trim() ? parseDecimal(f.odometer) : null;
  if (f.odometer.trim() && (odometer == null || odometer < 0)) errors.odometer = 'Kilometraj invalid.';
  if (type === 'odometer' && odometer == null) errors.odometer = 'Completează kilometrajul.';

  const amount = f.money.amount.trim() ? parseDecimal(f.money.amount) : null;
  if (f.money.amount.trim() && amount == null) errors.amount = 'Sumă invalidă.';
  const currency = f.money.currency || 'RON';
  const rateToRon = currency === 'RON' ? null : parseDecimal(f.money.rateToRon);
  if (currency !== 'RON' && amount != null && rateToRon == null)
    errors.amount = `Completează cursul ${currency} → RON.`;

  if ((type === 'service' || type === 'expense') && !f.category) errors.category = 'Alege o categorie.';
  if (type === 'note' && !f.notes.trim()) errors.notes = 'Scrie nota.';

  const entry = {
    ...(original || {}),
    id: original?.id || newId(),
    vehicleId,
    type,
    date,
    odometer,
    odometerEstimated: f.odometerEstimated,
    amount: type === 'odometer' || type === 'note' ? null : amount,
    currency: type === 'odometer' || type === 'note' ? 'RON' : currency,
    rateToRon: type === 'odometer' || type === 'note' ? null : rateToRon,
    category: type === 'service' || type === 'expense' ? f.category : null,
    brand: type === 'refuel' ? f.brand : null,
    place: f.place.trim() || null,
    notes: f.notes.trim() || null,
    source: original?.source || 'app',
  };
  if (type === 'refuel') {
    entry.liters = f.liters.trim() ? parseDecimal(f.liters) : null;
    entry.unitPrice = f.unitPrice.trim() ? parseDecimal(f.unitPrice) : null;
    if (f.liters.trim() && (entry.liters == null || entry.liters <= 0)) errors.liters = 'Litri invalizi.';
    if (f.unitPrice.trim() && entry.unitPrice == null) errors.unitPrice = 'Preț invalid.';
    if (entry.liters == null && entry.amount == null) errors.liters = 'Completează litrii sau totalul.';
    entry.isFull = f.isFull;
    entry.missedPrevious = f.missedPrevious;
  }
  return { entry, errors };
}

function EntryForm({ type, vehicleId, original }) {
  const data = useData();
  const vehicle = data.vehicles.find((v) => v.id === vehicleId);
  const own = useMemo(() => data.entries.filter((e) => e.vehicleId === vehicleId), [data.entries, vehicleId]);
  const [f, setF] = useState(() => toForm(type, original, currentOdometer(vehicle, own)));
  // For an existing refuel, liters and price count as the known pair, so
  // correcting the total recomputes the price per liter.
  const [order, setOrder] = useState(() => (original?.liters != null ? ['liters', 'unitPrice'] : []));
  const [errors, setErrors] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [more, setMore] = useState(() => !!(original && (original.odometerEstimated || original.missedPrevious)));
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  const stations = useMemo(() => (type === 'refuel' ? recentStations(data.entries) : []), [type, data.entries]);
  const places = useMemo(
    () => recentPlaces(data.entries, { type, brand: type === 'refuel' ? f.brand || undefined : undefined }),
    [data.entries, type, f.brand],
  );

  // Refuel triplet: liters, unit price, total. Any two fill in the third.
  const setTriplet = (field) => (value) => {
    const nextOrder = touch(order, field);
    setOrder(nextOrder);
    setF((s) => {
      const vals = { liters: s.liters, unitPrice: s.unitPrice, total: s.money.amount, [field]: value };
      const filled = fillThird(vals, nextOrder);
      return {
        ...s,
        liters: filled.liters,
        unitPrice: filled.unitPrice,
        money: { ...s.money, amount: filled.total },
      };
    });
  };

  // Soft check: odometer lower than the last one known before this date.
  const odoValue = parseDecimal(f.odometer);
  const isoDate = fromInputDateTime(f.date);
  const prevOdo = isoDate
    ? lastOdometerBefore(
        own.filter((e) => e.id !== original?.id),
        isoDate,
      )
    : null;
  const odoWarning =
    odoValue != null && prevOdo != null && odoValue < prevOdo
      ? `Mai mic decât ultimul kilometraj cunoscut (${formatKm(prevOdo)}).`
      : null;

  async function save(e) {
    e.preventDefault();
    const { entry, errors } = fromForm(type, f, { original, vehicleId });
    setErrors(errors);
    if (Object.keys(errors).length) return;
    await data.saveEntry(entry);
    back('/');
  }

  async function remove() {
    await data.deleteEntry(original.id);
    navigate('/', { replace: true });
  }

  const pickStation = (s) => setF((x) => ({ ...x, brand: s.brand, place: s.place || '' }));
  const sameStation = (s) => s.brand === f.brand && (s.place || '') === f.place;

  return (
    <main className="screen">
      <header className="screen-header">
        <button type="button" className="circle" aria-label="Înapoi" onClick={() => back('/')}>
          <Icon name="back" />
        </button>
        <span className="muted small">{vehicle?.name}</span>
      </header>
      <h1 className="screen-title screen-title-md">{ENTRY_TYPE_LABELS[type]}</h1>

      <form className="form" onSubmit={save} noValidate>
        <section className="card">
          <Field label="Kilometraj" error={errors.odometer} hint={odoWarning}>
            <NumInput integer value={f.odometer} onChange={set('odometer')} />
          </Field>

          {type === 'refuel' && (
            <>
              <div className="field-row field-row-3">
                <Field label="Litri" error={errors.liters}>
                  <NumInput value={f.liters} onChange={setTriplet('liters')} />
                </Field>
                <Field label="Preț/L" error={errors.unitPrice}>
                  <NumInput value={f.unitPrice} onChange={setTriplet('unitPrice')} />
                </Field>
                <Field label="Total" error={errors.amount}>
                  <NumInput value={f.money.amount} onChange={setTriplet('total')} />
                </Field>
              </div>
              <Toggle label="Plin" checked={f.isFull} onChange={set('isFull')} />
            </>
          )}

          {(type === 'service' || type === 'expense') && (
            <>
              <Field group label="Categorie" error={errors.category}>
                <div className="chips">
                  {categoriesFor(type).map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="chip"
                      aria-pressed={f.category === c}
                      onClick={() => set('category')(c)}
                    >
                      {CATEGORY_LABELS[c]}
                    </button>
                  ))}
                </div>
              </Field>
              <MoneyFields label="Sumă" value={f.money} onChange={set('money')} error={errors.amount} />
            </>
          )}
          <Field label="Data și ora">
            <input
              className="input"
              type="datetime-local"
              value={f.date}
              onChange={(e) => set('date')(e.target.value)}
            />
          </Field>
        </section>

        {type === 'refuel' && (
          <section className="card">
            {stations.length > 0 && (
              <Field group label="Recente">
                <div className="chips">
                  {stations.map((s) => (
                    <button
                      key={`${s.brand}|${s.place}`}
                      type="button"
                      className="chip"
                      aria-pressed={sameStation(s)}
                      onClick={() => pickStation(s)}
                    >
                      {[s.brand && brandLabel(s.brand), s.place].filter(Boolean).join(' · ')}
                    </button>
                  ))}
                </div>
              </Field>
            )}
            <Field group label="Benzinărie">
              <div className="chips">
                {BRANDS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    className="chip"
                    aria-pressed={f.brand === b}
                    onClick={() => set('brand')(f.brand === b ? null : b)}
                  >
                    {brandLabel(b)}
                  </button>
                ))}
              </div>
            </Field>
            <PlaceField value={f.place} onChange={set('place')} places={places} />
            <div className="field-row">
              <Field label="Monedă">
                <CurrencySelect value={f.money.currency} onChange={(c) => set('money')({ ...f.money, currency: c })} />
              </Field>
              {f.money.currency !== 'RON' && (
                <Field label={`Curs ${f.money.currency} → RON`}>
                  <NumInput value={f.money.rateToRon} onChange={(r) => set('money')({ ...f.money, rateToRon: r })} />
                </Field>
              )}
            </div>
          </section>
        )}

        <section className="card">
          {type !== 'refuel' && <PlaceField value={f.place} onChange={set('place')} places={places} />}
          <Field label="Note" error={errors.notes}>
            <TextArea value={f.notes} onChange={set('notes')} rows={type === 'note' ? 5 : 2} />
          </Field>
          {more ? (
            <>
              <Toggle label="Kilometraj estimat" checked={f.odometerEstimated} onChange={set('odometerEstimated')} />
              {type === 'refuel' && (
                <Toggle
                  label="Am sărit o alimentare înainte de aceasta"
                  checked={f.missedPrevious}
                  onChange={set('missedPrevious')}
                />
              )}
            </>
          ) : (
            <button type="button" className="btn btn-small" onClick={() => setMore(true)}>
              Mai multe opțiuni
            </button>
          )}
        </section>

        <button type="submit" className="btn btn-primary btn-block">
          Salvează
        </button>
        {original && (
          <>
            <button type="button" className="btn btn-danger btn-block" onClick={() => setConfirmDelete(true)}>
              Șterge
            </button>
            <p className="muted small">
              {original.source === 'mycar-import' ? 'Importată din My Car.' : 'Adăugată în aplicație.'}{' '}
              {formatDate(original.date)}
            </p>
          </>
        )}
      </form>

      {confirmDelete && (
        <Dialog title="Ștergi înregistrarea?" onClose={() => setConfirmDelete(false)}>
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

function PlaceField({ value, onChange, places }) {
  const id = 'places-list';
  return (
    <Field label="Locație">
      <TextInput value={value} onChange={onChange} list={id} autoComplete="off" />
      <datalist id={id}>
        {places.slice(0, 30).map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
    </Field>
  );
}
