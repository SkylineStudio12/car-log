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
  fromInputDateTime,
  formatKm,
  formatDate,
  formatDateTime,
  formatNumber,
  formatTime,
} from '../domain/format.js';
import { currentOdometer, lastOdometerBefore } from '../domain/odometer.js';
import { consumptionSegments } from '../domain/consumption.js';
import { fillThird, touch, recentStations, recentPlaces, lastUnitPrice } from '../domain/refuel.js';
import { toForm, fromForm } from '../domain/entryForm.js';
import { takeDraft, applyDraft } from '../voice/draft.js';
import { available, isUsedUp, UNIT_LABELS } from '../domain/storage.js';
import { Field, NumInput, Toggle, CurrencySelect } from '../components/Fields.jsx';
import { Dial } from '../components/Dial.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { SaveButton } from '../components/SaveButton.jsx';
import { Icon, iconFor } from '../components/Icons.jsx';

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

const byDateDesc = (a, b) => Date.parse(b.date) - Date.parse(a.date);

/** Refuels of `own` before `date`, newest first. */
const refuelsBefore = (own, date, id) =>
  own.filter((e) => e.type === 'refuel' && e.id !== id && Date.parse(e.date) < Date.parse(date)).sort(byDateDesc);

/** Where the dial rests before it is touched: the middle one of the last full tanks. */
function usualLiters(own) {
  const l = own
    .filter((e) => e.type === 'refuel' && e.isFull !== false && e.liters > 0)
    .sort(byDateDesc)
    .slice(0, 9)
    .map((e) => e.liters)
    .sort((a, b) => a - b);
  return l.length ? Math.round(l[Math.floor(l.length / 2)]) : 40;
}

