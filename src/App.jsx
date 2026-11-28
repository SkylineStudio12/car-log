import { useEffect, useState } from 'react';
import { useRoute } from './router.js';
import { registerServiceWorker } from './sw-register.js';
import { DataProvider, useData } from './store.jsx';
import { TabBar } from './components/TabBar.jsx';
import { Home } from './screens/Home.jsx';
import { Stats } from './screens/Stats.jsx';
import { Reminders } from './screens/Reminders.jsx';
import { Vehicles } from './screens/Vehicles.jsx';
import { Settings } from './screens/Settings.jsx';
import { EntryRoute } from './screens/EntryForm.jsx';

function Screen({ path }) {
  const { ready, error } = useData();
  if (error)
    return (
      <main className="screen">
        <div className="banner banner-warning">Nu pot deschide baza de date: {error}</div>
      </main>
    );
  if (!ready) return null;
  if (path.startsWith('/entry/')) return <EntryRoute />;
  if (path.startsWith('/stats')) return <Stats />;
  if (path.startsWith('/reminder')) return <Reminders />;
  if (path.startsWith('/vehicle')) return <Vehicles />;
  if (path.startsWith('/settings')) return <Settings />;
  return <Home />;
}

export function App() {
  const path = useRoute();
  const [applyUpdate, setApplyUpdate] = useState(null);

  useEffect(() => {
    registerServiceWorker((apply) => setApplyUpdate(() => apply));
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  return (
    <DataProvider>
      <div className="app">
        <Screen path={path} />
        {applyUpdate && (
          <button type="button" className="update-banner" onClick={applyUpdate}>
            Actualizare disponibilă. Atinge pentru a reîncărca.
          </button>
        )}
        <TabBar path={path} />
      </div>
    </DataProvider>
  );
}
