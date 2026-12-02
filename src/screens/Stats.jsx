import { useMemo, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { VehiclePicker } from '../components/VehiclePicker.jsx';
import { Donut, AreaChart, MonthColumns, BandChart } from '../components/Charts.jsx';
import { InfoHead, SectionTitle } from '../components/SectionTitle.jsx';
import { forecastCosts } from '../domain/forecast.js';
import { consumptionSegments, overallConsumption, segmentsInRange } from '../domain/consumption.js';
import { costOfOwnership } from '../domain/cost.js';
import { kmInRange } from '../domain/odometer.js';
import {
  costsByPeriod,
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
  formatKm,
  formatConsumption,
  formatNumber,
  formatMonthKey,
  monthShort,
} from '../domain/format.js';

const GROUP_COLORS = {
  fuel: 'var(--color-chart-1)',
  service: 'var(--color-chart-2)',
  expense: 'var(--color-chart-accent)',
};
const SERIES = GROUPS.map((g) => ({ key: g, label: GROUP_LABELS[g], color: GROUP_COLORS[g] }));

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

/** Most month columns that fit across the Monthly costs card. */
const MAX_MONTH_COLS = 6;

/** 12.3K style axis labels. */
const compact = (v) => (v >= 1000 ? `${formatNumber(v / 1000, 1, 0)}K` : formatNumber(v, 0));

/** Month labels for spans up to ~14 months, year labels beyond. */
function timeTicks(points) {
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

export function Stats() {
  const { entries, reminders } = useData();
  const [vehicle] = useActiveVehicle();
  const [range, setRangeState] = useState(getPeriod);
  const setRange = (key) => {
    setRangeState(key);
    savePeriod(key);
  };
  // A year drilled into from the All time year columns. Not stored: a reload
  // goes back to the drop-down period. Tied to the vehicle it was picked on.
  const [drill, setDrill] = useState(null);
  const year = drill && vehicle && drill.vehicleId === vehicle.id ? drill.year : null;
  const period = year != null ? { year } : range;
  const [selYear, setSelYear] = useState(null);
  const [selMonth, setSelMonth] = useState(null);
  const chooseRange = (key) => {
    setDrill(null);
    setRange(key);
  };
  const openYear = (key) => {
    setDrill({ vehicleId: vehicle.id, year: Number(key) });
    setSelYear(String(key));
    setSelMonth(null);
  };
  const closeYear = () => {
    setDrill(null);
    setSelMonth(null);
  };
  const [selForecast, setSelForecast] = useState(null);

  const own = useMemo(() => (vehicle ? entries.filter((e) => e.vehicleId === vehicle.id) : []), [entries, vehicle]);
  const s = useMemo(() => {
    if (!vehicle) return null;
    return {
      allSegments: consumptionSegments(own),
      cost: costOfOwnership(vehicle, own),
      years: costsByPeriod(own, 'year'),
      forecast: forecastCosts({ vehicle, entries: own, reminders, now: new Date() }),
    };
  }, [vehicle, own, reminders]);
  // Everything that follows the period picked in the header.
  const p = useMemo(() => {
    if (!vehicle) return null;
    const { start, end } = periodRange(period, statsEnd(vehicle, own), own);
    const segments = segmentsInRange(s.allSegments, start, end);
    // Short periods and a single calendar year read better month by month;
    // the last 12 months or more, by year.
    const byMonth = year != null || (range !== '1Y' && range !== 'ALL');
    const run = cumulativeCost(own, start, end);
    const km = kmInRange(own, start, end);
    const months = monthRange(monthKey(start.toISOString()), monthKey(end.toISOString())).length;
    return {
      end,
      start,
      span: yearSpan(own, statsEnd(vehicle, own)),
      run,
      segments,
      byMonth,
      overall: overallConsumption(segments),
      rows: consumptionByPeriod(segments, byMonth ? 'month' : 'year'),
      perKm: km ? run.total / km : null,
      split: categorySplit(own, start, end),
      // Column chart: one column per year under All time, the 12 months of a
      // drilled-in year, otherwise the last months of the period (max 6).
      cols:
        year != null
          ? monthsOfYear(own, year, end)
          : range === 'ALL'
            ? yearTotals(own, start, end)
            : lastMonths(own, end, Math.min(MAX_MONTH_COLS, months), start),
    };
  }, [vehicle, own, s, range, year]);

  if (!vehicle) {
    return (
      <main className="screen">
        <PageHeader title="Stats" subtitle="Statistics" />
        <p className="empty">No vehicles.</p>
      </main>
    );
  }

  const { cost, years, forecast } = s;
  const { run, segments, overall, rows, byMonth, perKm, split, cols, span } = p;
  const since = periodSince(period);
  const within = year != null ? `in ${year}` : range === 'ALL' ? 'since you started logging' : `in the ${since}`;
  const ticks = timeTicks(run.points);
  const yearly = year == null && range === 'ALL';
  const shown = cols.filter((r) => !r.after);
  const month = yearly
    ? cols.find((r) => r.key === selYear) || cols[cols.length - 1]
    : shown.find((r) => r.key === selMonth) || shown[shown.length - 1] || cols[0];
  const unconverted = cost.unconverted;

  const groupTotals = years.rows.reduce(
    (a, r) => ({
      fuel: a.fuel + r.groups.fuel,
      service: a.service + r.groups.service,
      expense: a.expense + r.groups.expense,
    }),
    { fuel: 0, service: 0, expense: 0 },
  );
  const depreciation = cost.purchaseRon - cost.saleRon;
  const donut = [
    { label: 'Depreciation', value: Math.max(0, depreciation), color: 'var(--color-chart-3)' },
    { label: 'Fuel', value: groupTotals.fuel, color: 'var(--color-chart-1)' },
    { label: 'Service', value: groupTotals.service, color: 'var(--color-chart-2)' },
    { label: 'Expenses', value: groupTotals.expense, color: 'var(--color-chart-accent)' },
  ].filter((d) => d.value > 0);

  // Wider smoothing with more data: ~1/15 of the fills, odd, at least 5.
  const trendWindow = Math.max(5, Math.round(segments.length / 15) | 1);
  const linePoints = segments.map((x) => ({ t: Date.parse(x.endDate), y: x.lPer100 }));

  return (
    <main className="screen">
      <PageHeader
        title={<VehiclePicker />}
        subtitle="Statistics"
        right={
          <select
            className="period-select"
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
        }
      />

      <section className="stats-hero">
        <div className="stats-hero-label">Running costs · {since}</div>
        <div className="stats-hero-value">
          {formatNumber(run.total, 0)}
          <small>RON</small>
        </div>
        <div className="stats-hero-sub">
          <span className="stats-hero-pill">{run.count} entries</span>
          {perKm != null && <span>{formatNumber(perKm, 2, 2)} RON/km</span>}
          {overall.lPer100 != null && <span>{formatConsumption(overall.lPer100)}</span>}
        </div>
        {run.points.length > 2 ? (
          <AreaChart points={run.points} ticks={ticks} format={compact} />
        ) : (
          <p className="empty">No costs in this period.</p>
        )}
      </section>

      <section className="stat-block">
        {year != null && (
          <div className="cols-toolbar">
            <button type="button" className="cols-reset" onClick={closeYear}>
              ← All years
            </button>
            <div className="year-stepper" role="group" aria-label="Year">
              <button
                type="button"
                aria-label="Previous year"
                disabled={year <= span.first}
                onClick={() => openYear(year - 1)}
              >
                ‹
              </button>
              <span aria-live="polite">{year}</span>
              <button
                type="button"
                aria-label="Next year"
                disabled={year >= span.last}
                onClick={() => openYear(year + 1)}
              >
                ›
              </button>
            </div>
          </div>
        )}
        <div className="card-head">
          <div>
            <div className="muted small">{yearly ? month.key : formatMonthKey(month.key)}</div>
            <div className="month-total">
              {formatNumber(month.total, 0)}
              <small>RON</small>
            </div>
          </div>
          <span className="muted small">{yearly ? 'Yearly costs' : 'Monthly costs'}</span>
        </div>
        <MonthColumns
          rows={cols.map((r) => ({ ...r, label: yearly ? r.key : shortMonth(r.key), disabled: r.after }))}
          selected={month.key}
          onSelect={yearly ? openYear : setSelMonth}
          label={yearly ? 'Years' : 'Months'}
          className={yearly ? 'month-cols-years' : ''}
        />
        <div className="chips">
          {SERIES.map((x) => (
            <span key={x.key} className="tag">
              <span className="legend-swatch" style={{ background: x.color }} />
              {x.label} {formatNumber(month.groups[x.key], 0)}
            </span>
          ))}
        </div>
      </section>

      {forecast && forecast.months && (
        <Forecast forecast={forecast} own={own} selected={selForecast} onSelect={setSelForecast} />
      )}

      <section className="stat-block">
        <InfoHead label="Cost of ownership" aside={<span className="muted small">Lifetime</span>}>
          <h2 className="section-title">Cost of ownership</h2>
        </InfoHead>
        <div className="donut-wrap">
          <Donut segments={donut}>
            <span className="donut-value">{formatNumber(cost.total, 0)}</span>
            <span className="donut-label">RON total</span>
          </Donut>
          <div className="chips">
            {donut.map((d) => (
              <span key={d.label} className="tag">
                <span className="legend-swatch" style={{ background: d.color }} />
                {d.label} {formatNumber(cost.total ? (d.value / cost.total) * 100 : 0, 0)}%
              </span>
            ))}
          </div>
        </div>
        <table className="table">
          <tbody>
            <tr>
              <td>Purchase price</td>
              <td>{formatMoney(cost.purchaseRon)}</td>
            </tr>
            {vehicle.status === 'sold' && (
              <tr>
                <td>Sale price</td>
                <td>−{formatMoney(cost.saleRon)}</td>
              </tr>
            )}
            <tr>
              <td>All entries</td>
              <td>{formatMoney(cost.entriesRon)}</td>
            </tr>
            <tr>
              <td>
                <strong>Total</strong>
              </td>
              <td>
                <strong>{formatMoney(cost.total)}</strong>
              </td>
            </tr>
            <tr>
              <td>Km ({vehicle.status === 'sold' ? 'sale' : 'current'} − purchase)</td>
              <td>{formatKm(cost.km)}</td>
            </tr>
          </tbody>
        </table>
        {unconverted > 0 && (
          <p className="field-error">{unconverted} amounts in another currency without a rate are not included.</p>
        )}
        {vehicle.purchase?.odometer == null && (
          <p className="muted small">Enter the purchase odometer to get the cost per km.</p>
        )}
      </section>

      <section className="stat-block">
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
            {linePoints.length > 1 && (
              <AreaChart
                points={movingAverage(linePoints, trendWindow)}
                dots={linePoints}
                ticks={timeTicks(linePoints)}
                zeroBased={false}
                reference={overall.lPer100}
                format={(v) => formatNumber(v, 2, 0)}
              />
            )}
            <table className="table">
              <thead>
                <tr>
                  <th>{byMonth ? 'Month' : 'Year'}</th>
                  <th>Km</th>
                  <th>Liters</th>
                  <th>L/100 km</th>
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
                <tr>
                  <td>
                    <strong>Total</strong>
                  </td>
                  <td>{formatNumber(overall.km)}</td>
                  <td>{formatNumber(overall.liters, 0)}</td>
                  <td>
                    <strong>{formatNumber(overall.lPer100, 2, 2)}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </>
        ) : (
          <p className="muted small">
            {s.allSegments.length
              ? 'No full-to-full fills in this period.'
              : 'You need at least two full tanks with an odometer reading.'}
          </p>
        )}
      </section>

      <section className="stat-block">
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
              <li key={c.key} className="bar-row">
                <span className="bar-name">{c.label}</span>
                <span className="bar-value">
                  {formatMoney(c.total, 'RON', 0)}
                  <small>{formatNumber(c.share * 100, 0)}%</small>
                </span>
                <span className="bar-track">
                  <span
                    className={i === 0 ? 'bar-fill bar-fill-accent' : 'bar-fill'}
                    style={{ width: `${(c.total / split[0].total) * 100}%`, display: 'block' }}
                  />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">{range === 'ALL' ? 'No expenses yet.' : 'No expenses in this period.'}</p>
        )}
      </section>
    </main>
  );
}

