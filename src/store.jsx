// In-memory copy of the whole database, reloaded after every write.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as db from './db/db.js';
import { DEFAULT_SETTINGS } from './db/schema.js';

const Ctx = createContext(null);

export function DataProvider({ children }) {
  const [state, setState] = useState({
    ready: false,
    error: null,
    vehicles: [],
    entries: [],
    reminders: [],
    settings: DEFAULT_SETTINGS,
  });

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
      saveSettings: write(db.saveSettings),
      replaceAll: write(db.replaceAll),
    };
  }, [reload]);

  const value = useMemo(() => ({ ...state, ...actions }), [state, actions]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useData = () => useContext(Ctx);

// The selected vehicle is UI state, not data: kept in localStorage, not in
// the backup.
const ACTIVE_KEY = 'car-log:activeVehicle';
const readActive = () => {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
};

export function useActiveVehicle() {
  const { vehicles } = useData();
  const [id, setId] = useState(readActive);
  const select = useCallback((next) => {
    setId(next);
    try {
      localStorage.setItem(ACTIVE_KEY, next);
    } catch {
      /* private mode: selection just isn't remembered */
    }
  }, []);
  const vehicle = vehicles.find((v) => v.id === id) || defaultVehicle(vehicles);
  return [vehicle || null, select];
}

function defaultVehicle(vehicles) {
  const byPurchase = (a, b) => Date.parse(b.purchase?.date || 0) - Date.parse(a.purchase?.date || 0);
  return vehicles.filter((v) => v.status !== 'sold').sort(byPurchase)[0] || vehicles.slice().sort(byPurchase)[0];
}
