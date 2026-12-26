// The log: every entry of a car by month, with filters and a search.
import { useMemo, useRef, useState } from 'react';
import { Icon, iconFor } from './Icons.jsx';
import { consumptionSegments, consumptionByEndId } from '../domain/consumption.js';
import { ENTRY_TYPE_LABELS, CATEGORY_LABELS, brandLabel, isCostType } from '../domain/enums.js';
import { entryRon } from '../domain/money.js';
import {
  formatKm,
  formatLiters,
  formatMonthKey,
  formatNumber,
  formatDate,
  monthShort,
  NBSP,
} from '../domain/format.js';

// The Costs filter covers both stored cost types (service and expense).
const inFilter = (e, key) => key === 'all' || (key === 'cost' ? isCostType(e.type) : e.type === key);
const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'refuel', label: 'Refuels' },
  { key: 'cost', label: 'Costs' },
];

export const newestFirst = (entries, vehicle) =>
  vehicle
    ? entries.filter((e) => e.vehicleId === vehicle.id).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    : [];

export function entryTitle(e) {
  if (e.type === 'refuel') return [e.brand && brandLabel(e.brand), e.place].filter(Boolean).join(', ') || 'Refuel';
  if (e.type === 'service' || e.type === 'expense') {
    const cat = e.category ? CATEGORY_LABELS[e.category] : ENTRY_TYPE_LABELS[e.type];
    return [cat, e.place].filter(Boolean).join(', ');
  }
  if (e.type === 'note') return (e.notes || 'Note').split('\n')[0];
  return ENTRY_TYPE_LABELS[e.type];
}

// Search ignores case and Romanian diacritics: "ploiesti" finds "Ploiești".
const plain = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const matches = (e, words) => {
  if (!words.length) return true;
  const hay = plain(
    [ENTRY_TYPE_LABELS[e.type], entryTitle(e), e.notes, formatDate(e.date), e.odometer, e.amount]
      .filter((x) => x != null)
      .join(' '),
  );
  return words.every((w) => hay.includes(w));
};

function groupByMonth(list) {
  const groups = [];
  let cur = null;
  for (const e of list) {
    const d = new Date(e.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!cur || cur.key !== key) groups.push((cur = { key, list: [], total: 0 }));
    cur.list.push(e);
    cur.total += (e.amount != null && entryRon(e)) || 0;
  }
  return groups;
}

/** "December" this year, "December 2025" before. */
const monthTitle = (key) => {
  const full = formatMonthKey(key);
  return key.startsWith(String(new Date().getFullYear())) ? full.split(' ')[0] : full;
};

export function Log({ own }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState(null); // null: search closed
  const input = useRef(null);
  const consumption = useMemo(() => consumptionByEndId(consumptionSegments(own)), [own]);
  const words = useMemo(
    () =>
      plain(query || '')
        .split(/\s+/)
        .filter(Boolean),
    [query],
  );
  const groups = useMemo(
    () => groupByMonth(own.filter((e) => inFilter(e, filter) && matches(e, words))),
    [own, filter, words],
  );
  return (
    <section className="log" aria-label="Log">
      <div className="log-head">
        {query == null ? (
          <h2 className="big-title">Log</h2>
        ) : (
          <input
            ref={input}
            className="log-search"
            type="search"
            enterKeyHint="search"
            autoFocus
            placeholder="Station, place, category"
            aria-label="Search the log"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        <button
          type="button"
          className="circle"
          aria-label={query == null ? 'Search' : 'Close search'}
          onClick={() => setQuery(query == null ? '' : null)}
        >
          <Icon name={query == null ? 'search' : 'close'} />
        </button>
      </div>
      <div className="tabs" role="group" aria-label="Filter">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
            {f.label} {own.filter((e) => inFilter(e, f.key)).length}
          </button>
        ))}
      </div>
      {!groups.length && <p className="empty">{own.length ? 'Nothing found.' : 'No entries yet.'}</p>}
      {groups.map((g, i) => (
        <section key={g.key}>
          <h3 className="month-header">
            {monthTitle(g.key)}
            {g.total > 0 && (
              <span>
                {formatNumber(g.total, 2, 2)}
                {NBSP}RON
              </span>
            )}
          </h3>
          <ul className="list">
            {g.list.map((e, j) => (
              <EntryRow key={e.id} entry={e} consumption={consumption.get(e.id)} hot={i === 0 && j === 0} />
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}

/** One entry, always two lines: what and how much on top; when, where on the
 * odometer and the consumption below. `hot` marks the newest one. */
export function EntryRow({ entry: e, consumption, hot }) {
  const d = new Date(e.date);
  const odo = e.odometer != null ? (e.odometerEstimated ? '~' : '') + formatKm(e.odometer) : null;
  const sub = [`${d.getDate()} ${monthShort(d.getMonth())}`, odo, e.type === 'note' && e.place]
    .filter(Boolean)
    .join(', ');
  let side = isCostType(e.type) ? ENTRY_TYPE_LABELS[e.type] : null;
  if (e.type === 'refuel')
    side =
      consumption != null
        ? `${formatNumber(consumption, 1, 1)}${NBSP}L/100`
        : e.liters != null
          ? formatLiters(e.liters)
          : null;
  return (
    <li>
      <a className="row entry-row" href={`#/entry/${encodeURIComponent(e.id)}`}>
        <span className={`type-icon${hot ? ' type-hot' : ''}`}>
          <Icon name={iconFor(e)} />
        </span>
        <span className="row-main">
          <span className="row-title" data-vt="entry-title" data-vt-id={e.id}>
            {entryTitle(e)}
          </span>
          <span className="row-sub">{sub}</span>
        </span>
        {(e.amount != null || side) && (
          <span className="row-end">
            {e.amount != null && (
              <span>
                {formatNumber(e.amount, 2, 2)}
                <small>{e.currency}</small>
              </span>
            )}
            {side && <span className="row-end-sub">{side}</span>}
          </span>
        )}
      </a>
    </li>
  );
}
