// Small hand-written SVG charts. Colors come from tokens (--color-chart-*).
import { useId } from 'react';
import { formatNumber } from '../domain/format.js';

function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

// Monotone cubic path (Fritsch-Carlson): smooth, never overshoots, so a
// rising cumulative line never dips.
function monotonePath(pts) {
  const n = pts.length;
  if (n < 2) return '';
  const dx = [];
  const m = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1].x - pts[i].x);
    m.push(dx[i] === 0 ? 0 : (pts[i + 1].y - pts[i].y) / dx[i]);
  }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const h = a * a + b * b;
    if (h > 9) {
      const s = 3 / Math.sqrt(h);
      t[i] = s * a * m[i];
      t[i + 1] = s * b * m[i];
    }
  }
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d +=
      `C${(pts[i].x + h).toFixed(1)},${(pts[i].y + t[i] * h).toFixed(1)} ` +
      `${(pts[i + 1].x - h).toFixed(1)},${(pts[i + 1].y - t[i + 1] * h).toFixed(1)} ` +
      `${pts[i + 1].x.toFixed(1)},${pts[i + 1].y.toFixed(1)}`;
  }
  return d;
}

/**
 * Smooth area chart ending in a glowing dot. points: [{ t, y }] for the line;
 * dots: optional raw [{ t, y }] drawn faintly; ticks: [{ t, label }] below;
 * reference: a dashed line. zeroBased=false fits the y range to the data
 * (e.g. consumption 5-11).
 */
export function AreaChart({
  points,
  ticks = [],
  format = (v) => String(Math.round(v)),
  zeroBased = true,
  reference,
  dots = [],
  width = 354,
  height = 212,
  label,
}) {
  const gid = useId().replace(/:/g, '');
  const pad = { l: 0, r: 46, t: 14, b: 26 };
  if (points.length < 2) return null;
  const all = points.concat(dots);
  const t0 = Math.min(...all.map((p) => p.t));
  const t1 = Math.max(...all.map((p) => p.t));
  const ys = all.map((p) => p.y).concat(reference != null ? [reference] : []);
  let minY = 0;
  let maxY;
  let grid;
  if (zeroBased) {
    const top = Math.max(...ys);
    const step = niceMax(top / 4.2);
    maxY = Math.max(top * 1.06, 1);
    grid = [1, 2, 3, 4].map((k) => k * step).filter((v) => v < top * 0.93);
  } else {
    // Whole-number steps so the grid labels read cleanly (7, 9, 11).
    minY = Math.max(0, Math.floor(Math.min(...ys)));
    const step = Math.max(1, Math.ceil((Math.max(...ys) - minY) / 4));
    maxY = minY + step * 4;
    grid = [1, 2, 3].map((k) => minY + step * k);
  }
  const x = (t) => pad.l + (width - pad.l - pad.r) * (t1 > t0 ? (t - t0) / (t1 - t0) : 1);
  const y = (v) => pad.t + (height - pad.t - pad.b) * (1 - (v - minY) / (maxY - minY));
  const pts = points.map((p) => ({ x: x(p.t), y: y(p.y) }));
  const line = monotonePath(pts);
  const last = pts[pts.length - 1];
  const floor = height - pad.b;
  return (
    <svg className="chart area-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: 'var(--color-chart-line)', stopOpacity: 0.34 }} />
          <stop offset="100%" style={{ stopColor: 'var(--color-chart-line)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      {grid.map((g) => (
        <g key={g}>
          <line className="grid" x1={pad.l} x2={width - pad.r} y1={y(g)} y2={y(g)} />
          <text x={width} y={y(g) + 4} textAnchor="end">
            {format(g)}
          </text>
        </g>
      ))}
      {ticks
        .filter((tk) => tk.t >= t0 && tk.t <= t1 && x(tk.t) > 12)
        .map((tk) => (
          <text key={tk.t} x={x(tk.t)} y={height - 4} textAnchor="middle">
            {tk.label}
          </text>
        ))}
      <path d={`${line}L${last.x.toFixed(1)},${floor}L${pts[0].x.toFixed(1)},${floor}Z`} fill={`url(#${gid})`} />
      {dots.map((d, i) => (
        <circle key={i} className="chart-dot" cx={x(d.t)} cy={y(d.y)} r="1.8" />
      ))}
      {reference != null && (
        <line className="chart-ref" x1={pad.l} x2={width - pad.r} y1={y(reference)} y2={y(reference)} />
      )}
      <path className="chart-line" d={line} />
      <circle className="chart-halo" cx={last.x} cy={last.y} r="9" />
      <circle className="chart-end" cx={last.x} cy={last.y} r="4.5" />
    </svg>
  );
}

