// Voice entry: the structured draft GPT returns for a spoken entry, its
// checks, and how it fills the entry form. Pure functions, plus a one-slot
// hand-off from the recorder to the form it opens.
import { BRANDS, COST_CATEGORIES, CURRENCIES } from '../domain/enums.js';
import { fillThird } from '../domain/refuel.js';
import { toInputNumber } from '../domain/format.js';

export const DRAFT_TYPES = ['refuel', 'cost', 'odometer', 'note'];
const CATEGORIES = [...COST_CATEGORIES, 'other'];

const num = { type: ['number', 'null'] };
const str = { type: ['string', 'null'] };

/** JSON schema for OpenAI structured output (strict: every key required). */
export const DRAFT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'type',
    'date',
    'odometer',
    'liters',
    'unitPrice',
    'total',
    'currency',
    'isFull',
    'brand',
    'place',
    'category',
    'notes',
  ],
  properties: {
    type: { type: 'string', enum: DRAFT_TYPES },
    date: { ...str, description: 'Local date and time as YYYY-MM-DDTHH:mm, or null for now.' },
    odometer: { ...num, description: 'Odometer reading in km.' },
    liters: num,
    unitPrice: { ...num, description: 'Price per liter.' },
    total: { ...num, description: 'Total amount paid.' },
    currency: { type: ['string', 'null'], enum: [...CURRENCIES, null] },
    isFull: { type: ['boolean', 'null'], description: 'Full tank, for refuels.' },
    brand: { type: ['string', 'null'], enum: [...BRANDS, null] },
    place: { ...str, description: 'Station location or shop, as said.' },
    category: { type: ['string', 'null'], enum: [...CATEGORIES, null] },
    notes: str,
  },
};

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const pos = (v) => (isNum(v) && v > 0 ? v : null);
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Keeps only valid values from a model reply; null when unusable. */
export function normalizeDraft(raw) {
  if (!raw || typeof raw !== 'object' || !DRAFT_TYPES.includes(raw.type)) return null;
  return {
    type: raw.type,
    date: typeof raw.date === 'string' && DATE_RE.test(raw.date) ? raw.date : null,
    odometer: isNum(raw.odometer) && raw.odometer >= 0 ? Math.round(raw.odometer) : null,
    liters: pos(raw.liters),
    unitPrice: pos(raw.unitPrice),
    total: pos(raw.total),
    currency: CURRENCIES.includes(raw.currency) ? raw.currency : null,
    isFull: typeof raw.isFull === 'boolean' ? raw.isFull : null,
    brand: BRANDS.includes(raw.brand) ? raw.brand : null,
    place: text(raw.place),
    category: CATEGORIES.includes(raw.category) ? raw.category : null,
    notes: text(raw.notes),
  };
}

/**
 * Fills a fresh entry form (EntryForm's toForm shape) from a draft. Returns
 * the form and the refuel "last edited" order, so the form keeps filling in
 * the third of liters / price / total as the user corrects them.
 */
export function applyDraft(form, d) {
  const f = { ...form, money: { ...form.money } };
  if (d.date) f.date = d.date;
  if (d.odometer != null) f.odometer = String(d.odometer);
  if (d.place) f.place = d.place;
  if (d.notes) f.notes = d.notes;
  if (d.currency) f.money.currency = d.currency;
  let order = [];
  if (d.type === 'refuel') {
    if (d.brand) f.brand = d.brand;
    if (d.isFull != null) f.isFull = d.isFull;
    const vals = {
      liters: d.liters != null ? toInputNumber(d.liters, 2) : '',
      unitPrice: d.unitPrice != null ? toInputNumber(d.unitPrice, 3) : '',
      total: d.total != null ? toInputNumber(d.total, 2) : '',
    };
    // The pair to trust, in the form's order (most recent first).
    if (d.liters != null && d.unitPrice != null) order = ['unitPrice', 'liters'];
    else if (d.liters != null && d.total != null) order = ['total', 'liters'];
    else if (d.unitPrice != null && d.total != null) order = ['total', 'unitPrice'];
    const filled = d.total != null && order[0] === 'unitPrice' ? vals : fillThird(vals, order);
    f.liters = filled.liters;
    f.unitPrice = filled.unitPrice;
    f.money.amount = filled.total;
  } else if (d.type === 'cost') {
    if (d.category) f.category = d.category;
    if (d.total != null) f.money.amount = toInputNumber(d.total, 2);
  }
  return { form: f, order };
}

// One-slot hand-off: the recorder leaves a draft, the new-entry form takes it.
let pending = null;
export function setDraft(draft, transcript) {
  pending = { draft, transcript };
}
export function takeDraft(type) {
  const p = pending;
  if (!p || p.draft.type !== type) return null;
  pending = null;
  return p;
}
