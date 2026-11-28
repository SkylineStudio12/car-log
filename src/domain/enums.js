// Enumerations from docs/data-model.md, with Romanian labels.
export const SCHEMA_VERSION = 1;

export const ENTRY_TYPES = ['refuel', 'service', 'expense', 'odometer', 'note'];
export const ENTRY_TYPE_LABELS = {
  refuel: 'Alimentare',
  service: 'Service',
  expense: 'Cheltuială',
  odometer: 'Kilometraj',
  note: 'Notă',
};

export const FUEL_TYPES = ['diesel', 'petrol', 'lpg', 'electric', 'hybrid'];
export const FUEL_TYPE_LABELS = {
  diesel: 'Motorină',
  petrol: 'Benzină',
  lpg: 'GPL',
  electric: 'Electric',
  hybrid: 'Hibrid',
};

export const BRANDS = ['Lukoil', 'Petrom', 'OMV', 'MOL', 'Rompetrol', 'BP', 'other'];
export const BRAND_LABELS = { other: 'Altă benzinărie' };
export const brandLabel = (b) => BRAND_LABELS[b] || b;

export const SERVICE_CATEGORIES = ['oil-service', 'tires', 'brakes', 'suspension', 'repair', 'maintenance', 'other'];
export const EXPENSE_CATEGORIES = ['insurance', 'tax', 'itp', 'vignette', 'parts', 'accessories', 'other'];
export const CATEGORY_LABELS = {
  'oil-service': 'Schimb ulei',
  tires: 'Anvelope',
  brakes: 'Frâne',
  suspension: 'Suspensie',
  repair: 'Reparație',
  maintenance: 'Întreținere',
  insurance: 'Asigurare',
  tax: 'Impozit',
  itp: 'ITP',
  vignette: 'Rovinietă',
  parts: 'Piese',
  accessories: 'Accesorii',
  other: 'Altele',
};
export const categoriesFor = (type) =>
  type === 'service' ? SERVICE_CATEGORIES : type === 'expense' ? EXPENSE_CATEGORIES : [];

export const CURRENCIES = ['RON', 'EUR', 'USD', 'MDL', 'HUF', 'CZK', 'BGN', 'RSD', 'PLN', 'CHF', 'GBP'];

export const VEHICLE_STATUSES = ['active', 'sold'];
export const ENTRY_SOURCES = ['app', 'mycar-import'];
