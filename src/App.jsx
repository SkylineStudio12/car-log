import { useEffect, useLayoutEffect, useState } from 'react';
import { watchParallaxRange } from './parallax.js';
import { Storage } from './screens/Storage.jsx';
import { useRoute } from './router.js';
import { registerServiceWorker } from './sw-register.js';
import { DataProvider, useData } from './store.jsx';
import { TabBar } from './components/TabBar.jsx';
import { DeskNav } from './components/DeskNav.jsx';
import { useWide } from './useWide.js';
import { Home, LogPage } from './screens/Home.jsx';
import { Stats } from './screens/Stats.jsx';
import { ForecastPage, KmPage } from './screens/CostPages.jsx';
import { Reminders } from './screens/Reminders.jsx';
import { Vehicles } from './screens/Vehicles.jsx';
import { Settings } from './screens/Settings.jsx';
import { EntryRoute } from './screens/EntryForm.jsx';

function Screen({ path }) {
  const { ready, error } = useData();
  if (error)
    return (
      <main className="screen">
        <div className="banner banner-warning">Can't open the database: {error}</div>
      </main>
    );
  if (!ready) return null;
  if (path.startsWith('/entry/')) return <EntryRoute />;
  if (path === '/log') return <LogPage />;
  if (path === '/stats/forecast') return <ForecastPage />;
  if (path === '/stats/km') return <KmPage />;
  if (path.startsWith('/stats')) return <Stats />;
  if (path.startsWith('/reminder')) return <Reminders />;
  if (path.startsWith('/vehicle')) return <Vehicles />;
  if (path.startsWith('/settings')) return <Settings />;
  if (path.startsWith('/storage')) return <Storage />;
  return <Home />;
}

export function App() {
  const path = useRoute();
  const wide = useWide();
  const [applyUpdate, setApplyUpdate] = useState(null);

  useEffect(() => {
    registerServiceWorker((apply) => setApplyUpdate(() => apply));
  }, []);

  // Layout effect: it runs inside a page transition's update, before the
  // router restores the scroll position on Back (router.js).
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  useEffect(() => watchParallaxRange(), []);

  return (
    <DataProvider>
      <div className={`app${wide ? ' app-wide' : ''}${path.startsWith('/entry/') ? ' app-no-tabbar' : ''}`}>
        {/* Shade behind the iOS status bar (app.css). */}
        <div className="status-scrim" aria-hidden="true" />
        {wide && <DeskNav path={path} />}
        <Screen path={path} />
        {applyUpdate && (
          <button type="button" className="update-banner" onClick={applyUpdate}>
            Update available. Tap to reload.
          </button>
        )}
        {/* Entry forms end in their own Save button: no tab bar there. */}
        {!wide && !path.startsWith('/entry/') && <TabBar path={path} />}
      </div>
    </DataProvider>
  );
}
