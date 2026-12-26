// What the cost pages (phone and desktop) share: the forecast and its charts' rows.
import { useMemo } from 'react';
import { useData } from '../store.jsx';
import { forecastCosts } from '../domain/forecast.js';
import { lastMonths } from '../domain/stats.js';
import { formatNumber, monthShort } from '../domain/format.js';

export const shortMonth = (key) => monthShort(Number(key.slice(5)) - 1);

/** 12.3K style axis labels. */
export const compact = (v) => (v >= 1000 ? `${formatNumber(v / 1000, 1, 0)}K` : formatNumber(v, 0));

export const rangeText = (lo, hi) =>
  Math.round(lo) === Math.round(hi) ? formatNumber(hi, 0) : `${formatNumber(lo, 0)} to ${formatNumber(hi, 0)}`;

/** Forecast for the next `months`, with the months before today as context. */
export function useForecast(vehicle, own, months = 6) {
  const { reminders } = useData();
  return useMemo(() => {
    const now = new Date();
    const f = vehicle ? forecastCosts({ vehicle, entries: own, reminders, now, months }) : null;
    if (!f || !f.months) return f;
    return {
      ...f,
      past: lastMonths(own, now, Math.min(6, 18 - months)).map((r) => ({
        key: r.key,
        label: shortMonth(r.key),
        y: r.total,
      })),
      future: f.months.map((m) => ({ key: m.key, label: shortMonth(m.key), low: m.low, high: m.high })),
      // The month that stands out: the most expensive one ahead.
      peak: f.months.reduce((a, m) => (m.high > a.high ? m : a)).key,
    };
  }, [vehicle, own, reminders, months]);
}
