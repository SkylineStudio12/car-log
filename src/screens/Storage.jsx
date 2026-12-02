// Storage: parts and consumables bought but not yet fitted, like Bike Log's
// shelf, shown as the Storage tab of the Garage (Vehicles.jsx). Quantities go down when a cost entry says it used them (EntryForm,
// "From storage"); see src/domain/storage.js.
import { useEffect, useState } from 'react';
import { useData } from '../store.jsx';
import { useRoute, match, back, navigate } from '../router.js';
import { Field, NumInput, TextInput, TextArea, Select } from '../components/Fields.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { Icon } from '../components/Icons.jsx';
import { SERVICE_CATEGORIES, EXPENSE_CATEGORIES, CATEGORY_LABELS } from '../domain/enums.js';
import { STORAGE_UNITS, UNIT_LABELS, isUsedUp, sortStorage } from '../domain/storage.js';
import { formatNumber, formatDate, parseDecimal, toInputDate, fromInputDate } from '../domain/format.js';
import { newId } from '../id.js';

// The list itself lives in Garage › Storage (#/vehicles/storage); the item
// form keeps its own routes so entries can link to an item.
export const STORAGE_LIST = '/vehicles/storage';

export function Storage() {
  const path = useRoute();
  if (path === '/storage/new') return <StorageForm />;
  const m = match('/storage/:id', path);
  if (m) return <StorageForm id={m.id} />;
  return <ToGarage />;
}

/** Old #/storage links (bookmarks, history) land on the Garage tab. */
function ToGarage() {
  useEffect(() => navigate(STORAGE_LIST, { replace: true }), []);
  return null;
}

export const formatQty = (it) => `${formatNumber(it.quantity, 2, 0)} ${UNIT_LABELS[it.unit] || it.unit}`;

function iconFor(category) {
  if (!category) return 'shelf';
  return SERVICE_CATEGORIES.includes(category) ? 'service' : 'expense';
}

function StorageRow({ it }) {
  const meta = [it.category ? CATEGORY_LABELS[it.category] : null, it.purchasedAt ? formatDate(it.purchasedAt) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <li>
      <a className="row" href={`#/storage/${encodeURIComponent(it.id)}`}>
        <span className="type-icon">
          <Icon name={iconFor(it.category)} />
        </span>
        <span className="row-main">
          <span className="row-title">{it.name}</span>
          {meta && <span className="row-sub">{meta}</span>}
        </span>
        <span className="row-end">{formatQty(it)}</span>
      </a>
    </li>
  );
}

/** "3 items · 2 on the shelf": the Garage subtitle on its Storage tab. */
export function storageSummary(storage) {
  if (storage.length === 0) return 'Nothing stored yet';
  const shelf = storage.filter((i) => !isUsedUp(i)).length;
  return `${storage.length} item${storage.length === 1 ? '' : 's'} · ${shelf} on the shelf`;
}

/** The shelf and the used-up items. Shown in Garage › Storage, which owns the
 * page title and the + button. */
