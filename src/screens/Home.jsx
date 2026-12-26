import { useEffect, useMemo, useRef } from 'react';
import { PARALLAX_MAX } from '../parallax.js';
import { useData, useActiveVehicle } from '../store.jsx';
import { useWide } from '../useWide.js';
import { useHomePicture, coverHome } from '../cover.js';
import { BackupBanner } from '../components/BackupBanner.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Icon } from '../components/Icons.jsx';
import { ComingUp } from '../components/Due.jsx';
import { Log, newestFirst } from '../components/Log.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { ThemedImage } from '../components/ThemedImage.jsx';
import { DesktopOverview } from './Desktop.jsx';
import { useDueReminders } from './Reminders.jsx';
import { consumptionSegments, overallConsumption } from '../domain/consumption.js';
import { currentOdometer } from '../domain/odometer.js';
import { costOfOwnership } from '../domain/cost.js';
import { formatDate, formatKm, formatNumber } from '../domain/format.js';

export function Home() {
  const [vehicle] = useActiveVehicle();
  const wide = useWide();
  if (!vehicle) return <Welcome />;
  return wide ? <DesktopOverview vehicle={vehicle} /> : <PhoneHome vehicle={vehicle} />;
}

/** The log on its own page: the desktop's Log tab (on a phone it is on Home). */
export function LogPage() {
  const { entries } = useData();
  const [vehicle] = useActiveVehicle();
  const own = useMemo(() => newestFirst(entries, vehicle), [entries, vehicle]);
  if (!vehicle) return <Welcome />;
  return (
    <main className="screen screen-log">
      <Log own={own} />
    </main>
  );
}

function Welcome() {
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

function PhoneHome({ vehicle }) {
  const { entries, settings } = useData();
  const heroRef = useParallax();
  const own = useMemo(() => newestFirst(entries, vehicle), [entries, vehicle]);
  const overall = useMemo(() => overallConsumption(consumptionSegments(own)), [own]);
  const cost = useMemo(() => costOfOwnership(vehicle, own), [vehicle, own]);
  const due = useDueReminders(vehicle);
  const sold = vehicle.status === 'sold';
  const photo = useHomePicture() === 'photo' && (vehicle.photo || vehicle.photoDark);
  const dueCount = due.filter((r) => r.due.status === 'overdue' || r.due.status === 'soon').length;

  return (
    <main className="screen screen-home">
      <section ref={heroRef} className={`hero${sold ? ' hero-sold' : ''}${photo ? ' hero-photo' : ''}`}>
        {/* Tapping the picture opens the vehicle's details. */}
        <HeroPicture vehicle={vehicle} photo={photo} />
        <div className="home-topbar">
          <a
            className="circle circle-glass"
            href="#/reminders"
            aria-label={dueCount ? `Reminders, ${dueCount} due` : 'Reminders'}
          >
            <Icon name="bell" />
            {dueCount > 0 && <span className="notif-badge">{dueCount}</span>}
          </a>
          <div className="home-topbar-group">
            <a className="circle circle-glass" href="#/vehicles" aria-label="Garage">
              <Icon name="vehicles" />
            </a>
            <a className="avatar-link" href="#/settings" aria-label="Settings">
              <Avatar src={settings.avatar} className="circle-glass" />
            </a>
          </div>
        </div>
        <HeroTitle vehicle={vehicle}>
          {sold && vehicle.sale?.odometerEstimated ? '~' : ''}
          {formatKm(currentOdometer(vehicle, own))}
        </HeroTitle>
      </section>

      <div className="home-cards">
        <div className="mini-cards">
          <MiniCard icon="drop" label="Average" unit="L/100" href="#/stats">
            {formatNumber(overall.lPer100, 1, 1)}
          </MiniCard>
          <MiniCard icon="coins" label="Real cost" unit="RON/km" href="#/stats/km">
            {formatNumber(cost.perKm, 2, 2)}
          </MiniCard>
        </div>
        {!sold && <ComingUp vehicle={vehicle} />}
        <BackupBanner />
      </div>

      <Log own={own} />
    </main>
  );
}

function MiniCard({ icon, label, unit, href, children }) {
  return (
    <a className="mini-card" href={href}>
      <span className="mini-card-label">
        {label}
        <Icon name={icon} />
      </span>
      <span className="mini-card-value">
        {children}
        <small>{unit}</small>
      </span>
    </a>
  );
}

function HeroPicture({ vehicle, photo }) {
  return (
    <a
      href={`#/vehicle/${encodeURIComponent(vehicle.id)}`}
      aria-label="Vehicle details"
      data-vt={photo ? 'car-photo' : undefined}
      data-vt-id={vehicle.id}
      className="hero-picture"
    >
      {photo ? (
        <ThemedImage light={vehicle.photo} dark={vehicle.photoDark || vehicle.photo} />
      ) : (
        <img src={coverHome} alt="" width="1170" height="1350" />
      )}
    </a>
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

/** The vehicle's name, large, with `children` under it. With several vehicles,
 * tapping the name switches vehicle (an invisible native select over it, so
 * iOS shows its own picker). */
export function HeroTitle({ vehicle, children }) {
  const { vehicles } = useData();
  const [, onSelect] = useActiveVehicle();
  const sold = vehicle.status === 'sold';
  return (
    <div className="hero-title">
      <h1 className="hero-title-name">
        {vehicle.name}
        {vehicles.length > 1 && (
          <>
            <Icon name="updown" />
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
          </>
        )}
      </h1>
      <p className="hero-title-sub">
        {children}
        {sold && `, sold ${formatDate(vehicle.sale?.date)}`}
      </p>
    </div>
  );
}
