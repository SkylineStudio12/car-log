import { useEffect, useState } from 'react';
import { Icon } from './Icons.jsx';
import { useActiveVehicle } from '../store.jsx';
import { PlusButton } from './PlusMenu.jsx';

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

// Geometry of the bar: three circles of BTN px, GAP px apart. The blob behind
// them is drawn in SVG from the same numbers, so they live here and reach the
// CSS as custom properties.
const BTN = 56;
const GAP = 2;
const BLEED = 16; // room around the circles for the blur of the goo filter

// Three dark circles melted together where they meet (metaball look): blur
// the circles, then sharpen the alpha so overlapping halos form a neck, and
// draw the crisp circles on top.
function Goo() {
  const w = BTN * 3 + GAP * 2 + BLEED * 2;
  const h = BTN + BLEED * 2;
  const r = BTN / 2;
  return (
    <svg className="tabbar-goo" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <defs>
        <filter id="tabbar-goo" x="-10%" y="-30%" width="120%" height="160%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="12" result="blur" />
          <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -5" result="goo" />
          <feComposite in="SourceGraphic" in2="goo" operator="over" />
        </filter>
      </defs>
      <g filter="url(#tabbar-goo)">
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={BLEED + r + i * (BTN + GAP)} cy={BLEED + r} r={r} />
        ))}
      </g>
    </svg>
  );
}

// Home · + (new refuel) · Stats. Reminders, Vehicles and Settings are
// reached from the Home top bar (bell, garage, avatar), so they count as Home.
export function TabBar({ path }) {
  const [vehicle] = useActiveVehicle();
  const canRefuel = vehicle && vehicle.status !== 'sold';
  const onStats = path.startsWith('/stats');
  const onRefuel = path === '/entry/new/refuel';
  const hidden = useHideOnScroll(path);
  const [menuOpen, setMenuOpen] = useState(false);
  const cls = ['tabbar', hidden && !menuOpen && 'tabbar-hidden', menuOpen && 'tabbar-menu-open'].filter(Boolean);
  return (
    <nav
      className={cls.join(' ')}
      style={{ '--tab-btn': `${BTN}px`, '--tab-gap': `${GAP}px`, '--tab-bleed': `${BLEED}px` }}
    >
      <Goo />
      <a href="#/" aria-current={!onStats && !onRefuel ? 'page' : undefined} aria-label="Home">
        <Icon name="home" />
        <span className="sr-only">Home</span>
      </a>
      {canRefuel ? (
        <PlusButton active={onRefuel} onOpenChange={setMenuOpen} />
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
