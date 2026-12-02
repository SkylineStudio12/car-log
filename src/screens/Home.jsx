import { useEffect, useMemo, useRef, useState } from 'react';
import { PARALLAX_MAX } from '../parallax.js';
import { useData, useActiveVehicle } from '../store.jsx';
import { BackupBanner } from '../components/BackupBanner.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Icon } from '../components/Icons.jsx';
import { ComingUp } from '../components/ComingUp.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { ThemedImage } from '../components/ThemedImage.jsx';
import { useDueReminders } from './Reminders.jsx';
import { consumptionSegments, consumptionByEndId, overallConsumption } from '../domain/consumption.js';
import { currentOdometer } from '../domain/odometer.js';
import { costOfOwnership } from '../domain/cost.js';
import { ENTRY_TYPE_LABELS, CATEGORY_LABELS, brandLabel, isCostType } from '../domain/enums.js';

// The Costs filter covers both stored cost types (service and expense).
const inFilter = (e, key) => (key === 'cost' ? isCostType(e.type) : e.type === key);

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'refuel', label: 'Refuels' },
  { key: 'cost', label: 'Costs' },
];
import {
  formatDate,
  formatKm,
  formatLiters,
  formatMoney,
  formatConsumption,
  formatMonthKey,
  formatNumber,
  monthShort,
} from '../domain/format.js';

