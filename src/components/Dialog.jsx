import { useEffect } from 'react';

export function Dialog({ title, children, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && onClose && onClose()}>
      <div className="card dialog" role="dialog" aria-modal="true" aria-label={title}>
        <h2 className="screen-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}
