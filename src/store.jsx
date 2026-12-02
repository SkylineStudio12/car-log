// In-memory copy of the whole database, reloaded after every write.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as db from './db/db.js';
import { DEFAULT_SETTINGS } from './db/schema.js';

const Ctx = createContext(null);

// The selected vehicle is UI state, not data: kept in localStorage, not in
// the backup.
const ACTIVE_KEY = 'car-log:activeVehicle';
function readActive() {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function DataProvider({ children }) {
  const [state, setState] = useState({
    ready: false,
    error: null,
    vehicles: [],
    entries: [],
    reminders: [],
    storage: [],
    settings: DEFAULT_SETTINGS,
  });

  const [activeVehicleId, setActiveVehicleId] = useState(readActive);
  const selectVehicle = useCallback((id) => {
    setActiveVehicleId(id);
    try {
      localStorage.setItem(ACTIVE_KEY, id);
    } catch {
      /* private mode: the selection just isn't remembered */
    }
  }, []);

  const reload = useCallback(async () => {
    try {
      const d = await db.loadAll();
      setState({ ready: true, error: null, ...d });
    } catch (e) {
      setState((s) => ({ ...s, ready: true, error: String((e && e.message) || e) }));
    }
  }, []);

  useEffect(() => {
    reload();
    db.requestPersistence();
  }, [reload]);

  const actions = useMemo(() => {
    const write =
      (fn) =>
      async (...a) => {
        const r = await fn(...a);
        await reload();
        return r;
      };
    return {
      reload,
      saveVehicle: write(db.putVehicle),
      deleteVehicle: write(db.deleteVehicle),
      saveEntry: write(db.putEntry),
      deleteEntry: write(db.deleteEntry),
      saveReminder: write(db.putReminder),
      deleteReminder: write(db.deleteReminder),
      saveStorageItem: write(db.putStorageItem),
      deleteStorageItem: write(db.deleteStorageItem),
      saveSettings: write(db.saveSettings),
      replaceAll: write(db.replaceAll),
    };
  }, [reload]);

  const value = useMemo(
    () => ({ ...state, ...actions, activeVehicleId, selectVehicle }),
    [state, actions, activeVehicleId, selectVehicle],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useData = () => useContext(Ctx);

export function useActiveVehicle() {
  const { vehicles, activeVehicleId, selectVehicle } = useData();
  const vehicle = vehicles.find((v) => v.id === activeVehicleId) || defaultVehicle(vehicles);
  return [vehicle || null, selectVehicle];
}

function defaultVehicle(vehicles) {
  const byPurchase = (a, b) => Date.parse(b.purchase?.date || 0) - Date.parse(a.purchase?.date || 0);
  return vehicles.filter((v) => v.status !== 'sold').sort(byPurchase)[0] || vehicles.slice().sort(byPurchase)[0];
}
