import { useMemo, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { BackupBanner } from '../components/BackupBanner.jsx';
import { Icon } from '../components/Icons.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { VehiclePicker } from '../components/VehiclePicker.jsx';
import { ComingUp } from '../components/ComingUp.jsx';
import { consumptionSegments, consumptionByEndId, overallConsumption } from '../domain/consumption.js';
import { currentOdometer } from '../domain/odometer.js';
import { ENTRY_TYPES, ENTRY_TYPE_LABELS, CATEGORY_LABELS, brandLabel } from '../domain/enums.js';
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
  const { entries } = useData();
  const [vehicle] = useActiveVehicle();
  const [choosing, setChoosing] = useState(false);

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
  const groups = useMemo(() => groupByMonth(own), [own]);

  if (!vehicle) {
    return (
      <main className="screen">
        <h1 className="screen-title">Car Log</h1>
        <p className="screen-sub">Nicio mașină încă</p>
        <section className="hero hero-empty">
          <p>Fiecare plin, fiecare revizie, fiecare leu. Totul într-un singur loc.</p>
          <a className="btn btn-accent" href="#/vehicle/new">
            <Icon name="plus" /> Adaugă o mașină
          </a>
          <a className="btn btn-dark-soft" href="#/settings">
            Importă un backup
          </a>
        </section>
      </main>
    );
  }

  const sold = vehicle.status === 'sold';
  const odo = currentOdometer(vehicle, own);

  return (
    <main className="screen">
      <section className={`hero${sold ? ' hero-sold' : ''}`}>
        {vehicle.photo && <img className="hero-photo" src={vehicle.photo} alt="" />}
        <div className="hero-scrim" />
        <span className="hero-note">{sold ? `Vândută ${formatDate(vehicle.sale?.date)}` : vehicle.model || ''}</span>
        <div className="glass">
          <div className="glass-wide">
            <VehiclePicker />
          </div>
          <div>
            <div className="stat-label">Kilometraj</div>
            <div className="stat-value">
              {sold && vehicle.sale?.odometerEstimated ? '~' : ''}
              {formatNumber(odo)}
              <small>km</small>
            </div>
          </div>
          <div>
            <div className="stat-label">Consum mediu</div>
            <div className="stat-value stat-accent">
              {formatNumber(overall.lPer100, 2, 2)}
              <small>L/100</small>
            </div>
          </div>
        </div>
      </section>

      <BackupBanner />

      {!sold && (
        <div className="btn-row">
          <a className="btn btn-accent" href="#/entry/new/refuel">
            <Icon name="refuel" /> Alimentare
          </a>
          <button type="button" className="btn btn-primary" onClick={() => setChoosing(true)}>
            <Icon name="plus" /> Altceva
          </button>
        </div>
      )}

      {!sold && <ComingUp vehicle={vehicle} />}

      {own.length === 0 && <p className="empty">Nicio înregistrare încă.</p>}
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

      {choosing && (
        <Dialog title="Adaugă" onClose={() => setChoosing(false)}>
          <ul className="list">
            {ENTRY_TYPES.map((t) => (
              <li key={t}>
                <a className="row" href={`#/entry/new/${t}`} onClick={() => setChoosing(false)}>
                  <span className={`type-icon type-${t}`}>
                    <Icon name={t} />
                  </span>
                  <span className="row-main">{ENTRY_TYPE_LABELS[t]}</span>
                </a>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </main>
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
  if (e.type === 'refuel') return [e.brand && brandLabel(e.brand), e.place].filter(Boolean).join(' · ') || 'Alimentare';
  if (e.type === 'service' || e.type === 'expense') {
    const cat = e.category ? CATEGORY_LABELS[e.category] : ENTRY_TYPE_LABELS[e.type];
    return [cat, e.place].filter(Boolean).join(' · ');
  }
  if (e.type === 'note') return (e.notes || 'Notă').split('\n')[0];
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
          !e.isFull && 'parțial',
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
