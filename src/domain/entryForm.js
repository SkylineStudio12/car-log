// Entry form values: input strings to and from a stored entry. Used by the
// entry form and by voice entry, which saves without opening it.
import { parseDecimal, toInputNumber, toInputDateTime, fromInputDateTime, toIsoLocal, formatNumber } from './format.js';
import { newId } from '../id.js';

const str = (n) => (n != null ? String(n) : '');

export function toForm(type, e, prefillOdometer) {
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

export function fromForm(type, f, { original, vehicleId, storageLimit }) {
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
