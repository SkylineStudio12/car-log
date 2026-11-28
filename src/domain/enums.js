// Enumerations from docs/data-model.md, with UI labels.
export const SCHEMA_VERSION = 1;

export const ENTRY_TYPES = ['refuel', 'service', 'expense', 'odometer', 'note'];
export const ENTRY_TYPE_LABELS = {
  refuel: 'Refuel',
  service: 'Service',
  expense: 'Expense',
  odometer: 'Odometer',
  note: 'Note',
};

export const FUEL_TYPES = ['diesel', 'petrol', 'lpg', 'electric', 'hybrid'];
export const FUEL_TYPE_LABELS = {
  diesel: 'Diesel',
  petrol: 'Petrol',
  lpg: 'LPG',
  electric: 'Electric',
  hybrid: 'Hybrid',
};

export const BRANDS = ['Lukoil', 'Petrom', 'OMV', 'MOL', 'Rompetrol', 'BP', 'other'];
export const BRAND_LABELS = { other: 'Other station' };
export const brandLabel = (b) => BRAND_LABELS[b] || b;

export const SERVICE_CATEGORIES = ['oil-service', 'tires', 'brakes', 'suspension', 'repair', 'maintenance', 'other'];
export const EXPENSE_CATEGORIES = ['insurance', 'tax', 'itp', 'vignette', 'parts', 'accessories', 'other'];
export const CATEGORY_LABELS = {
  'oil-service': 'Oil service',
  tires: 'Tires',
  brakes: 'Brakes',
  suspension: 'Suspension',
  repair: 'Repair',
  maintenance: 'Maintenance',
  insurance: 'Insurance',
  tax: 'Tax',
  itp: 'ITP (inspection)',
  vignette: 'Vignette',
  parts: 'Parts',
  accessories: 'Accessories',
  other: 'Other',
};
export const categoriesFor = (type) =>
  type === 'service' ? SERVICE_CATEGORIES : type === 'expense' ? EXPENSE_CATEGORIES : [];

export const CURRENCIES = ['RON', 'EUR', 'USD', 'MDL', 'HUF', 'CZK', 'BGN', 'RSD', 'PLN', 'CHF', 'GBP'];

export const VEHICLE_STATUSES = ['active', 'sold'];
export const ENTRY_SOURCES = ['app', 'mycar-import'];