/**
 * Cost columns: big hatched blocks, the selected one solid in the accent.
 * Up to four carry their year and amount on top; more (months) only their
 * label below, and the selected amount is shown by the card.
 * rows: [{ key, label, total, disabled? }].
 */
export function CostColumns({ rows, selected, onSelect, label }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  const few = rows.length <= 4;
  return (
    <div className={`cost-cols${few ? ' cost-cols-few' : ''}`} role="group" aria-label={label}>
      {rows.map((r) => (
        <button
          key={r.key}
          type="button"
          className="cost-col"
          aria-pressed={r.key === selected}
          disabled={r.disabled}
          onClick={() => onSelect(r.key)}
        >
          <span className="cost-col-track">
            {few && (
              <span className="cost-col-head">
                {r.label}
                <b>{formatNumber(r.total, 0)}</b>
              </span>
            )}
            {!r.disabled && <i style={{ height: `${Math.max(few ? 12 : 9, (r.total / max) * (few ? 74 : 100))}%` }} />}
          </span>
          {!few && <span className="cost-col-label">{r.label}</span>}
        </button>
      ))}
    </div>
  );
}

/**
 * Past months as solid bars, the months ahead as hatched ones, as tall as
 * their high estimate. The selected month is in the accent with its amount on top.
 * past: [{ key, label, y }]; future: [{ key, label, low, high }].
 */
export function ForecastBars({ past, future, selected, onSelect, width = 354, height = 274, label }) {
  const hid = useId().replace(/:/g, '');
  const all = [...past.map((p) => ({ ...p, high: p.y })), ...future.map((f) => ({ ...f, ahead: true }))];
  if (!future.length) return null;
  const max = Math.max(1, ...all.map((m) => m.high));
  const slot = width / all.length;
  const w = slot * 0.62;
  const floor = height - 26;
  const now = past.length * slot;
  const range = (m) =>
    m.ahead && Math.round(m.low) !== Math.round(m.high)
      ? `${formatNumber(m.low, 0)} to ${formatNumber(m.high, 0)}`
      : formatNumber(m.high, 0);
  return (
    <svg
      className="chart forecast-bars"
      viewBox={`0 0 ${width} ${height}`}
      role={onSelect ? 'group' : 'img'}
      aria-label={label}
    >
      <defs>
        <pattern id={hid} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
          <rect width="2.6" height="7" className="forecast-hatch" />
        </pattern>
      </defs>
      {past.length > 0 && (
        <>
          <line className="forecast-now" x1={now} x2={now} y1="6" y2={floor} />
          <text x={now - 8} y="15" textAnchor="end">
            Today
          </text>
        </>
      )}
      {all.map((m, i) => {
        const x = i * slot + (slot - w) / 2;
        const h = Math.max(w, (m.high / max) * (height - 80));
        const y = floor - h;
        const on = m.key === selected;
        const text = range(m);
        const tw = text.length * 4.1;
        const cx = Math.min(Math.max(x + w / 2, tw), width - tw);
        const pick = onSelect && {
          role: 'button',
          tabIndex: 0,
          'aria-pressed': on,
          'aria-label': `${m.label}, ${text} RON`,
          onClick: () => onSelect(m.key),
          onKeyDown: (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            onSelect(m.key);
          },
        };
        return (
          <g key={m.key} className={`forecast-bar${m.ahead ? ' is-ahead' : ''}${on ? ' is-on' : ''}`} {...pick}>
            {onSelect && <rect x={i * slot} y="0" width={slot} height={height} fill="transparent" stroke="none" />}
            <rect
              className="forecast-shape"
              x={x}
              y={y}
              width={w}
              height={h}
              rx={w / 2}
              style={m.ahead && !on ? { fill: `url(#${hid})` } : undefined}
            />
            {(all.length <= 12 || i % 2 === 0 || on) && (
              <text x={x + w / 2} y={height - 5} textAnchor="middle">
                {m.label}
              </text>
            )}
            {on && (
              <text className="forecast-value" x={cx} y={y - 10} textAnchor="middle">
                {text}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