/** L/100 km of the tank this refuel closes, or null. */
function consumptionOf(own, refuel) {
  const seg = consumptionSegments([...own.filter((e) => e.id !== refuel.id), refuel]).find(
    (s) => s.endId === refuel.id,
  );
  return seg ? seg.lPer100 : null;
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
    if (original) return { form, order: original.liters != null ? ['liters', 'unitPrice'] : [] };
    // A new refuel starts at the last price paid, so the dial alone gives the
    // total; typing liters and total, or picking a station, replaces it.
    const last =
      type === 'refuel' ? own.filter((e) => e.type === 'refuel' && e.unitPrice != null).sort(byDateDesc)[0] : null;
    if (!last || (last.currency || 'RON') !== 'RON') return { form, order: [] };
    return { form: { ...form, unitPrice: toInputNumber(last.unitPrice, 3) }, order: ['unitPrice'], priceGuess: true };
  });
  const [f, setF] = useState(init.form);
  const [order, setOrder] = useState(init.order);
  const [priceGuess, setPriceGuess] = useState(!!init.priceGuess);
  const [errors, setErrors] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Saved entries open read-only; Edit switches to the form. New ones start in it.
  const [editing, setEditing] = useState(!original);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  const stations = useMemo(() => (type === 'refuel' ? recentStations(data.entries) : []), [type, data.entries]);
  const places = useMemo(
    () => recentPlaces(data.entries, { type, brand: type === 'refuel' ? f.brand || undefined : undefined }),
    [data.entries, type, f.brand],
  );

  // Refuel triplet: liters, unit price, total. Any two fill in the third.
  const setTriplet = (field) => (value) => {
    if (field === 'unitPrice') setPriceGuess(false);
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
    if (original) setEditing(false);
    else back('/');
  }

  function startEdit() {
    setF(toForm(type, original, null));
    setOrder(original?.liters != null ? ['liters', 'unitPrice'] : []);
    setErrors({});
    setEditing(true);
  }

  function close() {
    if (!original) return back('/');
    setErrors({});
    return setEditing(false);
  }

  async function remove() {
    await data.deleteEntry(original.id);
    navigate('/', { replace: true });
  }

  // Picking a recent station also fills in the price per liter last paid
  // there (when the price is still empty), so typing the total is enough.
  const pickStation = (s) => {
    const price = f.unitPrice.trim() && !priceGuess ? null : lastUnitPrice(own, s);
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
        <button type="button" className="btn btn-delete" onClick={remove}>
          Delete
        </button>
      </div>
    </Dialog>
  );

  if (!editing) {
    const actions = { entry: original, own, onEdit: startEdit, onDelete: () => setConfirmDelete(true) };
    return (
      <>
        {type === 'refuel' ? <RefuelView {...actions} /> : <EntryView {...actions} />}
        {deleteDialog}
      </>
    );
  }

  const voiceNote = init.voice && (
    <p className="voice-note">
      <Icon name="mic" />
      <span>{init.voice.transcript}</span>
    </p>
  );
  const odoNote = (errors.odometer || odoWarning) && (
    <span className={errors.odometer ? 'field-error' : 'field-hint'}>{errors.odometer || odoWarning}</span>
  );
  const odoRow = (
    <>
      <SheetRow label="Odometer" unit="km">
        <OdoInput value={f.odometer} onChange={set('odometer')} />
      </SheetRow>
      {odoNote}
    </>
  );
  const amountInput = (v) => set('money')({ ...f.money, amount: v });

  if (type === 'refuel') {
    const guess = usualLiters(own);
    const liters = parseDecimal(f.liters);
    const date = isoDate || new Date().toISOString();
    const before = refuelsBefore(own, date, original?.id).find((e) => e.odometer != null);
    const since = before && odoValue != null && odoValue > before.odometer ? odoValue - before.odometer : null;
    const used =
      liters > 0 && odoValue != null && f.isFull
        ? consumptionOf(own, {
            id: original?.id || 'new',
            type: 'refuel',
            date,
            odometer: odoValue,
            liters,
            isFull: true,
            missedPrevious: f.missedPrevious,
          })
        : null;
    return (
      <main className="screen fuel">
        <form onSubmit={save} noValidate>
          <div className="fuel-top">
            <TopRow onClose={close} date={f.date} onDate={set('date')} />
            <h1 className="big-title">Refuel</h1>
            <p className="big-sub">{since != null ? `${formatKm(since)} since the last one` : 'Set the liters'}</p>
            {voiceNote}
            <BigInput
              value={f.liters}
              onChange={setTriplet('liters')}
              placeholder={formatNumber(guess, 1, 1)}
              unit="L"
              label="Liters"
              size={138}
            />
            <Dial value={liters ?? guess} onChange={(v) => setTriplet('liters')(formatNumber(v, 1, 1))} />
          </div>
          <div className="fuel-sheet">
            {(errors.liters || errors.unitPrice || errors.amount) && (
              <span className="field-error">{errors.liters || errors.unitPrice || errors.amount}</span>
            )}
            <div className="fuel-total">
              <label>
                <FitInput
                  value={f.money.amount}
                  onChange={setTriplet('total')}
                  placeholder="0"
                  inputMode="decimal"
                  aria-label={`Total, ${f.money.currency}`}
                />
                <small>{f.money.currency}</small>
              </label>
              {used != null && <span>{formatNumber(used, 1, 1)} L/100</span>}
            </div>
            <SheetRow label={priceGuess ? 'Price per liter, last time' : 'Price per liter'} unit={f.money.currency}>
              <FitInput
                value={f.unitPrice}
                onChange={setTriplet('unitPrice')}
                placeholder="0"
                inputMode="decimal"
                aria-label="Price per liter"
              />
            </SheetRow>
            {odoRow}
            <label className="sheet-row toggle">
              <span>Full tank</span>
              <input type="checkbox" checked={f.isFull} onChange={(e) => set('isFull')(e.target.checked)} />
            </label>
            {stations.length > 0 && (
              <div className="chips chips-scroll" role="group" aria-label="Recent stations">
                {stations.map((st) => (
                  <button
                    key={`${st.brand}|${st.place}`}
                    type="button"
                    className="chip"
                    aria-pressed={sameStation(st)}
                    onClick={() => pickStation(st)}
                  >
                    {[st.brand && brandLabel(st.brand), st.place].filter(Boolean).join(', ')}
                  </button>
                ))}
              </div>
            )}
            <More label="Station, note and more" open={!!original}>
              <Chips
                label="Station"
                options={BRANDS.map((b) => ({ key: b, label: brandLabel(b) }))}
                value={f.brand}
                onChange={(b) => set('brand')(f.brand === b ? null : b)}
              />
              <PlaceInput value={f.place} onChange={set('place')} places={places} placeholder="City or station" />
              <NoteInput value={f.notes} onChange={set('notes')} />
              <CurrencyRow money={f.money} onChange={set('money')} />
              <Toggle label="Estimated odometer" checked={f.odometerEstimated} onChange={set('odometerEstimated')} />
              <Toggle
                label="I missed logging a refuel before this one"
                checked={f.missedPrevious}
                onChange={set('missedPrevious')}
              />
            </More>
            <div className="save-bar">
              <SaveButton>{original ? 'Save changes' : 'Save refuel'}</SaveButton>
            </div>
          </div>
        </form>
        {deleteDialog}
      </main>
    );
  }

  const isCost = isCostType(type);
  const isNote = type === 'note';
  return (
    <main className="screen entry-form">
      <form onSubmit={save} noValidate>
        <TopRow onClose={close} date={f.date} onDate={set('date')} />
        <h1 className="big-title">{isCost ? 'Cost' : ENTRY_TYPE_LABELS[type]}</h1>
        {!isCost && !isNote && (
          <p className="big-sub">{prevOdo != null ? `Last reading ${formatKm(prevOdo)}` : 'What the car shows now'}</p>
        )}
        {voiceNote}
        {isCost && (
          <>
            <BigInput
              value={f.money.amount}
              onChange={amountInput}
              placeholder="0"
              unit={f.money.currency}
              label={`Amount, ${f.money.currency}`}
              size={104}
            />
            {errors.amount && <span className="field-error">{errors.amount}</span>}
            <Chips
              label="Category"
              options={COST_CATEGORIES.map((c) => ({ key: c, label: CATEGORY_LABELS[c], icon: c }))}
              value={f.category}
              onChange={set('category')}
            />
            {errors.category && <span className="field-error">{errors.category}</span>}
          </>
        )}
        {!isCost && !isNote && (
          <>
            <BigInput value={f.odometer} onChange={set('odometer')} unit="km" label="Odometer" size={88} grouped />
            {odoNote}
          </>
        )}
        <section className="card sheet-card">
          {isNote && (
            <>
              <NoteInput value={f.notes} onChange={set('notes')} rows={5} />
              {errors.notes && <span className="field-error">{errors.notes}</span>}
            </>
          )}
          {(isCost || isNote) && odoRow}
          <PlaceInput
            value={f.place}
            onChange={set('place')}
            places={places}
            placeholder={isCost ? 'Garage, shop or city' : 'Where'}
          />
          {!isNote && <NoteInput value={f.notes} onChange={set('notes')} />}
        </section>
        {isCost && (
          <FromStorage
            rows={f.used}
            onChange={set('used')}
            storage={data.storage}
            originalUsed={original?.usedFromStorage}
            error={errors.used}
          />
        )}
        <More label="More options" open={f.odometerEstimated || f.money.currency !== 'RON'}>
          {isCost && <CurrencyRow money={f.money} onChange={set('money')} />}
          <Toggle label="Estimated odometer" checked={f.odometerEstimated} onChange={set('odometerEstimated')} />
        </More>
        <div className="save-bar">
          <SaveButton>{original ? 'Save changes' : 'Save'}</SaveButton>
        </div>
      </form>
      {deleteDialog}
    </main>
  );
}

