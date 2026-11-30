import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icons.jsx';

/** Section heading with an optional "i" button that reveals a short explanation. */
export function SectionTitle({ title, info }) {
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
    <div className="section-head" ref={ref}>
      <div className="section-head-row">
        <h2 className="section-title">{title}</h2>
        {info && (
          <button
            type="button"
            className={`info-btn${open ? ' is-open' : ''}`}
            aria-label={`About ${title}`}
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen((o) => !o)}
          >
            <Icon name="info" />
          </button>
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
