import { useEffect } from 'react';

/** Bottom sheet. With `bare`, children are the sheet itself (they bring
 * their own .dialog element, role and label). */
export function Dialog({ title, children, onClose, bare = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && onClose && onClose()}>
      {bare ? (
        children
      ) : (
        <div className="card dialog" role="dialog" aria-modal="true" aria-label={title}>
          <h2 className="screen-title">{title}</h2>
          {children}
        </div>
      )}
    </div>
  );
}
