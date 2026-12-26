// One kilometer as a strip split by what it costs: each block's width is its share.
import { formatNumber } from '../domain/format.js';

/** Parts of the cost per km, in the order shown. `value` is named by what is known. */
export function kmParts(cost, sold) {
  const label = sold || cost.valueRon != null ? 'Value lost' : 'Purchase price';
  return [
    { key: 'value', label },
    { key: 'fuel', label: 'Fuel' },
    { key: 'service', label: 'Service' },
    { key: 'fixed', label: 'Fixed costs' },
    { key: 'extras', label: 'Extras' },
  ]
    .map((p) => ({ ...p, total: cost.parts[p.key], perKm: cost.km > 0 ? cost.parts[p.key] / cost.km : null }))
    .filter((p) => p.total !== 0);
}

export function KmSplit({ parts, labels = false, className = '' }) {
  const shown = parts.filter((p) => p.total > 0);
  const sum = shown.reduce((s, p) => s + p.total, 0) || 1;
  return (
    <div className={`km-split ${className}`.trim()} aria-hidden="true">
      {shown.map((p) => {
        const share = p.total / sum;
        return (
          <span
            key={p.key}
            className={`km-block part-${p.key}${share < 0.1 ? ' km-thin' : ''}`}
            style={{ flexGrow: share }}
          >
            {labels && share >= 0.13 && <em>{p.label}</em>}
            {share >= 0.1 && p.perKm != null && <b>{formatNumber(p.perKm, 2, 2)}</b>}
          </span>
        );
      })}
    </div>
  );
}
