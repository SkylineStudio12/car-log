import { useId } from 'react';
// Small hand-written SVG charts. Colors come from tokens (--color-chart-*).
import { formatNumber } from '../domain/format.js';

const W = 340;
const H = 180;
const PAD = { l: 52, r: 8, t: 10, b: 22 };

function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

function YAxis({ max, min = 0, decimals = 0 }) {
  const ticks = [0, 0.5, 1].map((t) => min + (max - min) * t);
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - min) / (max - min));
  return ticks.map((v) => (
    <g key={v}>
      <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
      <text x={PAD.l - 4} y={y(v) + 4} textAnchor="end">
        {formatNumber(v, decimals)}
      </text>
    </g>
  ));
}

/**
 * Stacked bars. rows: [{ key, label?, values: {series: number} }],
 * series: [{ key, label, color }]. labelEvery: show every n-th x label, or a
 * function(row, i) returning a label or null.
 */
export function BarChart({ rows, series, xLabel = (r) => r.label ?? r.key }) {
  const max = niceMax(Math.max(0, ...rows.map((r) => series.reduce((s, x) => s + (r.values[x.key] || 0), 0))));
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const step = innerW / Math.max(rows.length, 1);
  const bw = Math.max(1, step * 0.7);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img">
      <YAxis max={max} />
      {rows.map((r, i) => {
        let acc = 0;
        const x = PAD.l + i * step + (step - bw) / 2;
        const label = xLabel(r, i);
        return (
          <g key={r.key}>
            {series.map((s) => {
              const v = r.values[s.key] || 0;
              if (!v) return null;
              const h = (v / max) * innerH;
              const y = PAD.t + innerH - ((acc + v) / max) * innerH;
              acc += v;
              return <rect key={s.key} x={x} y={y} width={bw} height={h} style={{ fill: s.color }} />;
            })}
            {label != null && (
              <text x={x + bw / 2} y={H - 6} textAnchor="middle">
                {label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Points over time: [{ t: ms, y }]. Optional horizontal reference line. */
export function LineChart({
  points,
  reference,
  color = 'var(--color-chart-1)',
  refColor = 'var(--color-chart-5)',
  xTicks = [],
}) {
  if (!points.length) return null;
  const ys = points.map((p) => p.y).concat(reference != null ? [reference] : []);
  const lo = Math.floor(Math.min(...ys));
  const hi = Math.ceil(Math.max(...ys));
  const min = Math.max(0, lo === hi ? lo - 1 : lo);
  const max = lo === hi ? hi + 1 : hi;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const x = (t) => PAD.l + (W - PAD.l - PAD.r) * (t1 > t0 ? (t - t0) / (t1 - t0) : 0.5);
  const y = (v) => PAD.t + (H - PAD.t - PAD.b) * (1 - (v - min) / (max - min));
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.y).toFixed(1)}`).join('');
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img">
      <YAxis max={max} min={min} decimals={0} />
      <path d={d} fill="none" style={{ stroke: color }} strokeWidth="1.5" />
      {points.map((p, i) => (
        <circle key={i} cx={x(p.t)} cy={y(p.y)} r="2" style={{ fill: color }} />
      ))}
      {reference != null && (
        <line
          x1={PAD.l}
          x2={W - PAD.r}
          y1={y(reference)}
          y2={y(reference)}
          style={{ stroke: refColor }}
          strokeDasharray="4 3"
        />
      )}
      {xTicks
        .filter((tk) => tk.t >= t0 && tk.t <= t1)
        .map((tk) => (
          <text key={tk.t} x={x(tk.t)} y={H - 6} textAnchor="middle">
            {tk.label}
          </text>
        ))}
    </svg>
  );
}

export function Legend({ items }) {
  return (
    <div className="legend">
      {items.map((i) => (
        <span key={i.label}>
          <span className="legend-swatch" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/** Ring chart: segments [{ value, color }], content in the middle. */
export function Donut({ segments, children, stroke = 10 }) {
  const r = 50 - stroke / 2;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  let offset = 0;
  return (
    <div className="donut">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" style={{ stroke: 'var(--color-bar-track)' }} strokeWidth={stroke} />
        {segments.map((s, i) => {
          const len = (s.value / total) * c;
          const gap = segments.length > 1 ? Math.min(1.5, len / 2) : 0;
          const el = (
            <circle
              key={i}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              style={{ stroke: s.color }}
              strokeWidth={stroke}
              strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
              strokeDashoffset={-offset}
              strokeLinecap="round"
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="donut-center">{children}</div>
    </div>
  );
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
 * Smooth area chart with a value bubble and a dashed line at a reference
 * value (default: the last point). points: [{ t, y }] for the line;
 * dots: optional raw [{ t, y }] drawn faintly; ticks: [{ t, label }] on top.
 * zeroBased=false fits the y range to the data (e.g. consumption 5–11).
 */
export function AreaChart({
  points,
  ticks = [],
  format = (v) => String(Math.round(v)),
  zeroBased = true,
  reference,
  dots = [],
}) {
  const gid = useId().replace(/:/g, '');
  const AW = 340;
  const AH = 200;
  const pad = { l: 4, r: 52, t: 26, b: 8 };
  if (points.length < 2) return null;
  const all = points.concat(dots);
  const t0 = Math.min(...all.map((p) => p.t));
  const t1 = Math.max(...all.map((p) => p.t));
  const ys = all.map((p) => p.y).concat(reference != null ? [reference] : []);
  let minY = 0;
  let maxY;
  if (zeroBased) {
    maxY = niceMax(Math.max(...ys) * 1.08);
  } else {
    // Whole-number steps so the four grid labels read cleanly (7, 9, 11, 13).
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    minY = Math.max(0, Math.floor(lo));
    const step = Math.max(1, Math.ceil((hi - minY) / 4));
    maxY = minY + step * 4;
  }
  const x = (t) => pad.l + (AW - pad.l - pad.r) * (t1 > t0 ? (t - t0) / (t1 - t0) : 1);
  const y = (v) => pad.t + (AH - pad.t - pad.b) * (1 - (v - minY) / (maxY - minY));
  const pts = points.map((p) => ({ x: x(p.t), y: y(p.y) }));
  const line = monotonePath(pts);
  const last = pts[pts.length - 1];
  const area = `${line}L${last.x.toFixed(1)},${AH - pad.b}L${pts[0].x.toFixed(1)},${AH - pad.b}Z`;
  const grid = [0.25, 0.5, 0.75, 1].map((f) => minY + (maxY - minY) * f);
  const refValue = reference != null ? reference : points[points.length - 1].y;
  const refY = y(refValue);
  const label = format(refValue);
  const bw = Math.max(36, label.length * 7 + 14);
  const by = Math.min(Math.max(refY, pad.t + 9), AH - pad.b - 9);
  return (
    <svg className="chart area-chart" viewBox={`0 0 ${AW} ${AH}`} role="img">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: 'var(--color-chart-line)', stopOpacity: 0.22 }} />
          <stop offset="100%" style={{ stopColor: 'var(--color-chart-line)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      {grid.map((g) => (
        <g key={g}>
          <line className="grid" x1={pad.l} x2={AW - pad.r} y1={y(g)} y2={y(g)} />
          <text x={AW - 2} y={y(g) + 4} textAnchor="end">
            {format(g)}
          </text>
        </g>
      ))}
      {ticks
        .filter((tk) => tk.t >= t0 && tk.t <= t1)
        .map((tk) => (
          <text key={tk.t} x={x(tk.t)} y={12} textAnchor="middle">
            {tk.label}
          </text>
        ))}
      <path d={area} fill={`url(#${gid})`} />
      {dots.map((d, i) => (
        <circle key={i} className="chart-dot" cx={x(d.t)} cy={y(d.y)} r="1.6" />
      ))}
      <line
        x1={pad.l}
        x2={AW - pad.r}
        y1={refY}
        y2={refY}
        style={{ stroke: 'var(--color-chart-line)' }}
        strokeDasharray="3 3"
        strokeWidth="1"
        opacity="0.6"
      />
      <path
        d={line}
        fill="none"
        style={{ stroke: 'var(--color-chart-line)' }}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <g className="chart-bubble">
        <rect x={AW - bw} y={by - 10} width={bw} height={20} rx={10} />
        <text x={AW - bw / 2} y={by + 4} textAnchor="middle">
          {label}
        </text>
      </g>
    </svg>
  );
}

/**
 * Month columns: rounded bars, hatched when not selected, the selected one
 * solid in the accent color. rows: [{ key, label, total }].
 */
export function MonthColumns({ rows, selected, onSelect, label = 'Months', className = '' }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  // More than 6 columns (the 12 months of a year, many years): narrower bars.
  return (
    <div
      className={['month-cols', rows.length > 6 && 'month-cols-dense', className].filter(Boolean).join(' ')}
      role="group"
      aria-label={label}
    >
      {rows.map((r) => (
        <button
          key={r.key}
          type="button"
          className="month-col"
          aria-pressed={r.key === selected}
          disabled={r.disabled}
          onClick={() => onSelect(r.key)}
        >
          <span className="month-col-track">
            {!r.disabled && (
              <span className="month-col-bar" style={{ height: `${Math.max(14, (r.total / max) * 100)}%` }} />
            )}
          </span>
          <span className="month-col-label">{r.label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Forecast band: past months as a line with dots, future months as a hatched
 * band between low and high. The band starts at the last actual value, so it
 * fans out from what is known. Tap a month to select it.
 * past: [{ key, label, y, partial? }]; future: [{ key, label, low, high }].
 */
export function BandChart({ past, future, selected, onSelect, format = (v) => String(Math.round(v)) }) {
  const hid = useId().replace(/:/g, '');
  const AW = 340;
  const AH = 200;
  const pad = { l: 10, r: 46, t: 34, b: 26 };
  const n = past.length + future.length;
  if (!future.length || n < 2) return null;
  // Four grid steps of 1, 2 or 5 x 10^k so the labels read cleanly (1K, 2K, 3K, 4K).
  const gridStep = niceMax((Math.max(1, ...past.map((p) => p.y), ...future.map((f) => f.high)) * 1.08) / 4);
  const maxY = gridStep * 4;
  const step = (AW - pad.l - pad.r) / (n - 1);
  const x = (i) => pad.l + step * i;
  const y = (v) => pad.t + (AH - pad.t - pad.b) * (1 - v / maxY);
  const pastPts = past.map((p, i) => ({ x: x(i), y: y(p.y) }));
  const anchor = pastPts[pastPts.length - 1] || { x: x(0), y: y(future[0].low) };
  const off = past.length;
  const hi = [anchor, ...future.map((f, i) => ({ x: x(off + i), y: y(f.high) }))];
  const lo = [anchor, ...future.map((f, i) => ({ x: x(off + i), y: y(f.low) }))];
  const loRev = monotonePath([...lo].reverse()).replace(/^M/, 'L');
  const band = `${monotonePath(hi)}${loRev}Z`;
  const grid = [0.25, 0.5, 0.75, 1].map((f) => maxY * f);
  const all = [...past.map((p) => ({ ...p, kind: 'past' })), ...future.map((f) => ({ ...f, kind: 'future' }))];
  const si = Math.max(
    0,
    all.findIndex((m) => m.key === selected),
  );
  const sel = all[si];
  const label = sel.kind === 'past' ? format(sel.y) : `${format(sel.low)}–${format(sel.high)}`;
  const bw = label.length * 6.6 + 16;
  const bx = Math.min(Math.max(x(si) - bw / 2, 0), AW - bw);
  const pick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * AW;
    const i = Math.min(n - 1, Math.max(0, Math.round((vx - pad.l) / step)));
    onSelect(all[i].key);
  };
  return (
    <svg className="chart band-chart" viewBox={`0 0 ${AW} ${AH}`} role="img" onClick={pick}>
      <defs>
        <pattern id={hid} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" className="band-hatch" strokeWidth="2" />
        </pattern>
      </defs>
      {grid.map((g) => (
        <g key={g}>
          <line className="grid" x1={pad.l} x2={AW - pad.r} y1={y(g)} y2={y(g)} />
          <text x={AW - 2} y={y(g) + 4} textAnchor="end">
            {format(g)}
          </text>
        </g>
      ))}
      <line className="band-now" x1={anchor.x} x2={anchor.x} y1={pad.t - 6} y2={AH - pad.b} />
      <line className="band-marker" x1={x(si)} x2={x(si)} y1={pad.t - 4} y2={AH - pad.b} />
      <path d={band} fill={`url(#${hid})`} className="band-area" />
      <path d={monotonePath(hi)} className="band-edge" fill="none" />
      <path d={monotonePath(lo)} className="band-edge" fill="none" />
      {pastPts.length > 1 && (
        <path
          d={monotonePath(pastPts)}
          fill="none"
          style={{ stroke: 'var(--color-chart-line)' }}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}
      {past.map((p, i) => (
        <circle
          key={p.key}
          className={`band-dot${p.partial ? ' band-dot-partial' : ''}`}
          cx={x(i)}
          cy={y(p.y)}
          r={i === si ? 4.5 : 3}
        />
      ))}
      {future.map((f, i) => (
        <g key={f.key} className={off + i === si ? 'band-edge-dot band-edge-dot-sel' : 'band-edge-dot'}>
          <circle cx={x(off + i)} cy={y(f.high)} r={off + i === si ? 4 : 2.5} />
          <circle cx={x(off + i)} cy={y(f.low)} r={off + i === si ? 4 : 2.5} />
        </g>
      ))}
      {all.map((m, i) => (
        <text
          key={m.key}
          x={x(i)}
          y={AH - 6}
          textAnchor="middle"
          className={i === si ? 'band-label band-label-sel' : 'band-label'}
        >
          {m.label}
        </text>
      ))}
      <g className="chart-bubble">
        <rect x={bx} y={2} width={bw} height={20} rx={10} />
        <text x={bx + bw / 2} y={16} textAnchor="middle">
          {label}
        </text>
      </g>
    </svg>
  );
}
