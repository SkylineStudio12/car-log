// Pages behind the Stats cards: the forecast and the price of one kilometer.
import { useMemo, useState } from 'react';
import { useData, useActiveVehicle } from '../store.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ForecastBars } from '../components/Charts.jsx';
import { KmSplit, kmParts } from '../components/KmSplit.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { MoneyFields } from '../components/Fields.jsx';
import { SaveButton } from '../components/SaveButton.jsx';
import { Icon, iconFor } from '../components/Icons.jsx';
import { MIN_HISTORY_MONTHS } from '../domain/forecast.js';
import { costOfOwnership } from '../domain/cost.js';
import {
  formatDate,
  formatKm,
  formatMoney,
  formatMonthKey,
  formatNumber,
  parseDecimal,
  toInputNumber,
  toIsoLocal,
} from '../domain/format.js';
import { useForecast, rangeText } from './costData.js';

const HORIZONS = [3, 6, 12];

export function ForecastPage() {
  const { entries } = useData();
  const [vehicle] = useActiveVehicle();
  const own = useMemo(() => (vehicle ? entries.filter((e) => e.vehicleId === vehicle.id) : []), [entries, vehicle]);
  const [months, setMonths] = useState(6);
  const [picked, setPicked] = useState(null);
  const [info, setInfo] = useState(false);
  const f = useForecast(vehicle, own, months);

  if (!f || !f.months) {
    return (
      <main className="screen">
        <PageHeader back="/stats" title="Forecast" />
        <p className="empty">
          {vehicle?.status === 'sold'
            ? 'This car is sold, so there is nothing ahead to forecast.'
            : `The forecast needs at least ${MIN_HISTORY_MONTHS} months of entries.`}
        </p>
      </main>
    );
  }

  const all = [...f.past, ...f.future];
  const key = all.some((m) => m.key === picked) ? picked : f.peak;
  const events = f.months
    .flatMap((m) => m.parts.filter((p) => p.kind !== 'fuel').map((p) => ({ ...p, key: m.key })))
    .sort((a, b) => a.date - b.date);
  const fuel = f.months.flatMap((m) => m.parts.filter((p) => p.kind === 'fuel'));
  const sum = (k) => fuel.reduce((s, p) => s + p[k], 0);
  const name = (k) => formatMonthKey(k).split(' ')[0];

  return (
    <main className="screen screen-narrow">
      <PageHeader
        back="/stats"
        right={
          <>
            <label className="pill-select">
              <span>{months} months</span>
              <Icon name="updown" />
              <select value={months} onChange={(e) => setMonths(Number(e.target.value))} aria-label="How far ahead">
                {HORIZONS.map((n) => (
                  <option key={n} value={n}>
                    {n} months
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="circle"
              aria-label="How this is estimated"
              aria-expanded={info}
              onClick={() => setInfo(!info)}
            >
              <Icon name="info" />
            </button>
          </>
        }
        title={
          <>
            <p className="over-title">
              {name(f.months[0].key)} to {name(f.months[f.months.length - 1].key)}
            </p>
            <h1 className="page-head-title range-title">
              {rangeText(f.low, f.high)}
              <small>RON</small>
            </h1>
          </>
        }
      />
      {info && (
        <p className="info-note small" role="note">
          An estimate from your last 12 months. Fuel is your usual monthly spend, adjusted for recent prices. Insurance,
          tax, ITP, vignette and tires repeat a year after you last paid them. Reminders due in this period add what you
          paid last time. Solid bars are what you spent.
        </p>
      )}
      <ForecastBars past={f.past} future={f.future} selected={key} onSelect={setPicked} label="Costs by month" />
      <section className="card card-list">
        <div className="card-head">
          <h2 className="section-title">What is coming</h2>
          <span className="muted small">{key === f.peak && !picked ? '' : name(key)}</span>
        </div>
        <ul className="plain-list">
          {events.map((p, i) => (
            <li key={i} className="event-row">
              <span className={`type-icon${p.key === key ? ' type-hot' : ''}`}>
                <Icon name={iconFor(p)} />
              </span>
              <span className="row-main">
                <span className="row-title">{p.label}</span>
                <span className="row-sub">
                  {p.date.getDate()} {name(p.key)}
                </span>
              </span>
              <b>{rangeText(p.low, p.high)}</b>
            </li>
          ))}
          {fuel.length > 0 && (
            <li className="event-row">
              <span className="type-icon">
                <Icon name="refuel" />
              </span>
              <span className="row-main">
                <span className="row-title">Fuel</span>
                <span className="row-sub">Every month</span>
              </span>
              <b>{rangeText(sum('low'), sum('high'))}</b>
            </li>
          )}
        </ul>
      </section>
    </main>
  );
}

export function KmPage() {
  const { entries } = useData();
  const [vehicle] = useActiveVehicle();
  const cost = useMemo(() => (vehicle ? costOfOwnership(vehicle, entries) : null), [vehicle, entries]);
  const [editing, setEditing] = useState(false);
  if (!vehicle || cost.perKm == null) {
    return (
      <main className="screen">
        <PageHeader back="/stats" title="One kilometer" />
        <p className="empty">
          {vehicle ? 'Enter the purchase odometer and log a few entries to get the cost per km.' : 'No vehicles.'}
        </p>
        {vehicle && (
          <a className="btn" href={`#/vehicle/${encodeURIComponent(vehicle.id)}`}>
            Vehicle details
          </a>
        )}
      </main>
    );
  }
  const sold = vehicle.status === 'sold';
  const parts = kmParts(cost, sold);
  return (
    <main className="screen screen-narrow">
      <PageHeader
        back="/stats"
        title={
          <>
            <p className="over-title">One kilometer costs</p>
            <h1 className="km-value">
              {formatNumber(cost.perKm, 2, 2)}
              <small>RON</small>
            </h1>
          </>
        }
      />
      <KmSplit parts={parts} />
      <KmList parts={parts} />
      {!sold && cost.purchaseRon > 0 && (
        <button type="button" className="value-row" onClick={() => setEditing(true)}>
          <span className={`type-icon${cost.valueRon == null ? ' type-hot' : ''}`}>
            <Icon name="tag" />
          </span>
          <span className="row-main">
            <span className="row-title">{cost.valueRon == null ? 'What is it worth today?' : 'Worth today'}</span>
            <span className="row-sub">
              {cost.valueRon == null
                ? 'Until you add it, the whole purchase price counts.'
                : `Your estimate, ${formatDate(vehicle.valueToday.date)}`}
            </span>
          </span>
          {cost.valueRon != null && <b>{formatNumber(cost.valueRon, 0)}</b>}
          <Icon name={cost.valueRon == null ? 'chevronRight' : 'edit'} />
        </button>
      )}
      <OwnershipTable vehicle={vehicle} cost={cost} />
      {editing && <ValueDialog vehicle={vehicle} onClose={() => setEditing(false)} />}
    </main>
  );
}

export function KmList({ parts }) {
  return (
    <ul className="km-list">
      {parts.map((p) => (
        <li key={p.key}>
          <i className={`part-${p.key}`} />
          <span>{p.label}</span>
          <span className="muted">{formatNumber(p.total, 0)}</span>
          <b>{formatNumber(p.perKm, 2, 2)}</b>
        </li>
      ))}
    </ul>
  );
}

function OwnershipTable({ vehicle, cost }) {
  const sold = vehicle.status === 'sold';
  const rows = [
    ['Purchase price', formatMoney(cost.purchaseRon)],
    sold && ['Sale price', `−${formatMoney(cost.saleRon)}`],
    cost.valueRon != null && ['Worth today', `−${formatMoney(cost.valueRon)}`],
    ['All entries', formatMoney(cost.entriesRon)],
    ['Total', formatMoney(cost.total)],
    [sold ? 'Driven until the sale' : 'Driven since the purchase', formatKm(cost.km)],
  ].filter(Boolean);
  return (
    <section className="card card-list">
      <h2 className="section-title">How it adds up</h2>
      <table className="table">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className={k === 'Total' ? 'table-total' : undefined}>
              <td>{k}</td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {cost.unconverted > 0 && (
        <p className="field-error">{cost.unconverted} amounts in another currency without a rate are not included.</p>
      )}
    </section>
  );
}

/** What the owner says the car is worth now; kept with the vehicle. */
function ValueDialog({ vehicle, onClose }) {
  const data = useData();
  const v = vehicle.valueToday;
  const [m, setM] = useState({
    amount: toInputNumber(v?.price, 2),
    currency: v?.currency || vehicle.purchase?.currency || 'RON',
    rateToRon: toInputNumber(v?.rateToRon ?? vehicle.purchase?.rateToRon, 4),
  });
  const [error, setError] = useState(null);
  async function save(e) {
    e.preventDefault();
    const next = { ...vehicle };
    if (!m.amount.trim()) delete next.valueToday;
    else {
      const price = parseDecimal(m.amount);
      const rateToRon = m.currency === 'RON' ? null : parseDecimal(m.rateToRon);
      if (price == null || price < 0) return setError('Invalid amount.');
      if (m.currency !== 'RON' && !(rateToRon > 0)) return setError(`Enter the ${m.currency} → RON rate.`);
      next.valueToday = { price, currency: m.currency, rateToRon, date: toIsoLocal() };
    }
    await data.saveVehicle(next);
    return onClose();
  }
  return (
    <Dialog title="Worth today" onClose={onClose}>
      <form className="form" onSubmit={save} noValidate>
        <p className="muted small">
          What you think you could sell it for now. The difference from the purchase price is the value lost, part of
          what a kilometer costs. Leave it empty to count the whole purchase price.
        </p>
        <MoneyFields label="Value" value={m} onChange={setM} error={error} />
        <SaveButton>Save</SaveButton>
      </form>
    </Dialog>
  );
}