const shortMonth = (key) => monthShort(Number(key.slice(5)) - 1);

/** Next 6 months as a low-high band, with the last 6 months as context. */
function Forecast({ forecast, own, selected, onSelect }) {
  const now = new Date();
  const past = lastMonths(own, now, 6).map((r, i, a) => ({
    key: r.key,
    label: shortMonth(r.key),
    y: r.total,
    partial: i === a.length - 1,
  }));
  const future = forecast.months.map((m) => ({ key: m.key, label: shortMonth(m.key), low: m.low, high: m.high }));
  const key = selected || future[0].key;
  const fm = forecast.months.find((m) => m.key === key);
  const pm = past.find((p) => p.key === key);
  const range = (lo, hi) => `${formatNumber(lo, 0)}–${formatNumber(hi, 0)}`;
  return (
    <section className="stat-block">
      <InfoHead
        label="Forecast"
        aside={<span className="muted small">Forecast</span>}
        info="An estimate from your last 12 months. Fuel is your usual monthly spend, adjusted for recent prices. Insurance, tax, ITP, vignette and tires repeat a year after you last paid them. Reminders due in this period add what you paid last time. The hatched band is the estimated range; the solid line is what you spent."
      >
        <div>
          <div className="muted small">Next 6 months</div>
          <div className="month-total">
            {range(forecast.low, forecast.high)}
            <small>RON</small>
          </div>
        </div>
      </InfoHead>
      <BandChart past={past} future={future} selected={key} onSelect={onSelect} format={compact} />
      {fm && (
        <ul className="forecast-parts">
          <li>
            <span className="muted">{formatMonthKey(fm.key)}</span>
            <span>{range(fm.low, fm.high)} RON</span>
          </li>
          {fm.parts.map((p, i) => (
            <li key={i}>
              <span>{p.label}</span>
              <span>{p.kind === 'recurring' ? `~${formatNumber(p.low, 0)}` : range(p.low, p.high)}</span>
            </li>
          ))}
        </ul>
      )}
      {pm && (
        <ul className="forecast-parts">
          <li>
            <span className="muted">
              {formatMonthKey(pm.key)}
              {pm.partial ? ' (so far)' : ''}
            </span>
            <span>{formatNumber(pm.y, 0)} RON</span>
          </li>
        </ul>
      )}
    </section>
  );
}
