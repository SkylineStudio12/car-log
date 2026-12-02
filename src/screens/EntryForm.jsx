import { useMemo, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { useRoute, match, back, navigate } from '../router.js';
import {
  ENTRY_TYPES,
  ENTRY_TYPE_LABELS,
  BRANDS,
  brandLabel,
  CATEGORY_LABELS,
  COST_CATEGORIES,
  isCostType,
  typeForCategory,
} from '../domain/enums.js';
import {
  parseDecimal,
  toInputNumber,
  toInputDateTime,
  fromInputDateTime,
  toIsoLocal,
  formatKm,
  formatDate,
  formatDateTime,
  formatNumber,
} from '../domain/format.js';
import { currentOdometer, lastOdometerBefore } from '../domain/odometer.js';
import { fillThird, touch, recentStations, recentPlaces, lastUnitPrice, REFUEL_FIELDS } from '../domain/refuel.js';
import { newId } from '../id.js';
import { takeDraft, applyDraft } from '../voice/draft.js';
import { available, isUsedUp, UNIT_LABELS } from '../domain/storage.js';
import { Field, NumInput, Toggle, CurrencySelect } from '../components/Fields.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { Icon } from '../components/Icons.jsx';
import { ThemedImage } from '../components/ThemedImage.jsx';
import heroRefuelLight from '../assets/hero-refuel-light.webp';
import heroRefuelDark from '../assets/hero-refuel-dark.webp';
import heroServiceLight from '../assets/hero-service-light.webp';
import heroServiceDark from '../assets/hero-service-dark.webp';
import heroExpenseLight from '../assets/hero-expense-light.webp';
import heroExpenseDark from '../assets/hero-expense-dark.webp';
import heroNoteDark from '../assets/hero-note-dark.webp';

// Header art per entry type (bundled), light and dark theme versions. A type
// with only one version uses it in both themes; a type with none (odometer,
// for now) falls back to the zoomed vehicle photo.
const HERO_ART = {
  refuel: { light: heroRefuelLight, dark: heroRefuelDark },
  service: { light: heroServiceLight, dark: heroServiceDark },
  expense: { light: heroExpenseLight, dark: heroExpenseDark },
  note: { dark: heroNoteDark },
};

export function EntryRoute() {
  const path = useRoute();
  const { entries } = useData();
  const [vehicle] = useActiveVehicle();
  const n = match('/entry/new/:type', path);
  if (n) {
    // Services and expenses are added as one "Cost"; old links still work.
    const type = isCostType(n.type) ? 'cost' : n.type;
    if (type !== 'cost' && !ENTRY_TYPES.includes(type)) return <Missing text="Unknown type." />;
    if (!vehicle) return <Missing text="Add a vehicle first." href="#/vehicle/new" />;
    return <EntryForm key={path} type={type} vehicleId={vehicle.id} />;
  }
  const m = match('/entry/:id', path);
  const entry = m && entries.find((e) => e.id === m.id);
  if (!entry) return <Missing text="Entry not found." />;
  return <EntryForm key={path} type={entry.type} vehicleId={entry.vehicleId} original={entry} />;
}

function Missing({ text, href = '#/' }) {
  return (
    <main className="screen">
      <p className="empty">{text}</p>
      <a className="btn" href={href}>
        Continue
      </a>
    </main>
  );
}

const str = (n) => (n != null ? String(n) : '');

// Entry types with the card layout and the read-only view.
const CARD_TYPES = ['refuel', 'service', 'expense', 'odometer', 'note'];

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
    // costs: parts and consumables taken from storage
    used: (e?.usedFromStorage || []).map((u) => ({ itemId: u.itemId, quantity: toInputNumber(u.quantity, 3) })),
  };
}

