import { useMemo, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { BackupBanner } from '../components/BackupBanner.jsx';
import { Icon } from '../components/Icons.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { VehiclePicker } from '../components/VehiclePicker.jsx';
import { ComingUp } from '../components/ComingUp.jsx';
import { consumptionSegments, consumptionByEndId, overallConsumption } from '../domain/consumption.js';
import { currentOdometer } from '../domain/odometer.js';
import { costOfOwnership } from '../domain/cost.js';
import { ENTRY_TYPES, ENTRY_TYPE_LABELS, CATEGORY_LABELS, FUEL_TYPE_LABELS, brandLabel } from '../domain/enums.js';

const FILTERS = [
  { key: 'all', label: 'Toate' },
  { key: 'refuel', label: 'Alimentări' },
  { key: 'service', label: 'Service' },
  { key: 'expense', label: 'Cheltuieli' },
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
  const { entries, vehicles } = useData();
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
  const [filter, setFilter] = useState('all');
  const shown = useMemo(() => (filter === 'all' ? own : own.filter((e) => e.type === filter)), [own, filter]);
  const groups = useMemo(() => groupByMonth(shown), [shown]);
  const cost = useMemo(() => (vehicle ? costOfOwnership(vehicle, own) : null), [vehicle, own]);

  if (!vehicle) {
    return (
      <main className="screen">
        <h1 className="screen-title">Car Log</h1>
        <p className="screen-sub">Nicio mașină încă</p>
        <section className="card intro-card">
          <p>Fiecare plin, fiecare revizie, fiecare leu. Totul într-un singur loc.</p>
          <a className="btn btn-primary btn-block" href="#/vehicle/new">
            <Icon name="plus" /> Adaugă o mașină
          </a>
          <a className="btn btn-block" href="#/settings">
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
      <div className={`stack${vehicles.length > 1 ? ' stack-more' : ''}`}>
        <section className={`vehicle-card${sold ? ' vehicle-sold' : ''}`}>
          <div className="vehicle-card-head">
            <div className="row-main">
              <VehiclePicker />
              <div className="vehicle-meta">
                {[vehicle.model, vehicle.year, FUEL_TYPE_LABELS[vehicle.fuelType]].filter(Boolean).join(' · ')}
                {sold && ` · vândută ${formatDate(vehicle.sale?.date)}`}
              </div>
            </div>
            <a
              className="circle circle-action"
              href={`#/vehicle/${encodeURIComponent(vehicle.id)}`}
              aria-label="Detalii mașină"
            >
              <Icon name="arrow" />
            </a>
          </div>
          <div className="tags">
            <span className="tag">
              {sold && vehicle.sale?.odometerEstimated ? '~' : ''}
              {formatKm(odo)}
            </span>
            {overall.lPer100 != null && <span className="tag">{formatConsumption(overall.lPer100)}</span>}
            {cost.perKm != null && <span className="tag">{formatNumber(cost.perKm, 2, 2)} lei/km</span>}
          </div>
          <div className="photo-panel">
            {vehicle.photo ? <img src={vehicle.photo} alt="" /> : <Icon name="vehicles" />}
          </div>
        </section>
      </div>

      <BackupBanner />

      {!sold && (
        <div className="btn-row">
          <a className="btn btn-primary" href="#/entry/new/refuel">
            <Icon name="refuel" /> Alimentare
          </a>
          <button type="button" className="btn btn-light" onClick={() => setChoosing(true)}>
            <Icon name="plus" /> Altceva
          </button>
        </div>
      )}

      {!sold && <ComingUp vehicle={vehicle} />}

      {own.length > 0 && (
        <div className="tabs" role="group" aria-label="Filtru">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
              <span className="count">{f.key === 'all' ? own.length : own.filter((e) => e.type === f.key).length}</span>
            </button>
          ))}
        </div>
      )}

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
