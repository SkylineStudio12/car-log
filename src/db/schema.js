// IndexedDB schema. Shared by the app and scripts/render-gate.mjs.
export const DB_NAME = 'car-log';
export const DB_VERSION = 2;
export const STORES = {
  vehicles: 'vehicles',
  entries: 'entries',
  reminders: 'reminders',
  storage: 'storage',
  meta: 'meta',
};
export const SETTINGS_KEY = 'settings';
export const DEFAULT_SETTINGS = { baseCurrency: 'RON', lastBackupAt: null, avatar: null };

export function upgrade(db) {
  if (!db.objectStoreNames.contains('vehicles')) db.createObjectStore('vehicles', { keyPath: 'id' });
  if (!db.objectStoreNames.contains('entries')) {
    const s = db.createObjectStore('entries', { keyPath: 'id' });
    s.createIndex('vehicleId', 'vehicleId');
  }
  if (!db.objectStoreNames.contains('reminders')) {
    const s = db.createObjectStore('reminders', { keyPath: 'id' });
    s.createIndex('vehicleId', 'vehicleId');
  }
  if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
  // v2: parts and consumables on the shelf.
  if (!db.objectStoreNames.contains('storage')) db.createObjectStore('storage', { keyPath: 'id' });
}