function fromForm(type, f, { original, vehicleId, storageLimit }) {
  const errors = {};
  const date =
    original && toInputDateTime(original.date) === f.date ? original.date : fromInputDateTime(f.date) || toIsoLocal();
  const odometer = f.odometer.trim() ? parseDecimal(f.odometer) : null;
  if (f.odometer.trim() && (odometer == null || odometer < 0)) errors.odometer = 'Invalid odometer.';
  if (type === 'odometer' && odometer == null) errors.odometer = 'Enter the odometer.';

  const amount = f.money.amount.trim() ? parseDecimal(f.money.amount) : null;
  if (f.money.amount.trim() && amount == null) errors.amount = 'Invalid amount.';
  const currency = f.money.currency || 'RON';
  const rateToRon = currency === 'RON' ? null : parseDecimal(f.money.rateToRon);
  if (currency !== 'RON' && amount != null && rateToRon == null) errors.amount = `Enter the ${currency} → RON rate.`;

  if ((type === 'service' || type === 'expense') && !f.category) errors.category = 'Choose a category.';
  if (type === 'note' && !f.notes.trim()) errors.notes = 'Write the note.';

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
  delete entry.usedFromStorage;
  if (type === 'service' || type === 'expense') {
    const used = [];
    for (const u of f.used || []) {
      if (!u.itemId) continue;
      const q = parseDecimal(u.quantity);
      if (!(q > 0)) {
        errors.used = 'Enter how much you used.';
        continue;
      }
      const max = storageLimit ? storageLimit(u.itemId) : Infinity;
      if (q > max + 1e-9) errors.used = `Only ${formatNumber(max, 2, 0)} left of that item.`;
      used.push({ itemId: u.itemId, quantity: q });
    }
    if (used.length) entry.usedFromStorage = used;
  }
  if (type === 'refuel') {
    entry.liters = f.liters.trim() ? parseDecimal(f.liters) : null;
    entry.unitPrice = f.unitPrice.trim() ? parseDecimal(f.unitPrice) : null;
    if (f.liters.trim() && (entry.liters == null || entry.liters <= 0)) errors.liters = 'Invalid liters.';
    if (f.unitPrice.trim() && entry.unitPrice == null) errors.unitPrice = 'Invalid price.';
    if (entry.liters == null && entry.amount == null) errors.liters = 'Enter the liters or the total.';
    entry.isFull = f.isFull;
    entry.missedPrevious = f.missedPrevious;
  }
  return { entry, errors };
}

