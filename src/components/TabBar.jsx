import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons.jsx';
import { useActiveVehicle } from '../store.jsx';
import { PlusButton } from './PlusMenu.jsx';
import { Liquid } from 'liquid-gooey';

// Hide the bar while moving down a page (finger swiping up), show it again
// on the way back, near the top, and on every screen change.
const SHOW_NEAR_TOP = 80;
const MIN_DELTA = 8;

function useHideOnScroll(path) {
  const [hidden, setHidden] = useState(false);
  const lastRef = useRef(0);
  useEffect(() => {
    setHidden(false);
    // Back restores the page's scroll position (router.js): that jump is
    // not the finger moving, so it must not hide the bar.
    const f = requestAnimationFrame(() => (lastRef.current = window.scrollY));
    return () => cancelAnimationFrame(f);
  }, [path]);
  useEffect(() => {
    lastRef.current = window.scrollY;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        const last = lastRef.current;
        const maxY = document.documentElement.scrollHeight - window.innerHeight;
        if (y < SHOW_NEAR_TOP) setHidden(false);
        else if (y > maxY - 2) {
          // Ignore the iOS bounce at the bottom edge.
        } else if (y - last > MIN_DELTA) setHidden(true);
        else if (last - y > MIN_DELTA) setHidden(false);
        if (Math.abs(y - last) > MIN_DELTA || y < SHOW_NEAR_TOP) lastRef.current = y;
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

// Geometry of the bar: three circles of BTN px, GAP px apart. The liquid
// behind them (liquid-gooey) bridges circles that sit closer than its blur.
const BTN = 62;
const GAP = 4;
const BLEED = 16; // room below the bar for the goo and its shadow when hidden
const GOO_BLUR = 13;
const TUCK = 'smooth';
const GOO_SHADOW = '0 10px 18px rgba(15, 17, 15, 0.3)';

// Home · + (new refuel) · Stats. Reminders, Vehicles and Settings are
// reached from the Home top bar (bell, garage, avatar), so they count as Home.
export function TabBar({ path }) {
  const [vehicle] = useActiveVehicle();
  const canRefuel = vehicle && vehicle.status !== 'sold';
  const onStats = path.startsWith('/stats');
  const onRefuel = path === '/entry/new/refuel';
  const hidden = useHideOnScroll(path);
  const [menuOpen, setMenuOpen] = useState(false);
  // With the + menu open, Home and Stats melt into the + so the menu can sit
  // around it; they come back once the droplets are in again.
  const tuck = menuOpen ? BTN + GAP : 0;
  const cls = ['tabbar', hidden && !menuOpen && 'tabbar-hidden', menuOpen && 'tabbar-menu-open'].filter(Boolean);
  return (
    <nav
      className={cls.join(' ')}
      style={{ '--tab-btn': `${BTN}px`, '--tab-gap': `${GAP}px`, '--tab-bleed': `${BLEED}px` }}
    >
      <Liquid className="tabbar-liquid" blur={GOO_BLUR} contrast={40} fill="var(--tabbar-goo)" shadow={GOO_SHADOW}>
        <Liquid.Item className="tab-side" x={tuck} transition={TUCK}>
          <a
            href="#/"
            tabIndex={menuOpen ? -1 : undefined}
            aria-current={!onStats && !onRefuel ? 'page' : undefined}
            aria-label="Home"
          >
            <Icon name="home" />
            <span className="sr-only">Home</span>
          </a>
        </Liquid.Item>
        <Liquid.Item className="tab-center">
          {canRefuel ? (
            <PlusButton active={onRefuel} onOpenChange={setMenuOpen} />
          ) : (
            <span className="tab-plus" aria-disabled="true" aria-label="Add refuel (no active vehicle)">
              <Icon name="plus" />
            </span>
          )}
        </Liquid.Item>
        <Liquid.Item className="tab-side" x={-tuck} transition={TUCK}>
          <a
            href="#/stats"
            tabIndex={menuOpen ? -1 : undefined}
            aria-current={onStats ? 'page' : undefined}
            aria-label="Stats"
          >
            <Icon name="stats" />
            <span className="sr-only">Stats</span>
          </a>
        </Liquid.Item>
      </Liquid>
    </nav>
  );
}
