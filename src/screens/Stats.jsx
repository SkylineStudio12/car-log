import { useMemo, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { useWide } from '../useWide.js';
import { PageHeader } from '../components/PageHeader.jsx';
import { VehiclePicker } from '../components/VehiclePicker.jsx';
import { AreaChart, CostColumns, ForecastBars } from '../components/Charts.jsx';
import { SectionTitle } from '../components/SectionTitle.jsx';
import { HatchBar } from '../components/Due.jsx';
import { KmSplit, kmParts } from '../components/KmSplit.jsx';
import { Icon } from '../components/Icons.jsx';
import { DesktopCosts } from './Desktop.jsx';
import { consumptionSegments, overallConsumption, segmentsInRange } from '../domain/consumption.js';
import { costOfOwnership } from '../domain/cost.js';
import { kmInRange } from '../domain/odometer.js';
import {
  categorySplit,
  consumptionByPeriod,
  GROUPS,
  GROUP_LABELS,
  PERIODS,
  DEFAULT_PERIOD,
  monthKey,
  monthRange,
  statsEnd,
  periodRange,
  periodSince,
  yearTotals,
  yearSpan,
  monthsOfYear,
  cumulativeCost,
  lastMonths,
  movingAverage,
} from '../domain/stats.js';
import {
  formatMoney,
  formatConsumption,
  formatKm,
  formatNumber,
  formatMonthKey,
  monthShort,
} from '../domain/format.js';
import { compact, rangeText, shortMonth, useForecast } from './costData.js';

// Stats period: a setting for this device, like the theme (see theme.js).
const PERIOD_KEY = 'car-log:stats-period';

function getPeriod() {
  try {
    const v = localStorage.getItem(PERIOD_KEY);
    return PERIODS.some((p) => p.key === v) ? v : DEFAULT_PERIOD;
  } catch {
    return DEFAULT_PERIOD;
  }
}

function savePeriod(key) {
  try {
    localStorage.setItem(PERIOD_KEY, key);
  } catch {
    /* private mode: applies for this session only */
  }
}

/** Most month columns that fit across the costs card. */
const MAX_MONTH_COLS = 6;

/** Month labels for spans up to ~14 months, year labels beyond. */
export function timeTicks(points) {
  if (points.length < 2) return [];
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const months = (t1 - t0) / (30.4 * 86400000);
  const out = [];
  const d = new Date(t0);
  if (months <= 14) {
    d.setDate(15);
    const step = months > 7 ? 2 : 1;
    for (let i = 0; d.getTime() <= t1; i++) {
      if (d.getTime() >= t0 && i % step === 0) out.push({ t: d.getTime(), label: monthShort(d.getMonth()) });
      d.setMonth(d.getMonth() + 1);
    }
  } else {
    d.setMonth(6, 1);
    for (; d.getTime() <= t1; d.setFullYear(d.getFullYear() + 1)) {
      if (d.getTime() >= t0) out.push({ t: d.getTime(), label: String(d.getFullYear()) });
    }
  }
  return out;
}

/** Everything on Stats that follows the period picked in the header. */
function usePeriod(vehicle, own, period) {
  return useMemo(() => {
    if (!vehicle) return null;
    const year = typeof period === 'object' ? period.year : null;
    const { start, end } = periodRange(period, statsEnd(vehicle, own), own);
    const segments = segmentsInRange(consumptionSegments(own), start, end);
    // Short periods and a single calendar year read better month by month;
    // the last 12 months or more, by year.
    const byMonth = year != null || (period !== '1Y' && period !== 'ALL');
    const run = cumulativeCost(own, start, end);
    const km = kmInRange(own, start, end);
    const months = monthRange(monthKey(start.toISOString()), monthKey(end.toISOString())).length;
    return {
      span: yearSpan(own, statsEnd(vehicle, own)),
      run,
      km,
      segments,
      byMonth,
      overall: overallConsumption(segments),
      rows: consumptionByPeriod(segments, byMonth ? 'month' : 'year'),
      perKm: km ? run.total / km : null,
      split: categorySplit(own, start, end),
      // One column per year under All time, the 12 months of a drilled-in
      // year, otherwise the last months of the period (max 6).
      cols:
        year != null
          ? monthsOfYear(own, year, end)
          : period === 'ALL'
            ? yearTotals(own, start, end)
            : lastMonths(own, end, Math.min(MAX_MONTH_COLS, months), start),
    };
  }, [vehicle, own, typeof period === 'object' ? period.year : period]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function Stats() {
  const { entries } = useData();
  const [vehicle] = useActiveVehicle();
  const wide = useWide();
  const own = useMemo(() => (vehicle ? entries.filter((e) => e.vehicleId === vehicle.id) : []), [entries, vehicle]);
  if (!vehicle) {
    return (
      <main className="screen">
        <PageHeader title="Stats" />
        <p className="empty">No vehicles.</p>
      </main>
    );
  }
  return wide ? <DesktopCosts vehicle={vehicle} own={own} /> : <PhoneStats vehicle={vehicle} own={own} />;
}

function PhoneStats({ vehicle, own }) {
  const { vehicles } = useData();
  const [range, setRangeState] = useState(getPeriod);
  // A year drilled into from the All time year columns. Not stored: a reload
  // goes back to the drop-down period. Tied to the vehicle it was picked on.
  const [drill, setDrill] = useState(null);
  const year = drill && drill.vehicleId === vehicle.id ? drill.year : null;
  const chooseRange = (key) => {
    setDrill(null);
    setRangeState(key);
    savePeriod(key);
  };
  const p = usePeriod(vehicle, own, year != null ? { year } : range);
  const cost = useMemo(() => costOfOwnership(vehicle, own), [vehicle, own]);
  const { run, perKm, km } = p;
  const since = periodSince(year != null ? { year } : range);
  const within = year != null ? `in ${year}` : range === 'ALL' ? 'since you started logging' : `in the ${since}`;

  return (
    <main className="screen screen-stats">
      <PageHeader
        title={
          <>
            {vehicles.length > 1 && <VehiclePicker />}
            <h1 className="stats-total">
              {formatNumber(run.total, 0)}
              <small>RON</small>
            </h1>
          </>
        }
        subtitle={`Running costs${km ? ` in ${formatKm(km)}` : ''}`}
        right={
          <label className="pill-select">
            <span>{year ?? PERIODS.find((x) => x.key === range).label}</span>
            <Icon name="updown" />
            <select
              value={year != null ? `Y${year}` : range}
              onChange={(e) => !e.target.value.startsWith('Y') && chooseRange(e.target.value)}
              aria-label="Statistics period"
            >
              {PERIODS.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                </option>
              ))}
              {year != null && <option value={`Y${year}`}>{year}</option>}
            </select>
          </label>
        }
      />
      {run.points.length > 2 ? (
        <AreaChart points={run.points} ticks={timeTicks(run.points)} format={compact} label="Running costs added up" />
      ) : (
        <p className="empty">No costs in this period.</p>
      )}

      <CostsCard
        key={vehicle.id}
        p={p}
        yearly={range === 'ALL' && year == null}
        year={year}
        perKm={perKm}
        onYear={(y) => setDrill({ vehicleId: vehicle.id, year: Number(y) })}
        onClose={() => setDrill(null)}
      />
      <ForecastCard vehicle={vehicle} own={own} />
      <KmCard cost={cost} sold={vehicle.status === 'sold'} />
      <ConsumptionCard p={p} within={within} logged={own.some((e) => e.type === 'refuel')} />
      <CategoryCard split={p.split} within={within} />
    </main>
  );
}

/** Costs by year or month; a year opens into its months. */
function CostsCard({ p, yearly, year, perKm, onYear, onClose }) {
  const [selMonth, setSelMonth] = useState(null);
  const { cols, span } = p;
  const shown = cols.filter((r) => !r.after);
  const sel = (yearly ? null : shown.find((r) => r.key === selMonth)) || shown[shown.length - 1] || cols[0];
  const step = (d) => {
    setSelMonth(null);
    onYear(year + d);
  };
  return (
    <section className="card costs-card">
      <div className="card-head">
        <h2 className="section-title">{yearly ? 'By year' : year != null ? 'By month' : 'Last months'}</h2>
        {year != null ? (
          <div className="year-stepper" role="group" aria-label="Year">
            <button type="button" aria-label="Previous year" disabled={year <= span.first} onClick={() => step(-1)}>
              <Icon name="back" />
            </button>
            <span aria-live="polite">{year}</span>
            <button type="button" aria-label="Next year" disabled={year >= span.last} onClick={() => step(1)}>
              <Icon name="back" />
            </button>
            <button type="button" aria-label="All years" onClick={onClose}>
              <Icon name="close" />
            </button>
          </div>
        ) : (
          perKm != null && <span className="muted">{formatNumber(perKm, 2, 2)} RON per km</span>
        )}
      </div>
      {!yearly && (
        <p className="costs-month">
          <span className="muted">{formatMonthKey(sel.key)}</span>
          <b>
            {formatNumber(sel.total, 0)}
            <small>RON</small>
          </b>
        </p>
      )}
      <CostColumns
        rows={cols.map((r) => ({ ...r, label: yearly ? r.key : shortMonth(r.key), disabled: r.after }))}
        selected={sel.key}
        onSelect={yearly ? onYear : setSelMonth}
        label={yearly ? 'Years' : 'Months'}
      />
      <ul className="group-row">
        {GROUPS.map((g) => (
          <li key={g}>
            <span className="muted">{GROUP_LABELS[g]}</span>
            <b>{formatNumber(sel.groups[g], 0)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ForecastCard({ vehicle, own, chart = {} }) {
  const f = useForecast(vehicle, own);
  if (!f || !f.months) return null;
  return (
    <a className="card link-card" href="#/stats/forecast">
      <span className="card-head">
        <span className="section-title">Next 6 months</span>
        <span className="card-value">
          {rangeText(f.low, f.high)}
          <small>RON</small>
        </span>
      </span>
      <ForecastBars past={f.past} future={f.future} selected={f.peak} height={196} label="Costs by month" {...chart} />
    </a>
  );
}

function KmCard({ cost, sold }) {
  if (cost.perKm == null)
    return (
      <a className="card link-card" href="#/stats/km">
        <span className="card-head">
          <span className="section-title">One kilometer</span>
          <Icon name="chevronRight" />
        </span>
      </a>
    );
  return (
    <a className="card link-card" href="#/stats/km">
      <span className="card-head">
        <span className="section-title">One kilometer costs</span>
        <span className="card-value">
          {formatNumber(cost.perKm, 2, 2)}
          <small>RON</small>
        </span>
      </span>
      <KmSplit parts={kmParts(cost, sold)} className="km-split-small" />
    </a>
  );
}

function ConsumptionCard({ p, within, logged }) {
  const { segments, overall, rows, byMonth } = p;
  // Wider smoothing with more data: ~1/15 of the fills, odd, at least 5.
  const trendWindow = Math.max(5, Math.round(segments.length / 15) | 1);
  const linePoints = segments.map((x) => ({ t: Date.parse(x.endDate), y: x.lPer100 }));
  return (
    <section className="card">
      <SectionTitle
        title="Consumption"
        info={
          linePoints.length
            ? `Full tanks ${within}. Line: average over ${trendWindow} fills. Dots: each full tank. Dashed: average for the period, ${formatConsumption(overall.lPer100)}.`
            : null
        }
      />
      {linePoints.length ? (
        <>
          <p className="big-number">
            {formatNumber(overall.lPer100, 2, 2)}
            <small>L/100 km</small>
          </p>
          {linePoints.length > 1 && (
            <AreaChart
              points={movingAverage(linePoints, trendWindow)}
              dots={linePoints}
              ticks={timeTicks(linePoints)}
              zeroBased={false}
              reference={overall.lPer100}
              width={318}
              height={180}
              format={(v) => formatNumber(v, 2, 0)}
              label="Consumption over time"
            />
          )}
          <table className="table">
            <thead>
              <tr>
                <th>{byMonth ? 'Month' : 'Year'}</th>
                <th>Km</th>
                <th>Liters</th>
                <th>L/100</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((y) => (
                <tr key={y.key}>
                  <td>{byMonth ? `${shortMonth(y.key)} ${y.key.slice(0, 4)}` : y.key}</td>
                  <td>{formatNumber(y.km)}</td>
                  <td>{formatNumber(y.liters, 0)}</td>
                  <td>{formatNumber(y.lPer100, 2, 2)}</td>
                </tr>
              ))}
              <tr className="table-total">
                <td>Total</td>
                <td>{formatNumber(overall.km)}</td>
                <td>{formatNumber(overall.liters, 0)}</td>
                <td>{formatNumber(overall.lPer100, 2, 2)}</td>
              </tr>
            </tbody>
          </table>
        </>
      ) : (
        <p className="muted small">
          {logged
            ? 'No full-to-full fills in this period.'
            : 'You need at least two full tanks with an odometer reading.'}
        </p>
      )}
    </section>
  );
}

export function CategoryCard({ split, within }) {
  return (
    <section className="card category-card">
      <SectionTitle
        title="By category"
        info={
          split.length
            ? `Everything you spent on this car ${within}, converted to RON. Bars are scaled to the largest category; the percentage is its share of the total.`
            : null
        }
      />
      {split.length ? (
        <ul className="bars">
          {split.map((c, i) => (
            <li key={c.key}>
              <span>{c.label}</span>
              <b>
                {formatMoney(c.total, 'RON', 0)}
                <small>{formatNumber(c.share * 100, 0)}%</small>
              </b>
              <HatchBar pct={(c.total / split[0].total) * 100} className={i === 0 ? 'hatch-accent' : ''} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">No expenses in this period.</p>
      )}
    </section>
  );
}
