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