/** "Today, 9:41" for today, else the date. */
function dayText(value) {
  const iso = fromInputDateTime(value);
  if (!iso) return 'Date';
  const today = formatDate(iso) === formatDate(new Date().toISOString());
  return `${today ? 'Today' : formatDate(iso)}, ${formatTime(iso)}`;
}

/** Close on the left; the date on the right, an invisible native picker over it. */
function TopRow({ onClose, date, onDate }) {
  return (
    <div className="top-row">
      <button type="button" className="circle" aria-label="Close" onClick={onClose}>
        <Icon name="close" />
      </button>
      <label className="pill-select">
        <span>{dayText(date)}</span>
        <input type="datetime-local" value={date} onChange={(e) => onDate(e.target.value)} aria-label="Date and time" />
      </label>
    </div>
  );
}

/** An input as wide as what is typed in it, so its unit follows the number. */
function FitInput({ value, onChange, placeholder = '', ...rest }) {
  return (
    <span className="fit" data-value={value || placeholder || ' '}>
      <input
        type="text"
        size={1}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
    </span>
  );
}

const grouped = (value) => {
  const n = parseDecimal(value);
  return n == null ? value : formatNumber(n, 0);
};

/** Odometer, always shown grouped (252.587); typing keeps only the digits. */
function OdoInput({ value, onChange, ...rest }) {
  return (
    <FitInput
      value={grouped(value)}
      onChange={(v) => onChange(v.replace(/[^0-9]/g, ''))}
      placeholder="0"
      inputMode="numeric"
      aria-label="Odometer"
      {...rest}
    />
  );
}

