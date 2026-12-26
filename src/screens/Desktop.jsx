// Desktop layouts: the overview and the costs page, several cards at once.
// Same data and components as the phone screens.
import { useMemo } from 'react';
import { useData } from '../store.jsx';
import { useHomePicture, coverDesk } from '../cover.js';
import { BackupBanner } from '../components/BackupBanner.jsx';
import { ThemedImage } from '../components/ThemedImage.jsx';
import { Icon } from '../components/Icons.jsx';
import { DueCard, ReminderBar } from '../components/Due.jsx';
import { EntryRow, newestFirst } from '../components/Log.jsx';
import { AreaChart } from '../components/Charts.jsx';
import { KmSplit, kmParts } from '../components/KmSplit.jsx';
import { HeroTitle } from './Home.jsx';
import { ForecastCard, CategoryCard, timeTicks } from './Stats.jsx';
import { useDueReminders } from './Reminders.jsx';
import { compact } from './costData.js';
import { consumptionByEndId, consumptionSegments, overallConsumption } from '../domain/consumption.js';
import { costOfOwnership } from '../domain/cost.js';
import { currentOdometer, kmInRange } from '../domain/odometer.js';
import { FUEL_TYPE_LABELS } from '../domain/enums.js';
import {
  categorySplit,
  consumptionByPeriod,
  cumulativeCost,
  periodRange,
  statsEnd,
  yearTotals,
} from '../domain/stats.js';
import { formatKm, formatNumber } from '../domain/format.js';