function EntryForm({ type, vehicleId, original }) {
  const data = useData();
  const vehicle = data.vehicles.find((v) => v.id === vehicleId);
  const own = useMemo(() => data.entries.filter((e) => e.vehicleId === vehicleId), [data.entries, vehicleId]);
  // A new entry opened by voice entry starts from the spoken draft.
  const [init] = useState(() => {
    const form = toForm(type, original, currentOdometer(vehicle, own));
    const voice = original ? null : takeDraft(type);
    if (voice) return { voice, ...applyDraft(form, voice.draft) };
    // For an existing refuel, liters and price count as the known pair, so
    // correcting the total recomputes the price per liter.
    return { voice: null, form, order: original?.liters != null ? ['liters', 'unitPrice'] : [] };
  });
  const [f, setF] = useState(init.form);
  const [order, setOrder] = useState(init.order);
  const [errors, setErrors] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [more, setMore] = useState(() => !!(original && (original.odometerEstimated || original.missedPrevious)));
  // Refuels, services and expenses open read-only; Edit switches to the
  // form. New entries start in it.
  const [editing, setEditing] = useState(() => !original || !CARD_TYPES.includes(type));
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
      ? `Lower than the last known odometer (${formatKm(prevOdo)}).`
      : null;

  const voiceBanner = init.voice && (
    <div className="banner voice-banner">
      <Icon name="mic" />
      <span>
        Filled in from your voice note. Check it and save.
        <span className="voice-banner-heard">“{init.voice.transcript}”</span>
      </span>
    </div>
  );

  async function save(e) {
    e.preventDefault();
    // A cost is stored as a service or an expense, decided by its category.
    const storedType = isCostType(type) ? typeForCategory(f.category, original?.type) : type;
    const storageLimit = (itemId) => {
      const it = data.storage.find((i) => i.id === itemId);
      return it ? available(it, original?.usedFromStorage) : 0;
    };
    const { entry, errors } = fromForm(storedType, f, { original, vehicleId, storageLimit });
    setErrors(errors);
    if (Object.keys(errors).length) return;
    await data.saveEntry(entry);
    if (original && CARD_TYPES.includes(type)) setEditing(false);
    else back('/');
  }

  function startEdit() {
    setF(toForm(type, original, null));
    setOrder(original?.liters != null ? ['liters', 'unitPrice'] : []);
    setErrors({});
    setEditing(true);
  }

  function cancelEdit() {
    setErrors({});
    setEditing(false);
  }

  async function remove() {
    await data.deleteEntry(original.id);
    navigate('/', { replace: true });
  }

  // Picking a recent station also fills in the price per liter last paid
  // there (when the price is still empty), so typing the total is enough.
  const pickStation = (s) => {
    const price = f.unitPrice.trim() ? null : lastUnitPrice(own, s);
    const nextOrder = price != null ? touch(order, 'unitPrice') : order;
    if (price != null) setOrder(nextOrder);
    setF((x) => {
      const base = { ...x, brand: s.brand, place: s.place || '' };
      if (price == null) return base;
      const vals = { liters: x.liters, unitPrice: toInputNumber(price, 3), total: x.money.amount };
      const filled = fillThird(vals, nextOrder);
      return {
        ...base,
        liters: filled.liters,
        unitPrice: filled.unitPrice,
        money: { ...x.money, amount: filled.total },
      };
    });
  };
  const sameStation = (s) => s.brand === f.brand && (s.place || '') === f.place;

  const deleteDialog = confirmDelete && (
    <Dialog title="Delete entry?" onClose={() => setConfirmDelete(false)}>
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={remove}>
          Delete
        </button>
      </div>
    </Dialog>
  );

  if (isCostType(type) && !editing) {
    return (
      <main className="screen">
        <CostView entry={original} vehicle={vehicle} onEdit={startEdit} onDelete={() => setConfirmDelete(true)} />
        {deleteDialog}
      </main>
    );
  }

  if (isCostType(type)) {
    const artType = f.category ? typeForCategory(f.category, original?.type) : 'expense';
    return (
      <main className="screen">
        <EntryHero
          vehicle={vehicle}
          title="Cost"
          subtitle={original ? `Editing · ${formatDate(original.date)}` : 'Add a cost'}
          art={HERO_ART[artType]}
        />
        <form className="form" onSubmit={save} noValidate>
          {voiceBanner}
          <section className="card entry-card">
            <OdometerRow value={f.odometer} onChange={set('odometer')} />
            {(errors.odometer || odoWarning) && (
              <span className={errors.odometer ? 'field-error' : 'field-hint'}>{errors.odometer || odoWarning}</span>
            )}
            <div className="form-block" role="group" aria-label="Category">
              <span className="form-block-label">
                <Icon name={artType} /> Category
              </span>
              <div className="chips">
                {COST_CATEGORIES.map((c) => (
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
              {errors.category && <span className="field-error">{errors.category}</span>}
            </div>
            <div className="trio trio-one">
              <TrioTile
                icon="card"
                label={`Amount ${f.money.currency}`}
                value={f.money.amount}
                onChange={(v) => set('money')({ ...f.money, amount: v })}
                hot
              />
            </div>
            {errors.amount && <span className="field-error">{errors.amount}</span>}
            <DateRowInput value={f.date} onChange={set('date')} />
          </section>

          <FromStorage
            rows={f.used}
            onChange={set('used')}
            storage={data.storage}
            originalUsed={original?.usedFromStorage}
            error={errors.used}
          />

          <section className="card entry-card">
            <PlaceInput value={f.place} onChange={set('place')} places={places} placeholder="Garage, shop or city" />
            <NoteInput value={f.notes} onChange={set('notes')} />
            <button
              type="button"
              className="form-row form-disclosure"
              aria-expanded={more}
              onClick={() => setMore(!more)}
            >
              <Icon name="sliders" />
              <span className="form-row-label">More options</span>
              <Icon name="chevron" />
            </button>
            {more && (
              <div className="form-more">
                <div className="field-row">
                  <Field label="Currency">
                    <CurrencySelect
                      value={f.money.currency}
                      onChange={(c) => set('money')({ ...f.money, currency: c })}
                    />
                  </Field>
                  {f.money.currency !== 'RON' && (
                    <Field label={`Rate ${f.money.currency} → RON`}>
                      <NumInput
                        value={f.money.rateToRon}
                        onChange={(r) => set('money')({ ...f.money, rateToRon: r })}
                      />
                    </Field>
                  )}
                </div>
                <Toggle label="Estimated odometer" checked={f.odometerEstimated} onChange={set('odometerEstimated')} />
              </div>
            )}
          </section>

          <div className="entry-actions">
            {original && (
              <button type="button" className="btn" onClick={cancelEdit}>
                Cancel
              </button>
            )}
            <button type="submit" className="btn btn-primary">
              Save
            </button>
          </div>
        </form>
        {deleteDialog}
      </main>
    );
  }

  if (type === 'refuel' && !editing) {
    return (
      <main className="screen">
        <RefuelView entry={original} vehicle={vehicle} onEdit={startEdit} onDelete={() => setConfirmDelete(true)} />
        {deleteDialog}
      </main>
    );
  }

  if (type === 'refuel') {
    // The value the app worked out from the other two gets the accent.
    const computed =
      order.length === 2 && [f.liters, f.unitPrice, f.money.amount].every((v) => parseDecimal(v) != null)
        ? REFUEL_FIELDS.find((k) => !order.includes(k))
        : null;
    return (
      <main className="screen">
        <EntryHero
          vehicle={vehicle}
          title="Refuel"
          subtitle={original ? `Editing · ${formatDate(original.date)}` : 'Add a fuel entry'}
          art={HERO_ART.refuel}
        />
        <form className="form" onSubmit={save} noValidate>
          {voiceBanner}
          <section className="card entry-card">
            <OdometerRow value={f.odometer} onChange={set('odometer')} />
            {(errors.odometer || odoWarning) && (
              <span className={errors.odometer ? 'field-error' : 'field-hint'}>{errors.odometer || odoWarning}</span>
            )}
            <div className="trio">
              <TrioTile
                icon="refuel"
                label="Liters"
                value={f.liters}
                onChange={setTriplet('liters')}
                hot={computed === 'liters'}
              />
              <TrioTile
                icon="coins"
                label="Price / L"
                value={f.unitPrice}
                onChange={setTriplet('unitPrice')}
                hot={computed === 'unitPrice'}
              />
              <TrioTile
                icon="card"
                label={`Total ${f.money.currency}`}
                value={f.money.amount}
                onChange={setTriplet('total')}
                hot={computed === 'total'}
              />
            </div>
            {(errors.liters || errors.unitPrice || errors.amount) && (
              <span className="field-error">{errors.liters || errors.unitPrice || errors.amount}</span>
            )}
            <label className="toggle form-row">
              <Icon name="refuel" />
              <span className="form-row-label">Full tank</span>
              <input type="checkbox" checked={f.isFull} onChange={(e) => set('isFull')(e.target.checked)} />
            </label>
            <label className="form-row form-row-line">
              <Icon name="calendar" />
              <span className="form-row-label">Date and time</span>
              <span className="form-row-value">{formatDateTime(fromInputDateTime(f.date))}</span>
              <input
                className="form-row-overlay"
                type="datetime-local"
                value={f.date}
                onChange={(e) => set('date')(e.target.value)}
                aria-label="Date and time"
              />
            </label>
          </section>

          <section className="card entry-card">
            {stations.length > 0 && (
              <div className="form-block" role="group" aria-label="Recent stations">
                <span className="form-block-label">
                  <Icon name="reminders" /> Recent
                </span>
                <div className="chips">
                  {stations.map((st) => (
                    <button
                      key={`${st.brand}|${st.place}`}
                      type="button"
                      className="chip"
                      aria-pressed={sameStation(st)}
                      onClick={() => pickStation(st)}
                    >
                      {[st.brand && brandLabel(st.brand), st.place].filter(Boolean).join(' · ')}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <label className="form-field">
              <Icon name="pin" />
              <span className="form-field-body">
                <span className="form-field-label">Place</span>
                <input
                  className="form-field-input"
                  type="text"
                  value={f.place}
                  onChange={(e) => set('place')(e.target.value)}
                  list="places-list"
                  autoComplete="off"
                  placeholder="City or station"
                />
              </span>
              <datalist id="places-list">
                {places.slice(0, 30).map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </label>
            <label className="form-field">
              <Icon name="note" />
              <span className="form-field-body">
                <span className="form-field-label">Note</span>
                <textarea
                  className="form-field-input"
                  rows={2}
                  value={f.notes}
                  onChange={(e) => set('notes')(e.target.value)}
                  placeholder="Add a note…"
                />
              </span>
            </label>
            <button
              type="button"
              className="form-row form-disclosure"
              aria-expanded={more}
              onClick={() => setMore(!more)}
            >
              <Icon name="sliders" />
              <span className="form-row-label">More options</span>
              <Icon name="chevron" />
            </button>
            {more && (
              <div className="form-more">
                <div className="form-block" role="group" aria-label="Station">
                  <span className="form-block-label">Station</span>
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
                </div>
                <div className="field-row">
                  <Field label="Currency">
                    <CurrencySelect
                      value={f.money.currency}
                      onChange={(c) => set('money')({ ...f.money, currency: c })}
                    />
                  </Field>
                  {f.money.currency !== 'RON' && (
                    <Field label={`Rate ${f.money.currency} → RON`}>
                      <NumInput
                        value={f.money.rateToRon}
                        onChange={(r) => set('money')({ ...f.money, rateToRon: r })}
                      />
                    </Field>
                  )}
                </div>
                <Toggle label="Estimated odometer" checked={f.odometerEstimated} onChange={set('odometerEstimated')} />
                <Toggle
                  label="I missed logging a refuel before this one"
                  checked={f.missedPrevious}
                  onChange={set('missedPrevious')}
                />
              </div>
            )}
          </section>

          <div className="entry-actions">
            {original && (
              <button type="button" className="btn" onClick={cancelEdit}>
                Cancel
              </button>
            )}
            <button type="submit" className="btn btn-primary">
              Save
            </button>
          </div>
        </form>
        {deleteDialog}
      </main>
    );
  }

  // Odometer reading and note.
  if (!editing) {
    return (
      <main className="screen">
        <SimpleView entry={original} vehicle={vehicle} onEdit={startEdit} onDelete={() => setConfirmDelete(true)} />
        {deleteDialog}
      </main>
    );
  }
  const isNote = type === 'note';
  const odoBlock = (
    <>
      <OdometerRow value={f.odometer} onChange={set('odometer')} />
      {(errors.odometer || odoWarning) && (
        <span className={errors.odometer ? 'field-error' : 'field-hint'}>{errors.odometer || odoWarning}</span>
      )}
    </>
  );
  const noteBlock = (
    <>
      <NoteInput value={f.notes} onChange={set('notes')} rows={isNote ? 5 : 2} />
      {errors.notes && <span className="field-error">{errors.notes}</span>}
    </>
  );
  return (
    <main className="screen">
      <EntryHero
        vehicle={vehicle}
        title={ENTRY_TYPE_LABELS[type]}
        subtitle={
          original ? `Editing · ${formatDate(original.date)}` : `Add ${isNote ? 'a note' : 'an odometer reading'}`
        }
        art={HERO_ART[type]}
      />
      <form className="form" onSubmit={save} noValidate>
          {voiceBanner}
        <section className="card entry-card">
          {isNote ? noteBlock : odoBlock}
          <DateRowInput value={f.date} onChange={set('date')} />
        </section>
        <section className="card entry-card">
          {isNote && odoBlock}
          <PlaceInput value={f.place} onChange={set('place')} places={places} placeholder="Where" />
          {!isNote && noteBlock}
          <button
            type="button"
            className="form-row form-disclosure"
            aria-expanded={more}
            onClick={() => setMore(!more)}
          >
            <Icon name="sliders" />
            <span className="form-row-label">More options</span>
            <Icon name="chevron" />
          </button>
          {more && (
            <div className="form-more">
              <Toggle label="Estimated odometer" checked={f.odometerEstimated} onChange={set('odometerEstimated')} />
            </div>
          )}
        </section>
        <div className="entry-actions">
          {original && (
            <button type="button" className="btn" onClick={cancelEdit}>
              Cancel
            </button>
          )}
          <button type="submit" className="btn btn-primary">
            Save
          </button>
        </div>
      </form>
      {deleteDialog}
    </main>
  );
}

/**
 * Form header: the vehicle's own photo, zoomed on one end of the car and
 * faded into the page, behind the back button and the title. `focus` picks
 * the end: rear (refuel) or front.
 */
function EntryHero({ vehicle, title, subtitle, focus = 'front', art, actions }) {
  const photo = vehicle?.photo || vehicle?.photoDark;
  return (
    <header className={`entry-hero entry-hero-${art ? 'art' : focus}`}>
      {art ? (
        <div className="entry-hero-photo" aria-hidden="true">
          <ThemedImage light={art.light || art.dark} dark={art.dark || art.light} />
        </div>
      ) : (
        photo && (
          <div className="entry-hero-photo" aria-hidden="true">
            <ThemedImage light={vehicle.photo} dark={vehicle.photoDark} />
          </div>
        )
      )}
      {/* Fixed bar: back on the left, the page's actions on the right. It
          stays put while the page scrolls under it (app.css). */}
      <div className="entry-topbar">
        <button type="button" className="circle" aria-label="Back" onClick={() => back('/')}>
          <Icon name="back" />
        </button>
        {actions && <div className="entry-topbar-actions">{actions}</div>}
      </div>
      <div className="entry-topbar-space" aria-hidden="true" />
      <div className="entry-hero-text">
        <h1 className="entry-hero-title">{title}</h1>
        {subtitle && <p className="entry-hero-sub">{subtitle}</p>}
      </div>
    </header>
  );
}

/** Odometer, always shown grouped (252.587); typing keeps only the digits. */
function OdometerRow({ value, onChange }) {
  const n = parseDecimal(value);
  const shown = n == null ? value : formatNumber(n, 0);
  return (
    <label className="form-row odo-row">
      <Icon name="odometer" />
      <span className="form-row-label">Odometer</span>
      <input
        className="odo-input"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        value={shown}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ''))}
      />
      <span className="odo-unit">km</span>
    </label>
  );
}

/** One of liters / price / total; `hot` marks the value the app computed. */
function TrioTile({ icon, label, unit, value, onChange, hot }) {
  return (
    <label className={`trio-tile${hot ? ' trio-tile-hot' : ''}`}>
      <span className="trio-label">
        <Icon name={icon} />
        {label}
      </span>
      <span className="trio-value">
        <input
          className="trio-input"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {unit && <small>{unit}</small>}
      </span>
    </label>
  );
}

/**
 * A saved refuel, read-only: the same cards as the form, but plain values
 * instead of inputs, and only the details that were filled in. Edit opens
 * the form.
 */
function RefuelView({ entry: e, vehicle, onEdit, onDelete }) {
  const num = (n, d) => (n == null ? '–' : formatNumber(n, d, d));
  const station = [e.brand && brandLabel(e.brand), e.place].filter(Boolean).join(' · ');
  const flags = [
    e.odometerEstimated && 'Estimated odometer',
    e.missedPrevious && 'A refuel before this one was not logged',
  ].filter(Boolean);
  const foreign = e.currency && e.currency !== 'RON';
  return (
    <>
      <EntryHero
        vehicle={vehicle}
        title="Refuel"
        subtitle={formatDate(e.date)}
        art={HERO_ART.refuel}
        actions={<ViewActions onEdit={onEdit} onDelete={onDelete} />}
      />
      <section className="card entry-card entry-view">
        <div className="form-row odo-row">
          <Icon name="odometer" />
          <span className="form-row-label">Odometer</span>
          <span className="odo-input">
            {e.odometer != null ? (e.odometerEstimated ? '~' : '') + formatNumber(e.odometer, 0) : '–'}
          </span>
          <span className="odo-unit">km</span>
        </div>
        <div className="trio">
          <ViewTile icon="refuel" label="Liters" value={num(e.liters, 2)} />
          <ViewTile icon="coins" label="Price / L" value={num(e.unitPrice, 2)} />
          <ViewTile icon="card" label={`Total ${e.currency || 'RON'}`} value={num(e.amount, 2)} hot />
        </div>
        <div className="form-row">
          <Icon name="refuel" />
          <span className="form-row-label">Tank</span>
          <span className="form-row-value">{e.isFull !== false ? 'Full' : 'Partial'}</span>
        </div>
        <div className="form-row form-row-line">
          <Icon name="calendar" />
          <span className="form-row-label">Date and time</span>
          <span className="form-row-value">{formatDateTime(e.date)}</span>
        </div>
      </section>

      {(station || e.notes || flags.length > 0 || foreign) && (
        <section className="card entry-card entry-view">
          {station && (
            <div className="form-row">
              <Icon name="pin" />
              <span className="form-row-label">Station</span>
              <span className="form-row-value">{station}</span>
            </div>
          )}
          {foreign && (
            <div className="form-row">
              <Icon name="coins" />
              <span className="form-row-label">Rate to RON</span>
              <span className="form-row-value">{e.rateToRon != null ? formatNumber(e.rateToRon, 4) : '–'}</span>
            </div>
          )}
          {e.notes && (
            <div className="form-field">
              <Icon name="note" />
              <span className="form-field-body">
                <span className="form-field-label">Note</span>
                <span className="entry-view-text">{e.notes}</span>
              </span>
            </div>
          )}
          {flags.map((t) => (
            <div key={t} className="form-row">
              <Icon name="sliders" />
              <span className="form-row-label muted">{t}</span>
            </div>
          ))}
        </section>
      )}

      <p className="muted small entry-source">
        {e.source === 'mycar-import' ? 'Imported from My Car.' : 'Added in the app.'}
      </p>
    </>
  );
}

function ViewTile({ icon, label, value, hot }) {
  return (
    <div className={`trio-tile${hot ? ' trio-tile-hot' : ''}`}>
      <span className="trio-label">
        <Icon name={icon} />
        {label}
      </span>
      <span className="trio-input">{value}</span>
    </div>
  );
}

/** Date and time row; an invisible native picker covers it. */
function DateRowInput({ value, onChange }) {
  return (
    <label className="form-row form-row-line">
      <Icon name="calendar" />
      <span className="form-row-label">Date and time</span>
      <span className="form-row-value">{formatDateTime(fromInputDateTime(value))}</span>
      <input
        className="form-row-overlay"
        type="datetime-local"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Date and time"
      />
    </label>
  );
}

function PlaceInput({ value, onChange, places, placeholder }) {
  return (
    <label className="form-field">
      <Icon name="pin" />
      <span className="form-field-body">
        <span className="form-field-label">Place</span>
        <input
          className="form-field-input"
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          list="places-list"
          autoComplete="off"
          placeholder={placeholder}
        />
      </span>
      <datalist id="places-list">
        {places.slice(0, 30).map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
    </label>
  );
}

function NoteInput({ value, onChange, rows = 2 }) {
  return (
    <label className="form-field">
      <Icon name="note" />
      <span className="form-field-body">
        <span className="form-field-label">Note</span>
        <textarea
          className="form-field-input"
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Add a note…"
        />
      </span>
    </label>
  );
}

/** A saved service or expense, read-only (same idea as RefuelView). */
/** Read-only list of what a cost took from storage. */
function UsedFromStorage({ used }) {
  const { storage } = useData();
  return (
    <section className="card entry-card entry-view">
      <span className="form-block-label">
        <Icon name="shelf" /> From storage
      </span>
      {used.map((u, i) => {
        const it = storage.find((x) => x.id === u.itemId);
        return (
          <a key={i} className="form-row" href={it ? `#/storage/${encodeURIComponent(it.id)}` : undefined}>
            <span className="form-row-label">{it ? it.name : 'Removed item'}</span>
            <span className="form-row-value">
              {formatNumber(u.quantity, 2, 0)} {it ? UNIT_LABELS[it.unit] : ''}
            </span>
          </a>
        );
      })}
    </section>
  );
}

/**
 * Cost form block: what this cost took from storage. Each row is an item
 * and a quantity; saving takes it off the shelf (db.putEntry).
 */
function FromStorage({ rows, onChange, storage, originalUsed, error }) {
  const usedIds = new Set(rows.map((r) => r.itemId));
  const inUse = new Set((originalUsed || []).map((u) => u.itemId));
  // Items with something left, plus any this entry already holds.
  const choosable = storage
    .filter((it) => !isUsedUp(it) || inUse.has(it.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!choosable.length && !rows.length) return null;
  const setRow = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const free = choosable.filter((it) => !usedIds.has(it.id));
  return (
    <section className="card entry-card">
      <span className="form-block-label">
        <Icon name="shelf" /> From storage
      </span>
      {rows.map((r, i) => {
        const it = storage.find((x) => x.id === r.itemId);
        const left = it ? available(it, originalUsed) : 0;
        return (
          <div key={i} className="storage-use-row">
            <select
              className="input"
              value={r.itemId}
              aria-label="Item"
              onChange={(e) => setRow(i, { itemId: e.target.value })}
            >
              {choosable
                .filter((x) => x.id === r.itemId || !usedIds.has(x.id))
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
            <NumInput
              value={r.quantity}
              onChange={(v) => setRow(i, { quantity: v })}
              aria-label="Quantity used"
              placeholder={it ? `${formatNumber(left, 2, 0)} left` : ''}
            />
            <span className="storage-use-unit">{it ? UNIT_LABELS[it.unit] : ''}</span>
            <button
              type="button"
              className="circle circle-sm"
              aria-label="Remove"
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
            >
              <Icon name="trash" />
            </button>
          </div>
        );
      })}
      {error && <span className="field-error">{error}</span>}
      {free.length > 0 && (
        <button
          type="button"
          className="btn btn-small"
          onClick={() => onChange([...rows, { itemId: free[0].id, quantity: '' }])}
        >
          <Icon name="plus" /> Use something from storage
        </button>
      )}
    </section>
  );
}

function CostView({ entry: e, vehicle, onEdit, onDelete }) {
  const foreign = e.currency && e.currency !== 'RON';
  return (
    <>
      <EntryHero
        vehicle={vehicle}
        title={e.category ? CATEGORY_LABELS[e.category] : ENTRY_TYPE_LABELS[e.type]}
        subtitle={formatDate(e.date)}
        art={HERO_ART[e.type]}
        actions={<ViewActions onEdit={onEdit} onDelete={onDelete} />}
      />
      <section className="card entry-card entry-view">
        <div className="form-row odo-row">
          <Icon name="odometer" />
          <span className="form-row-label">Odometer</span>
          <span className="odo-input">
            {e.odometer != null ? (e.odometerEstimated ? '~' : '') + formatNumber(e.odometer, 0) : '–'}
          </span>
          <span className="odo-unit">km</span>
        </div>
        <div className="trio trio-one">
          <ViewTile
            icon="card"
            label={`Amount ${e.currency || 'RON'}`}
            value={e.amount == null ? '–' : formatNumber(e.amount, 2, 2)}
            hot
          />
        </div>
        <div className="form-row">
          <Icon name={e.type} />
          <span className="form-row-label">Category</span>
          <span className="form-row-value">{e.category ? CATEGORY_LABELS[e.category] : '–'}</span>
        </div>
        <div className="form-row form-row-line">
          <Icon name="calendar" />
          <span className="form-row-label">Date and time</span>
          <span className="form-row-value">{formatDateTime(e.date)}</span>
        </div>
      </section>

      {e.usedFromStorage?.length > 0 && <UsedFromStorage used={e.usedFromStorage} />}

      {(e.place || e.notes || foreign || e.odometerEstimated) && (
        <section className="card entry-card entry-view">
          {e.place && (
            <div className="form-row">
              <Icon name="pin" />
              <span className="form-row-label">Place</span>
              <span className="form-row-value">{e.place}</span>
            </div>
          )}
          {foreign && (
            <div className="form-row">
              <Icon name="coins" />
              <span className="form-row-label">Rate to RON</span>
              <span className="form-row-value">{e.rateToRon != null ? formatNumber(e.rateToRon, 4) : '–'}</span>
            </div>
          )}
          {e.notes && (
            <div className="form-field">
              <Icon name="note" />
              <span className="form-field-body">
                <span className="form-field-label">Note</span>
                <span className="entry-view-text">{e.notes}</span>
              </span>
            </div>
          )}
          {e.odometerEstimated && (
            <div className="form-row">
              <Icon name="sliders" />
              <span className="form-row-label muted">Estimated odometer</span>
            </div>
          )}
        </section>
      )}

      <p className="muted small entry-source">
        {e.source === 'mycar-import' ? 'Imported from My Car.' : 'Added in the app.'}
      </p>
    </>
  );
}

/** A saved odometer reading or note, read-only. */
function SimpleView({ entry: e, vehicle, onEdit, onDelete }) {
  const isNote = e.type === 'note';
  const odoRow = e.odometer != null && (
    <div className="form-row odo-row">
      <Icon name="odometer" />
      <span className="form-row-label">Odometer</span>
      <span className="odo-input">{(e.odometerEstimated ? '~' : '') + formatNumber(e.odometer, 0)}</span>
      <span className="odo-unit">km</span>
    </div>
  );
  const noteBlock = e.notes && (
    <div className="form-field">
      <Icon name="note" />
      <span className="form-field-body">
        <span className="form-field-label">Note</span>
        <span className="entry-view-text">{e.notes}</span>
      </span>
    </div>
  );
  const secondary = isNote ? odoRow : noteBlock;
  return (
    <>
      <EntryHero
        vehicle={vehicle}
        title={ENTRY_TYPE_LABELS[e.type]}
        subtitle={formatDate(e.date)}
        art={HERO_ART[e.type]}
        actions={<ViewActions onEdit={onEdit} onDelete={onDelete} />}
      />
      <section className="card entry-card entry-view">
        {isNote ? noteBlock : odoRow}
        <div className="form-row form-row-line">
          <Icon name="calendar" />
          <span className="form-row-label">Date and time</span>
          <span className="form-row-value">{formatDateTime(e.date)}</span>
        </div>
      </section>
      {(e.place || secondary || e.odometerEstimated) && (
        <section className="card entry-card entry-view">
          {secondary}
          {e.place && (
            <div className="form-row">
              <Icon name="pin" />
              <span className="form-row-label">Place</span>
              <span className="form-row-value">{e.place}</span>
            </div>
          )}
          {e.odometerEstimated && (
            <div className="form-row">
              <Icon name="sliders" />
              <span className="form-row-label muted">Estimated odometer</span>
            </div>
          )}
        </section>
      )}
      <p className="muted small entry-source">
        {e.source === 'mycar-import' ? 'Imported from My Car.' : 'Added in the app.'}
      </p>
    </>
  );
}

/** Edit and Delete, in the top bar of a saved entry. */
function ViewActions({ onEdit, onDelete }) {
  return (
    <>
      <button type="button" className="circle" aria-label="Edit" onClick={onEdit}>
        <Icon name="edit" />
      </button>
      <button type="button" className="circle entry-delete" aria-label="Delete" onClick={onDelete}>
        <Icon name="trash" />
      </button>
    </>
  );
}