export function StorageShelf() {
  const { storage } = useData();
  const [showUsed, setShowUsed] = useState(false);
  const sorted = sortStorage(storage);
  const shelf = sorted.filter((i) => !isUsedUp(i));
  const used = sorted.filter(isUsedUp);
  return (
    <>
      <h2 className="section-title">On the shelf</h2>
      {shelf.length === 0 ? (
        <p className="empty">Nothing on the shelf. Add oil, filters or parts you bought for later.</p>
      ) : (
        <ul className="list">
          {shelf.map((it) => (
            <StorageRow key={it.id} it={it} />
          ))}
        </ul>
      )}
      {used.length > 0 && (
        <>
          <div className="section-head-row storage-used-head">
            <h2 className="section-title">Used up · {used.length}</h2>
            <button
              type="button"
              className="circle circle-sm"
              aria-label={showUsed ? 'Hide used up items' : 'Show used up items'}
              aria-expanded={showUsed}
              onClick={() => setShowUsed(!showUsed)}
            >
              <Icon name="chevron" />
            </button>
          </div>
          {showUsed && (
            <ul className="list">
              {used.map((it) => (
                <StorageRow key={it.id} it={it} />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

const CATEGORY_OPTIONS = [
  { value: '', label: 'No category' },
  ...SERVICE_CATEGORIES.filter((c) => c !== 'other').map((c) => ({ value: c, label: CATEGORY_LABELS[c] })),
  ...EXPENSE_CATEGORIES.filter((c) => c !== 'other').map((c) => ({ value: c, label: CATEGORY_LABELS[c] })),
];
const UNIT_OPTIONS = STORAGE_UNITS.map((u) => ({ value: u, label: { pcs: 'Pieces', L: 'Liters', set: 'Sets' }[u] }));

function StorageForm({ id }) {
  const data = useData();
  const original = id ? data.storage.find((i) => i.id === id) : null;
  const [f, setF] = useState(() => ({
    name: original?.name || '',
    category: original?.category || '',
    quantity: original ? String(original.quantity).replace('.', ',') : '',
    unit: original?.unit || 'pcs',
    price: original?.price != null ? String(original.price).replace('.', ',') : '',
    purchasedAt: original?.purchasedAt ? toInputDate(original.purchasedAt) : toInputDate(new Date().toISOString()),
    place: original?.place || '',
    notes: original?.notes || '',
  }));
  const [errors, setErrors] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  if (id && !original) {
    return (
      <main className="screen">
        <p className="empty">Item not found.</p>
        <a className="btn" href={`#${STORAGE_LIST}`}>
          Back
        </a>
      </main>
    );
  }

  const uses = original
    ? data.entries.filter((e) => (e.usedFromStorage || []).some((u) => u.itemId === original.id))
    : [];

  async function save(e) {
    e.preventDefault();
    const errs = {};
    const quantity = parseDecimal(f.quantity);
    const price = f.price.trim() ? parseDecimal(f.price) : null;
    if (!f.name.trim()) errs.name = 'Enter a name.';
    if (quantity == null || quantity < 0) errs.quantity = 'Enter how many are on the shelf.';
    if (f.price.trim() && price == null) errs.price = 'Invalid price.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const purchasedAt =
      original?.purchasedAt && toInputDate(original.purchasedAt) === f.purchasedAt
        ? original.purchasedAt
        : fromInputDate(f.purchasedAt);
    await data.saveStorageItem({
      ...(original || {}),
      id: original?.id || newId(),
      name: f.name.trim(),
      category: f.category || null,
      quantity,
      unit: f.unit,
      vehicleId: original?.vehicleId ?? null,
      price,
      currency: 'RON',
      rateToRon: null,
      purchasedAt,
      place: f.place.trim() || null,
      notes: f.notes.trim() || null,
    });
    back(STORAGE_LIST);
  }

  async function remove() {
    await data.deleteStorageItem(original.id);
    navigate(STORAGE_LIST, { replace: true });
  }

  return (
    <main className="screen">
      <header className="screen-header">
        <button type="button" className="circle" aria-label="Back" onClick={() => back(STORAGE_LIST)}>
          <Icon name="back" />
        </button>
        <span />
      </header>
      <h1 className="screen-title screen-title-md">{original ? original.name : 'New item'}</h1>
      <form className="form" onSubmit={save} noValidate>
        <section className="card">
          <Field label="Name" error={errors.name}>
            <TextInput value={f.name} onChange={set('name')} placeholder="e.g. Castrol Edge 5W-30" />
          </Field>
          <Field label="Category">
            <Select value={f.category} onChange={set('category')} options={CATEGORY_OPTIONS} />
          </Field>
          <div className="field-row">
            <Field label="On the shelf" error={errors.quantity}>
              <NumInput value={f.quantity} onChange={set('quantity')} placeholder="5" />
            </Field>
            <Field label="Unit">
              <Select value={f.unit} onChange={set('unit')} options={UNIT_OPTIONS} />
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
                value={f.purchasedAt}
                onChange={(e) => set('purchasedAt')(e.target.value)}
              />
            </Field>
            <Field label="Price (RON)" error={errors.price}>
              <NumInput value={f.price} onChange={set('price')} placeholder="Optional" />
            </Field>
          </div>
          <Field label="Where">
            <TextInput value={f.place} onChange={set('place')} placeholder="Shop or website" />
          </Field>
          <Field label="Notes">
            <TextArea value={f.notes} onChange={set('notes')} rows={3} />
          </Field>
        </section>
        {uses.length > 0 && (
          <>
            <h2 className="section-title">Used in</h2>
            <ul className="list">
              {uses.map((e) => {
                const q = e.usedFromStorage.filter((u) => u.itemId === original.id).reduce((s, u) => s + u.quantity, 0);
                return (
                  <li key={e.id}>
                    <a className="row" href={`#/entry/${encodeURIComponent(e.id)}`}>
                      <span className="row-main">
                        <span className="row-title">{e.category ? CATEGORY_LABELS[e.category] : 'Entry'}</span>
                        <span className="row-sub">{formatDate(e.date)}</span>
                      </span>
                      <span className="row-end">{formatQty({ quantity: q, unit: original.unit })}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <div className="btn-row">
          {original && (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
              Delete
            </button>
          )}
          <button type="submit" className="btn btn-primary">
            Save
          </button>
        </div>
      </form>
      {confirmDelete && (
        <Dialog title="Delete item?" onClose={() => setConfirmDelete(false)}>
          <p className="small">
            {uses.length
              ? `Removes “${original.name}” from storage and from the ${uses.length === 1 ? 'entry' : `${uses.length} entries`} that used it. Their costs stay as they are.`
              : `Removes “${original.name}” from storage.`}
          </p>
          <div className="btn-row dialog-actions">
            <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={remove}>
              Delete
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
