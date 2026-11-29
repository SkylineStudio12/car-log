import { useEffect, useMemo, useRef, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { BackupBanner } from '../components/BackupBanner.jsx';
import { Icon } from '../components/Icons.jsx';
import { VehiclePicker } from '../components/VehiclePicker.jsx';
import { ComingUp } from '../components/ComingUp.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { ThemedImage } from '../components/ThemedImage.jsx';
import { useDueReminders } from './Reminders.jsx';
import { consumptionSegments, consumptionByEndId, overallConsumption } from '../domain/consumption.js';
import { currentOdometer } from '../domain/odometer.js';
import { costOfOwnership } from '../domain/cost.js';
import { ENTRY_TYPE_LABELS, CATEGORY_LABELS, FUEL_TYPE_LABELS, brandLabel } from '../domain/enums.js';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'refuel', label: 'Refuels' },
  { key: 'service', label: 'Service' },
  { key: 'expense', label: 'Expenses' },
];
import {
  formatDate,
  formatKm,
  formatLiters,
  formatMoney,
  formatUnitPrice,
  formatConsumption,
  formatMonthKey,
  formatNumber,
} from '../domain/format.js';

export function Home() {
  const data = useData();
  const { entries, settings } = data;
  const [vehicle] = useActiveVehicle();
  const heroRef = useHeroScroll();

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
  const shown = useMemo(() => (filter === 'all' ? own : own.filter((e) => e.type === filter)), [own, filter]);
  const groups = useMemo(() => groupByMonth(shown), [shown]);
  const cost = useMemo(() => (vehicle ? costOfOwnership(vehicle, own) : null), [vehicle, own]);

  if (!vehicle) {
    return (
      <main className="screen">
        <h1 className="screen-title">Car Log</h1>
        <p className="screen-sub">No vehicles yet</p>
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
      <section className={`vehicle-hero${sold ? ' vehicle-sold' : ''}`}>
        <div className="home-topbar">
          <a className="circle" href="#/reminders" aria-label={dueCount ? `Reminders, ${dueCount} due` : 'Reminders'}>
            <Icon name="bell" />
            {dueCount > 0 && <span className="notif-badge">{dueCount}</span>}
          </a>
          <div className="home-topbar-group">
            <a className="circle" href="#/vehicles" aria-label="My garage">
              <Icon name="vehicles" />
            </a>
            <a className="avatar-link" href="#/settings" aria-label="Settings">
              <Avatar src={settings.avatar} />
            </a>
          </div>
        </div>
        <div ref={heroRef} className={`vehicle-hero-photo${heroClass(vehicle)}`}>
          {vehicle.cutout || vehicle.cutoutDark ? (
            <>
              {(vehicle.scene || vehicle.sceneDark) && (
                <div className="hero-scene">
                  <ThemedImage light={vehicle.scene} dark={vehicle.sceneDark} />
                </div>
              )}
              <div className="hero-car hero-car-cut">
                <span className="hero-shadow" />
                <span className="hero-cast" aria-hidden="true">
                  <ThemedImage light={vehicle.cutout} dark={vehicle.cutoutDark} />
                </span>
                <ThemedImage light={vehicle.cutout} dark={vehicle.cutoutDark} />
              </div>
            </>
          ) : vehicle.photo || vehicle.photoDark ? (
            <div className="hero-car">
              <ThemedImage light={vehicle.photo} dark={vehicle.photoDark} />
            </div>
          ) : (
            <Icon name="vehicles" />
          )}
        </div>
        <div className="photo-glass">
          <div className="photo-glass-head">
            <div className="row-main">
              <VehiclePicker />
              <div className="vehicle-meta">
                {[vehicle.model, vehicle.year, FUEL_TYPE_LABELS[vehicle.fuelType]].filter(Boolean).join(' · ')}
                {sold && ` · sold ${formatDate(vehicle.sale?.date)}`}
              </div>
            </div>
            <a
              className="circle circle-action"
              href={`#/vehicle/${encodeURIComponent(vehicle.id)}`}
              aria-label="Vehicle details"
            >
              <Icon name="arrow" />
            </a>
          </div>
          <div className="photo-stats">
            <div>
              <div className="photo-stat-label">Odometer</div>
              <div className="photo-stat-value">
                {sold && vehicle.sale?.odometerEstimated ? '~' : ''}
                {formatNumber(odo)}
                <small>km</small>
              </div>
            </div>
            <div>
              <div className="photo-stat-label">Average</div>
              <div className="photo-stat-value">
                {formatNumber(overall.lPer100, 2, 2)}
                <small>L/100</small>
              </div>
            </div>
            <div>
              <div className="photo-stat-label">Cost</div>
              <div className="photo-stat-value">
                {formatNumber(cost.perKm, 2, 2)}
                <small>RON/km</small>
              </div>
            </div>
          </div>
        </div>
      </section>

      <BackupBanner />

      {!sold && <ComingUp vehicle={vehicle} />}

      {own.length > 0 && (
        <div className="tabs" role="group" aria-label="Filter">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
              <span className="count">{f.key === 'all' ? own.length : own.filter((e) => e.type === f.key).length}</span>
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

function heroClass(v) {
  if (v.cutout || v.cutoutDark) return ' hero-layered';
  return v.photo || v.photoDark ? '' : ' vehicle-hero-empty';
}

// Scroll progress of the hero animation, 0 at the top of the page and 1 after
// HERO_SCROLL px, written to --hero-p on the photo; CSS turns it into the
// car's zoom and slide (app.css, .hero-car).
const HERO_SCROLL = 220;

function useHeroScroll() {
  const ref = useRef(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const p = Math.min(1, Math.max(0, window.scrollY / HERO_SCROLL));
      if (ref.current) ref.current.style.setProperty('--hero-p', p.toFixed(3));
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

function EntryRow({ entry: e, consumption }) {
  const odo = e.odometer != null ? (e.odometerEstimated ? '~' : '') + formatKm(e.odometer) : null;
  const refuelLine =
    e.type === 'refuel'
      ? [
          e.liters != null && formatLiters(e.liters),
          e.unitPrice != null && formatUnitPrice(e.unitPrice, e.currency),
          consumption != null && formatConsumption(consumption),
          !e.isFull && 'partial',
        ]
          .filter(Boolean)
          .join(' · ')
      : null;
  const subNote = e.type !== 'note' && e.notes ? e.notes.split('\n')[0] : null;
  return (
    <li>
      <a className="row" href={`#/entry/${encodeURIComponent(e.id)}`}>
        <span className={`type-icon type-${e.type}`}>
          <Icon name={e.type} />
        </span>
        <span className="row-main">
          <span className="row-title">{entryTitle(e)}</span>
          <span className="row-sub">
            {[formatDate(e.date), odo, e.type === 'note' && e.place].filter(Boolean).join(' · ')}
          </span>
          {refuelLine && <span className="row-sub">{refuelLine}</span>}
          {subNote && <span className="row-sub">{subNote}</span>}
        </span>
        {e.amount != null && <span className="row-end">{formatMoney(e.amount, e.currency)}</span>}
      </a>
    </li>
  );
}
