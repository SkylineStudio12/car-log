import { useEffect, useState } from 'react';
import { Icon } from './Icons.jsx';
import { useActiveVehicle } from '../store.jsx';

// Hide the bar while moving down a page (finger swiping up), show it again
// on the way back, near the top, and on every screen change.
const SHOW_NEAR_TOP = 80;
const MIN_DELTA = 8;

function useHideOnScroll(path) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(false), [path]);
  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        const maxY = document.documentElement.scrollHeight - window.innerHeight;
        if (y < SHOW_NEAR_TOP) setHidden(false);
        else if (y > maxY - 2) {
          // Ignore the iOS bounce at the bottom edge.
        } else if (y - last > MIN_DELTA) setHidden(true);
        else if (last - y > MIN_DELTA) setHidden(false);
        if (Math.abs(y - last) > MIN_DELTA || y < SHOW_NEAR_TOP) last = y;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return hidden;
}

// Home · + (new refuel) · Stats. Reminders, Vehicles and Settings are
// reached from the Home top bar (bell, garage, avatar), so they count as Home.
export function TabBar({ path }) {
  const [vehicle] = useActiveVehicle();
  const canRefuel = vehicle && vehicle.status !== 'sold';
  const onStats = path.startsWith('/stats');
  const onRefuel = path === '/entry/new/refuel';
  const hidden = useHideOnScroll(path);
  return (
    <nav className={hidden ? 'tabbar tabbar-hidden' : 'tabbar'}>
      <a href="#/" aria-current={!onStats && !onRefuel ? 'page' : undefined} aria-label="Home">
        <Icon name="home" />
        <span className="sr-only">Home</span>
      </a>
      {canRefuel ? (
        <a
          className="tab-plus"
          href="#/entry/new/refuel"
          aria-current={onRefuel ? 'page' : undefined}
          aria-label="Add refuel"
        >
          <Icon name="plus" />
          <span className="sr-only">Add refuel</span>
        </a>
      ) : (
        <span className="tab-plus" aria-disabled="true" aria-label="Add refuel (no active vehicle)">
          <Icon name="plus" />
        </span>
      )}
      <a href="#/stats" aria-current={onStats ? 'page' : undefined} aria-label="Stats">
        <Icon name="stats" />
        <span className="sr-only">Stats</span>
      </a>
    </nav>
  );
}