export function Home() {
  const data = useData();
  const { entries, settings } = data;
  const [vehicle, selectVehicle] = useActiveVehicle();
  const heroRef = useParallax();

  const own = useMemo(
    () =>
      vehicle
        ? entries.filter((e) => e.vehicleId === vehicle.id).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
        : [],
    [entries, vehicle],
  );
  const segments = useMemo(() => consumptionSegments(own), [own]);
  const consumption = useMemo(() => consumptionByEndId(segments), [segments]);
  const overall = useMemo(() => overallConsumption(segments), [segments]);
  const due = useDueReminders(vehicle);
  const [filter, setFilter] = useState('all');
  const shown = useMemo(() => (filter === 'all' ? own : own.filter((e) => inFilter(e, filter))), [own, filter]);
  const groups = useMemo(() => groupByMonth(shown), [shown]);
  const cost = useMemo(() => (vehicle ? costOfOwnership(vehicle, own) : null), [vehicle, own]);

  if (!vehicle) {
    return (
      <main className="screen">
        <PageHeader title="Car Log" subtitle="No vehicles yet" />
        <section className="card intro-card">
          <p>Every fill-up, every service, every expense. All in one place.</p>
          <a className="btn btn-primary btn-block" href="#/vehicle/new">
            <Icon name="plus" /> Add a vehicle
          </a>
          <a className="btn btn-block" href="#/settings">
            Import a backup
          </a>
        </section>
      </main>
    );
  }

  const sold = vehicle.status === 'sold';
  const dueCount = due.filter((r) => r.due.status === 'overdue' || r.due.status === 'soon').length;
  const odo = currentOdometer(vehicle, own);

  return (
    <main className="screen">
      <section ref={heroRef} className={`vehicle-hero${sold ? ' vehicle-sold' : ''}`}>
        <div className="home-topbar">
          <a className="circle" href="#/reminders" aria-label={dueCount ? `Reminders, ${dueCount} due` : 'Reminders'}>
            <Icon name="bell" />
            {dueCount > 0 && <span className="notif-badge">{dueCount}</span>}
          </a>
          <div className="home-topbar-group">
            <a className="circle" href="#/vehicles" aria-label="Garage">
              <Icon name="vehicles" />
            </a>
            <a className="avatar-link" href="#/settings" aria-label="Settings">
              <Avatar src={settings.avatar} />
            </a>
          </div>
        </div>
        {/* Tapping the photo opens the vehicle's details. */}
        <a
          href={`#/vehicle/${encodeURIComponent(vehicle.id)}`}
          aria-label="Vehicle details"
          data-vt="car-photo"
          data-vt-id={vehicle.id}
          className={`vehicle-hero-photo${vehicle.photo || vehicle.photoDark ? '' : ' vehicle-hero-empty'}`}
        >
          {vehicle.photo || vehicle.photoDark ? (
            <ThemedImage light={vehicle.photo} dark={vehicle.photoDark} />
          ) : (
            <Icon name="vehicles" />
          )}
        </a>
        <HeroTitle vehicle={vehicle} vehicles={data.vehicles} onSelect={selectVehicle} />
        <div className="stat-cards">
          <StatCard icon="odometer" label="Odometer" unit="km">
            {sold && vehicle.sale?.odometerEstimated ? '~' : ''}
            {formatNumber(odo)}
          </StatCard>
          <StatCard icon="refuel" label="Average" unit="L/100">
            {formatNumber(overall.lPer100, 2, 2)}
          </StatCard>
          <StatCard icon="expense" label="Cost" unit="RON/km">
            {formatNumber(cost.perKm, 2, 2)}
          </StatCard>
        </div>
      </section>

      <BackupBanner />

      {!sold && <ComingUp vehicle={vehicle} />}

      {own.length > 0 && (
        <div className="tabs" role="group" aria-label="Filter">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
              <span className="count">
                {f.key === 'all' ? own.length : own.filter((e) => inFilter(e, f.key)).length}
              </span>
            </button>
          ))}
        </div>
      )}

      {own.length === 0 && <p className="empty">No entries yet.</p>}
      {groups.map(([key, list]) => (
        <section key={key}>
          <h2 className="month-header">{formatMonthKey(key)}</h2>
          <ul className="list">
            {list.map((e) => (
              <EntryRow key={e.id} entry={e} consumption={consumption.get(e.id)} />
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}

function StatCard({ icon, label, unit, children }) {
  return (
    <div className="stat-card">
      <span className="stat-card-icon">
        <Icon name={icon} />
      </span>
      <span className="stat-card-label">{label}</span>
      <span className="stat-card-value">
        {children}
        <small>{unit}</small>
      </span>
    </div>
  );
}

// Parallax: writes the page scroll (in px, unitless, capped once the hero is off screen)
// to --scroll on the hero; CSS moves the photo and title slower than the page.

function useParallax() {
  const ref = useRef(null);
  useEffect(() => {
    // Scroll-driven CSS animation does it smoothly where supported (app.css).
    if (window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()')) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = Math.min(PARALLAX_MAX, Math.max(0, window.scrollY));
      if (ref.current) ref.current.style.setProperty('--scroll', String(Math.round(y)));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return ref;
}

// Dark or light text for the title, from the average brightness of the part
// of the photo it sits on (left half, top 45%). null: no photo, use the theme.
const INK_DARK = '#0f110f';
const INK_LIGHT = '#f2f3f1';

function usePhotoInk(src) {
  const [ink, setInk] = useState(null);
  useEffect(() => {
    setInk(null);
    if (!src) return;
    let live = true;
    const img = new Image();
    img.src = src;
    // decode() makes sure the pixels are ready before drawing; Safari can
    // otherwise hand back a blank (transparent) canvas.
    const ready = img.decode ? img.decode() : new Promise((res) => (img.onload = res));
    ready
      .then(() => {
        const c = document.createElement('canvas');
        c.width = 24;
        c.height = 16;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, img.naturalWidth / 2, img.naturalHeight * 0.45, 0, 0, 24, 16);
        const d = ctx.getImageData(0, 0, 24, 16).data;
        // Average over opaque pixels only; none means the read failed.
        let sum = 0;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 128) continue;
          sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          n += 1;
        }
        if (live && n > 0) setInk(sum / n > 140 ? INK_DARK : INK_LIGHT);
      })
      .catch(() => {
        /* unreadable image: keep the theme color */
      });
    return () => {
      live = false;
    };
  }, [src]);
  return ink;
}

/** Make in small caps, the vehicle's name large, the year under it. With
 * several vehicles, tapping the name switches vehicle (an invisible native
 * select over it, so iOS shows its own picker). */
function HeroTitle({ vehicle, vehicles, onSelect }) {
  const { make, name, year } = vehicle;
  const sold = vehicle.status === 'sold';
  const showMake = make && make.trim().toLowerCase() !== (name || '').trim().toLowerCase();
  const light = usePhotoInk(vehicle.photo || vehicle.photoDark);
  const dark = usePhotoInk(vehicle.photoDark || vehicle.photo);
  const style = {};
  if (light) style['--hero-ink-light'] = light;
  if (dark) style['--hero-ink-dark'] = dark;
  return (
    <div className="hero-title" style={style}>
      {showMake && <div className="hero-title-make">{make}</div>}
      <div className="hero-title-name">
        {name}
        {vehicles.length > 1 && (
          <select
            className="hero-title-switch"
            value={vehicle.id}
            onChange={(e) => onSelect(e.target.value)}
            aria-label="Choose vehicle"
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
                {v.status === 'sold' ? ' (sold)' : ''}
              </option>
            ))}
          </select>
        )}
      </div>
      {(year || sold) && (
        <div className="hero-title-year">
          {[year, sold && `Sold ${formatDate(vehicle.sale?.date)}`].filter(Boolean).join(' · ')}
        </div>
      )}
    </div>
  );
}

function groupByMonth(list) {
  const groups = [];
  let cur = null;
  for (const e of list) {
    const d = new Date(e.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!cur || cur[0] !== key) groups.push((cur = [key, []]));
    cur[1].push(e);
  }
  return groups;
}

export function entryTitle(e) {
  if (e.type === 'refuel') return [e.brand && brandLabel(e.brand), e.place].filter(Boolean).join(' · ') || 'Refuel';
  if (e.type === 'service' || e.type === 'expense') {
    const cat = e.category ? CATEGORY_LABELS[e.category] : ENTRY_TYPE_LABELS[e.type];
    return [cat, e.place].filter(Boolean).join(' · ');
  }
  if (e.type === 'note') return (e.notes || 'Note').split('\n')[0];
  return ENTRY_TYPE_LABELS[e.type];
}

/** Day and short month ("1 Nov"): the list is already grouped by month. */
function dayMonth(iso) {
  const d = new Date(iso);
  return `${d.getDate()} ${monthShort(d.getMonth())}`;
}

/**
 * One entry, always two lines: what it was and the amount on top; when,
 * where on the odometer and (refuels) the consumption or litres below.
 * Notes and refuel details stay on the entry's own page.
 */
function EntryRow({ entry: e, consumption }) {
  const odo = e.odometer != null ? (e.odometerEstimated ? '~' : '') + formatKm(e.odometer) : null;
  const sub = [dayMonth(e.date), odo, e.type === 'note' && e.place].filter(Boolean).join(' · ');
  let side = null;
  if (e.type === 'refuel')
    side = consumption != null ? formatConsumption(consumption) : e.liters != null ? formatLiters(e.liters) : null;
  return (
    <li>
      <a className="row entry-row" href={`#/entry/${encodeURIComponent(e.id)}`}>
        <span className={`type-icon type-${e.type}`}>
          <Icon name={e.type} />
        </span>
        <span className="row-main">
          <span className="row-title" data-vt="entry-title" data-vt-id={e.id}>
            {entryTitle(e)}
          </span>
          <span className="row-sub">{sub}</span>
        </span>
        {(e.amount != null || side) && (
          <span className="row-end">
            {e.amount != null && <span>{formatMoney(e.amount, e.currency)}</span>}
            {side && <span className="row-end-sub">{side}</span>}
          </span>
        )}
      </a>
    </li>
  );
}