export function DesktopOverview({ vehicle }) {
  const { entries } = useData();
  const own = useMemo(() => newestFirst(entries, vehicle), [entries, vehicle]);
  const segments = useMemo(() => consumptionSegments(own), [own]);
  const consumption = useMemo(() => consumptionByEndId(segments), [segments]);
  const cost = useMemo(() => costOfOwnership(vehicle, own), [vehicle, own]);
  const run = useMemo(() => {
    const { start, end } = periodRange('ALL', statsEnd(vehicle, own), own);
    return cumulativeCost(own, start, end);
  }, [vehicle, own]);
  const due = useDueReminders(vehicle);
  const sold = vehicle.status === 'sold';
  const photo = useHomePicture() === 'photo' && (vehicle.photo || vehicle.photoDark);
  const facts = [
    { icon: 'odometer', label: 'Odometer', value: formatKm(currentOdometer(vehicle, own)) },
    cost.km != null && { icon: 'path', label: 'Together', value: formatKm(cost.km) },
    { icon: 'drop', label: 'Average', value: `${formatNumber(overallConsumption(segments).lPer100, 1, 1)} L/100` },
    { icon: 'coins', label: 'Real cost', value: `${formatNumber(cost.perKm, 2, 2)} RON/km` },
  ].filter(Boolean);
  const urgent = due.length > 0 && due[0].due.status !== 'unknown' ? due[0] : null;

  return (
    <main className="screen desk">
      <BackupBanner />
      <div className="desk-grid">
        <section className={`desk-hero${sold ? ' hero-sold' : ''}`}>
          <a
            className="desk-hero-picture"
            href={`#/vehicle/${encodeURIComponent(vehicle.id)}`}
            aria-label="Vehicle details"
          >
            {photo ? (
              <ThemedImage light={vehicle.photo} dark={vehicle.photoDark || vehicle.photo} />
            ) : (
              <img src={coverDesk} alt="" width="1920" height="1000" />
            )}
          </a>
          <HeroTitle vehicle={vehicle}>
            {[vehicle.year, FUEL_TYPE_LABELS[vehicle.fuelType]?.toLowerCase()].filter(Boolean).join(', ')}
          </HeroTitle>
          <ul className="desk-facts">
            {facts.map((f, i) => (
              <li key={f.label} className={i === 0 ? 'is-hot' : undefined}>
                <span>
                  <Icon name={f.icon} />
                </span>
                <div>
                  {f.label}
                  <b>{f.value}</b>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card desk-due">
          <div className="card-head">
            <h2 className="section-title">
              Coming <b>up</b>
            </h2>
            <a className="muted" href="#/reminders">
              {due.length === 1 ? '1 reminder' : `${due.length} reminders`}
            </a>
          </div>
          {!due.length && <p className="muted">Nothing tracked yet.</p>}
          {urgent && !sold && <DueCard r={urgent} />}
          {!sold && due.slice(urgent ? 1 : 0, 4).map((r) => <ReminderBar key={r.id} r={r} />)}
        </section>

        <a className="card link-card" href="#/stats">
          <span className="card-head">
            <span className="section-title">Running costs</span>
            <span className="card-value">
              {formatNumber(run.total, 0)}
              <small>RON</small>
            </span>
          </span>
          {run.points.length > 2 && (
            <AreaChart
              points={run.points}
              ticks={timeTicks(run.points)}
              format={compact}
              width={430}
              height={190}
              label="Running costs added up"
            />
          )}
        </a>
        <ForecastCard vehicle={vehicle} own={own} chart={{ width: 430, height: 190 }} />
        <section className="card desk-latest">
          <div className="card-head">
            <h2 className="section-title">Latest</h2>
            <a className="circle" href="#/log" aria-label="Open the log">
              <Icon name="arrow" />
            </a>
          </div>
          <ul className="plain-list">
            {own.slice(0, 3).map((e, i) => (
              <EntryRow key={e.id} entry={e} consumption={consumption.get(e.id)} hot={i === 0} />
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

export function DesktopCosts({ vehicle, own }) {
  const cost = useMemo(() => costOfOwnership(vehicle, own), [vehicle, own]);
  const { rows, total, split, run } = useMemo(() => {
    const { start, end } = periodRange('ALL', statsEnd(vehicle, own), own);
    const segments = consumptionSegments(own);
    const fuel = new Map(consumptionByPeriod(segments, 'year').map((r) => [r.key, r]));
    const years = yearTotals(own, start, end).map((r) => {
      const y = Number(r.key);
      const from = new Date(y, 0, 1);
      const to = new Date(y, 11, 31, 23, 59, 59);
      const km = kmInRange(own, from < start ? start : from, to > end ? end : to);
      return { key: r.key, cost: r.total, km, liters: fuel.get(r.key)?.liters, lPer100: fuel.get(r.key)?.lPer100 };
    });
    const all = overallConsumption(segments);
    const spent = years.reduce((s, r) => s + r.cost, 0);
    return {
      rows: years,
      total: { key: 'Total', cost: spent, km: kmInRange(own, start, end), liters: all.liters, lPer100: all.lPer100 },
      split: categorySplit(own),
      run: cumulativeCost(own, start, end),
    };
  }, [vehicle, own]);
  const sold = vehicle.status === 'sold';
  return (
    <main className="screen desk">
      <div className="desk-grid desk-costs">
        <a className="card link-card desk-km" href="#/stats/km">
          <span className="muted">One kilometer costs</span>
          <span className="km-value">
            {formatNumber(cost.perKm, 2, 2)}
            <small>RON</small>
          </span>
          {cost.perKm != null && <KmSplit parts={kmParts(cost, sold)} labels />}
        </a>
        <CategoryCard split={split} within="since you started logging" />
        <section className="card desk-table">
          <table className="table">
            <thead>
              <tr>
                {['Year', 'Kilometers', 'Liters', 'L/100 km', 'Costs, RON', 'Per km'].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...rows, total].map((r) => (
                <tr key={r.key} className={r === total ? 'table-total' : undefined}>
                  <td>{r.key}</td>
                  <td>{formatNumber(r.km)}</td>
                  <td>{formatNumber(r.liters, 0)}</td>
                  <td>{formatNumber(r.lPer100, 2, 2)}</td>
                  <td>{formatNumber(r.cost, 0)}</td>
                  <td>{r.km ? formatNumber(r.cost / r.km, 2, 2) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card desk-run">
          <span className="card-head">
            <span className="section-title">Running costs</span>
            <span className="card-value">
              {formatNumber(run.total, 0)}
              <small>RON</small>
            </span>
          </span>
          {run.points.length > 2 && (
            <AreaChart
              points={run.points}
              ticks={timeTicks(run.points)}
              format={compact}
              width={560}
              height={210}
              label="Running costs added up"
            />
          )}
        </section>
        <ForecastCard vehicle={vehicle} own={own} chart={{ width: 560, height: 210 }} />
      </div>
    </main>
  );
}
