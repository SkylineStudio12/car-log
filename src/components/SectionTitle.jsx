import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icons.jsx';

/**
 * Header row with an optional "i" button that reveals a short explanation.
 * `children` is the left side; `aside` sits before the button on the right.
 */
export function InfoHead({ children, aside, info, label, className = '' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div className={`section-head ${className}`.trim()} ref={ref}>
      <div className="section-head-row">
        {children}
        {(aside || info) && (
          <div className="section-head-aside">
            {aside}
            {info && (
              <button
                type="button"
                className={`info-btn${open ? ' is-open' : ''}`}
                aria-label={`About ${label}`}
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setOpen((o) => !o)}
              >
                <Icon name="info" />
              </button>
            )}
          </div>
        )}
      </div>
      {info && open && (
        <p className="info-note small" id={id} role="note">
          {info}
        </p>
      )}
    </div>
  );
}

/** Section heading with an optional info button. */
export function SectionTitle({ title, info }) {
  return (
    <InfoHead info={info} label={title}>
      <h2 className="section-title">{title}</h2>
    </InfoHead>
  );
}