/** The number the entry is about, filling the width; smaller as it gets longer. */
function BigInput({ value, onChange, placeholder, unit, label, size, grouped: group }) {
  const shown = (group ? grouped(value) : value) || placeholder || '0';
  const len = shown.replace(/[.,]/g, '').length + (shown.length - shown.replace(/[.,]/g, '').length) * 0.45;
  const style = { fontSize: `min(${size}px, calc(${(100 / (len * 0.62 + 0.55)).toFixed(2)}cqw))` };
  return (
    <div className="big-input">
      <label style={style}>
        {group ? (
          <OdoInput value={value} onChange={onChange} />
        ) : (
          <FitInput
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            inputMode="decimal"
            aria-label={label}
          />
        )}
        <small>{unit}</small>
      </label>
    </div>
  );
}

function SheetRow({ label, unit, children }) {
  return (
    <label className="sheet-row">
      <span>{label}</span>
      <span className="sheet-value">
        {children}
        {unit && <small>{unit}</small>}
      </span>
    </label>
  );
}

function Chips({ label, options, value, onChange }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          className="chip"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
        >
          {o.icon && <Icon name={o.icon} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function More({ label, open: initial = false, children }) {
  const [open, setOpen] = useState(!!initial);
  return (
    <div className="more">
      <button type="button" className="sheet-row more-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{label}</span>
        <Icon name="chevron" />
      </button>
      {open && <div className="more-body">{children}</div>}
    </div>
  );
}

function CurrencyRow({ money, onChange }) {
  return (
    <div className="field-row">
      <Field label="Currency">
        <CurrencySelect value={money.currency} onChange={(c) => onChange({ ...money, currency: c })} />
      </Field>
      {money.currency !== 'RON' && (
        <Field label={`Rate ${money.currency} → RON`}>
          <NumInput value={money.rateToRon} onChange={(r) => onChange({ ...money, rateToRon: r })} />
        </Field>
      )}
    </div>
  );
}

function PlaceInput({ value, onChange, places, placeholder }) {
  return (
    <label className="text-row">
      <span>Place</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        list="places-list"
        autoComplete="off"
        placeholder={placeholder}
      />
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
    <label className="text-row">
      <span>Note</span>
      <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Add a note" />
    </label>
  );
}

// ---------- Saved entries, read-only ----------

const odoText = (e) => (e.odometer != null ? (e.odometerEstimated ? '~' : '') + formatKm(e.odometer) : null);
const sourceText = (e) => (e.source === 'mycar-import' ? 'Imported from My Car' : 'Added in the app');

/** Back on the left; Edit and Delete on the right. */
function ViewTop({ onEdit, onDelete }) {
  return (
    <div className="top-row">
      <button type="button" className="circle" aria-label="Back" onClick={() => back('/')}>
        <Icon name="back" />
      </button>
      <span>
        <button type="button" className="circle" aria-label="Edit" onClick={onEdit}>
          <Icon name="edit" />
        </button>
        <button type="button" className="circle" aria-label="Delete" onClick={onDelete}>
          <Icon name="trash" />
        </button>
      </span>
    </div>
  );
}

function BigValue({ children, unit, size }) {
  const text = String(children);
  const len = text.replace(/[.,]/g, '').length + (text.match(/[.,]/g) || []).length * 0.45;
  return (
    <p className="big-input">
      <span style={{ fontSize: `min(${size}px, calc(${(100 / (len * 0.62 + 0.55)).toFixed(2)}cqw))` }}>
        {text}
        <small>{unit}</small>
      </span>
    </p>
  );
}

/** Label and value rows; the ones without a value are left out. */
function ViewRows({ rows }) {
  return rows
    .filter((r) => r && r[1] != null && r[1] !== '')
    .map(([k, v]) => (
      <div key={k} className="sheet-row">
        <span>{k}</span>
        <span className="sheet-value">{v}</span>
      </div>
    ));
}

function Notes({ text }) {
  if (!text) return null;
  return (
    <div className="text-row">
      <span>Note</span>
      <p>{text}</p>
    </div>
  );
}

function RefuelView({ entry: e, own, ...actions }) {
  const cur = e.currency || 'RON';
  const before = refuelsBefore(own, e.date, e.id).find((x) => x.odometer != null);
  const since = before && e.odometer > before.odometer ? e.odometer - before.odometer : null;
  const used = consumptionOf(own, e);
  return (
    <main className="screen fuel fuel-view">
      <div className="fuel-top">
        <ViewTop {...actions} />
        <h1 className="big-title entry-title">Refuel</h1>
        <p className="big-sub">{formatDateTime(e.date)}</p>
        <BigValue unit="L" size={138}>
          {e.liters == null ? '–' : formatNumber(e.liters, 2, 1)}
        </BigValue>
      </div>
      <div className="fuel-sheet">
        <div className="fuel-total">
          <span className="fuel-paid">
            {e.amount == null ? '–' : formatNumber(e.amount, 2, 2)}
            <small>{cur}</small>
          </span>
          {used != null && <span>{formatNumber(used, 1, 1)} L/100</span>}
        </div>
        <ViewRows
          rows={[
            ['Price per liter', e.unitPrice != null && `${formatNumber(e.unitPrice, 3, 2)} ${cur}`],
            ['Odometer', odoText(e)],
            ['Since the last one', since != null ? formatKm(since) : null],
            ['Tank', e.isFull !== false ? 'Full' : 'Partial'],
            ['Station', [e.brand && brandLabel(e.brand), e.place].filter(Boolean).join(', ')],
            cur !== 'RON' && ['Rate to RON', e.rateToRon != null ? formatNumber(e.rateToRon, 4) : '–'],
            e.missedPrevious && ['Before this one', 'A refuel was not logged'],
          ].map((r) => (r && r[1] === false ? null : r))}
        />
        <Notes text={e.notes} />
        <p className="entry-source">{sourceText(e)}</p>
      </div>
    </main>
  );
}

/** A saved cost, odometer reading or note. */
function EntryView({ entry: e, own: _own, ...actions }) {
  const isCost = isCostType(e.type);
  const isNote = e.type === 'note';
  const cur = e.currency || 'RON';
  return (
    <main className="screen entry-form">
      <ViewTop {...actions} />
      <span className="type-icon type-hot entry-view-icon">
        <Icon name={iconFor(e)} />
      </span>
      <h1 className="big-title entry-title">
        {isCost && e.category ? CATEGORY_LABELS[e.category] : ENTRY_TYPE_LABELS[e.type]}
      </h1>
      <p className="big-sub">{formatDateTime(e.date)}</p>
      {isCost && (
        <BigValue unit={cur} size={104}>
          {e.amount == null ? '–' : formatNumber(e.amount, 2, Number.isInteger(e.amount) ? 0 : 2)}
        </BigValue>
      )}
      {e.type === 'odometer' && e.odometer != null && (
        <BigValue unit="km" size={88}>
          {(e.odometerEstimated ? '~' : '') + formatNumber(e.odometer, 0)}
        </BigValue>
      )}
      <section className="card sheet-card">
        {isNote && <Notes text={e.notes} />}
        <ViewRows
          rows={[
            (isCost || isNote) && ['Odometer', odoText(e)],
            isCost && ['Type', ENTRY_TYPE_LABELS[e.type]],
            ['Place', e.place],
            isCost && cur !== 'RON' && ['Rate to RON', e.rateToRon != null ? formatNumber(e.rateToRon, 4) : '–'],
          ]}
        />
        {!isNote && <Notes text={e.notes} />}
      </section>
      {e.usedFromStorage?.length > 0 && <UsedFromStorage used={e.usedFromStorage} />}
      <p className="entry-source">{sourceText(e)}</p>
    </main>
  );
}

/** Read-only list of what a cost took from storage. */
function UsedFromStorage({ used }) {
  const { storage } = useData();
  return (
    <section className="card entry-card">
      <h2 className="section-title">From storage</h2>
      {used.map((u, i) => {
        const it = storage.find((x) => x.id === u.itemId);
        return (
          <a key={i} className="sheet-row" href={it ? `#/storage/${encodeURIComponent(it.id)}` : undefined}>
            <span>{it ? it.name : 'Removed item'}</span>
            <span className="sheet-value">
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
      <h2 className="section-title">From storage</h2>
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
