import { useMemo, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { VehiclePicker } from '../components/VehiclePicker.jsx';
import { BarChart, LineChart, Legend } from '../components/Charts.jsx';
import { consumptionSegments, overallConsumption } from '../domain/consumption.js';
import { costOfOwnership } from '../domain/cost.js';
import { costsByPeriod, categorySplit, consumptionByYear, fuelTotals, GROUPS, GROUP_LABELS } from '../domain/stats.js';
import {
  formatMoney,
  formatKm,
  formatConsumption,
  formatLiters,
  formatNumber,
  formatMonthKey,
  monthShort,
} from '../domain/format.js';

const GROUP_COLORS = {
  fuel: 'var(--color-chart-1)',
  service: 'var(--color-chart-3)',
  expense: 'var(--color-chart-2)',
};
const SERIES = GROUPS.map((g) => ({ key: g, label: GROUP_LABELS[g], color: GROUP_COLORS[g] }));
const SPLIT_COLORS = [1, 2, 3, 4, 5, 6, 7].map((i) => `var(--color-chart-${i})`);

export function Stats() {
  const { entries } = useData();
  const [vehicle] = useActiveVehicle();
  const [period, setPeriod] = useState('year');

  const own = useMemo(() => (vehicle ? entries.filter((e) => e.vehicleId === vehicle.id) : []), [entries, vehicle]);
  const s = useMemo(() => {
    if (!vehicle) return null;
    const segments = consumptionSegments(own);
    return {
      segments,
      overall: overallConsumption(segments),
      byYear: consumptionByYear(segments),
      cost: costOfOwnership(vehicle, own),
      months: costsByPeriod(own, 'month'),
      years: costsByPeriod(own, 'year'),
      split: categorySplit(own),
      fuel: fuelTotals(own),
    };
  }, [vehicle, own]);

  if (!vehicle) {
    return (
      <main className="screen">
        <h1 className="screen-title">Statistici</h1>
        <p className="empty">Nicio mașină.</p>
      </main>
    );
  }

  const { segments, overall, byYear, cost, months, years, split, fuel } = s;
  const rows = (period === 'year' ? years : months).rows.map((r) => ({ key: r.key, values: r.groups, total: r.total }));
  const monthlyAvg = months.rows.length ? months.rows.reduce((a, r) => a + r.total, 0) / months.rows.length : null;
  const unconverted = cost.unconverted;

  const linePoints = segments.map((x) => ({ t: Date.parse(x.endDate), y: x.lPer100 }));
  const yearTicks = byYear.map((y) => ({ t: Date.parse(`${y.key}-07-01T00:00:00`), label: y.key }));

  return (
    <main className="screen">
      <h1 className="screen-title">Statistici</h1>
      <VehiclePicker sub />

      <div className="kpis">
        <Kpi label="Cost total de deținere" value={formatMoney(cost.total, 'RON', 0)} />
        <Kpi accent label="Cost pe km" value={cost.perKm != null ? `${formatNumber(cost.perKm, 2, 2)} lei/km` : '–'} />
        <Kpi label="Consum mediu" value={formatConsumption(overall.lPer100)} />
        <Kpi label="Km parcurși" value={formatKm(cost.km)} />
        <Kpi label="Combustibil" value={formatMoney(fuel.cost, 'RON', 0)} sub={formatLiters(fuel.liters)} />
        <Kpi label="Medie lunară" value={formatMoney(monthlyAvg, 'RON', 0)} />
      </div>

      <section className="stat-block">
        <h2 className="section-title">Cost de deținere</h2>
        <table className="table">
          <tbody>
            <tr>
              <td>Preț cumpărare</td>
              <td>{formatMoney(cost.purchaseRon)}</td>
            </tr>
            {vehicle.status === 'sold' && (
              <tr>
                <td>Preț vânzare</td>
                <td>−{formatMoney(cost.saleRon)}</td>
              </tr>
            )}
            <tr>
              <td>Toate înregistrările</td>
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
              <td>Km ({vehicle.status === 'sold' ? 'vânzare' : 'actual'} − cumpărare)</td>
              <td>{formatKm(cost.km)}</td>
            </tr>
          </tbody>
        </table>
        {unconverted > 0 && <p className="field-error">{unconverted} sume în altă monedă fără curs nu sunt incluse.</p>}
        {vehicle.purchase?.odometer == null && (
          <p className="muted small">Completează kilometrajul la cumpărare pentru costul pe km.</p>
        )}
      </section>

      <section className="stat-block">
        <h2 className="section-title">Consum (plin la plin)</h2>
        {linePoints.length ? (
          <>
            <LineChart points={linePoints} reference={overall.lPer100} xTicks={yearTicks} />
            <Legend
              items={[
                { label: 'Fiecare plin', color: 'var(--color-chart-1)' },
                { label: `Media ${formatConsumption(overall.lPer100)}`, color: 'var(--color-chart-5)' },
              ]}
            />
            <table className="table">
              <thead>
                <tr>
                  <th>An</th>
                  <th>Km</th>
                  <th>Litri</th>
                  <th>L/100 km</th>
                </tr>
              </thead>
              <tbody>
                {byYear.map((y) => (
                  <tr key={y.key}>
                    <td>{y.key}</td>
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
          <p className="muted small">Ai nevoie de cel puțin două plinuri cu kilometraj.</p>
        )}
      </section>

      <section className="stat-block">
        <div className="screen-header">
          <h2 className="section-title">Costuri</h2>
          <div className="segmented">
            <button type="button" aria-pressed={period === 'month'} onClick={() => setPeriod('month')}>
              Lunar
            </button>
            <button type="button" aria-pressed={period === 'year'} onClick={() => setPeriod('year')}>
              Anual
            </button>
          </div>
        </div>
        {rows.length ? (
          <>
            <BarChart
              rows={rows}
              series={SERIES}
              xLabel={(r) => {
                if (period === 'year') return r.key;
                const [y, m] = r.key.split('-');
                if (rows.length <= 12) return monthShort(Number(m) - 1);
                return m === '01' ? y : null;
              }}
            />
            <Legend items={SERIES} />
            <table className="table">
              <thead>
                <tr>
                  <th>{period === 'year' ? 'An' : 'Lună'}</th>
                  {SERIES.map((x) => (
                    <th key={x.key}>{x.label}</th>
                  ))}
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .slice()
                  .reverse()
                  .map((r) => (
                    <tr key={r.key}>
                      <td>{period === 'year' ? r.key : formatMonthKey(r.key)}</td>
                      {SERIES.map((x) => (
                        <td key={x.key}>{formatNumber(r.values[x.key], 0)}</td>
                      ))}
                      <td>
                        <strong>{formatNumber(r.total, 0)}</strong>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <p className="muted small">Sume în lei. Prețul de cumpărare și vânzare nu sunt incluse aici.</p>
          </>
        ) : (
          <p className="muted small">Nicio cheltuială încă.</p>
        )}
      </section>

      <section className="stat-block">
        <h2 className="section-title">Pe categorii</h2>
        {split.length ? (
          <ul className="list">
            {split.map((c, i) => (
              <li key={c.key} className="row">
                <span className="legend-swatch" style={{ background: SPLIT_COLORS[i % SPLIT_COLORS.length] }} />
                <span className="row-main">{c.label}</span>
                <span className="row-end">
                  <span>{formatMoney(c.total, 'RON', 0)}</span>
                  <span className="muted small">{formatNumber(c.share * 100, 1, 1)}%</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">Nicio cheltuială încă.</p>
        )}
      </section>
    </main>
  );
}

function Kpi({ label, value, sub, accent = false }) {
  return (
    <div className={accent ? 'kpi kpi-accent' : 'kpi'}>
      <span className="kpi-value">{value}</span>
      <span className="kpi-label">
        {label}
        {sub ? ` · ${sub}` : ''}
      </span>
    </div>
  );
}
