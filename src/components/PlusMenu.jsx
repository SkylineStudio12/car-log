// The tab bar's + button. Tap: new refuel. Hold: a radial menu with the other
// entry types fans out above the button; slide onto an item and release, or
// release first and tap an item. Tap × or outside to close.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icons.jsx';
import { navigate } from '../router.js';

// How long a press must last to count as a hold. Ordinary taps last about
// 100-150 ms; iOS uses ~500 ms for its own long-press.
export const HOLD_MS = 350;
// A press that moves further than this before the hold is a scroll, not a hold.
const MOVE_CANCEL = 10;
const RADIUS = 148;

const ITEMS = [
  { key: 'service', label: 'Service', icon: 'service', path: '/entry/new/service' },
  { key: 'expense', label: 'Expense', icon: 'expense', path: '/entry/new/expense' },
  { key: 'odometer', label: 'Odometer', icon: 'odometer', path: '/entry/new/odometer' },
  { key: 'note', label: 'Note', icon: 'note', path: '/entry/new/note' },
  { key: 'reminder', label: 'Reminder', icon: 'reminders', path: '/reminder/new' },
];

// Evenly on an arc above the button, from upper-left to upper-right.
function arcOffsets(n) {
  const from = 148;
  const to = 32;
  return Array.from({ length: n }, (_, i) => {
    const deg = from - ((from - to) * i) / (n - 1);
    const rad = (deg * Math.PI) / 180;
    return { x: Math.cos(rad) * RADIUS, y: -Math.sin(rad) * RADIUS };
  });
}
const OFFSETS = arcOffsets(ITEMS.length);

export function PlusButton({ active, onOpenChange }) {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(null);
  const [center, setCenter] = useState(null);
  const btn = useRef(null);
  const press = useRef(null); // { x, y, timer, opened, cancelled }

  useEffect(() => onOpenChange && onOpenChange(open), [open, onOpenChange]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  function openMenu() {
    const r = btn.current.getBoundingClientRect();
    setCenter({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setHover(null);
  }

  function go(path) {
    close();
    navigate(path);
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;
    if (open) {
      // Tapping × closes the menu.
      press.current = { cancelled: true };
      close();
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = { x: e.clientX, y: e.clientY, opened: false, cancelled: false };
    p.timer = setTimeout(() => {
      p.opened = true;
      openMenu();
    }, HOLD_MS);
    press.current = p;
  }

  function onPointerMove(e) {
    const p = press.current;
    if (!p || p.cancelled) return;
    if (!p.opened) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_CANCEL) {
        clearTimeout(p.timer);
        p.cancelled = true;
      }
      return;
    }
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const item = el && el.closest('[data-radial]');
    setHover(item ? item.dataset.radial : null);
  }

  function onPointerUp() {
    const p = press.current;
    press.current = null;
    if (!p || p.cancelled) return;
    clearTimeout(p.timer);
    if (!p.opened) {
      navigate('/entry/new/refuel');
      return;
    }
    // Released over an item: take it. Otherwise the menu stays open for a tap.
    const item = ITEMS.find((i) => i.key === hover);
    if (item) go(item.path);
  }

  function onPointerCancel() {
    const p = press.current;
    press.current = null;
    if (p) clearTimeout(p.timer);
  }

  // Keyboard (Enter/Space) gives a click with detail 0: treat it as a tap.
  function onClick(e) {
    if (e.detail === 0 && !open) navigate('/entry/new/refuel');
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`tab-plus${open ? ' tab-plus-open' : ''}`}
        aria-current={active ? 'page' : undefined}
        aria-label={open ? 'Close menu' : 'Add refuel (hold for more)'}
        aria-expanded={open}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClick={onClick}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Icon name="plus" />
      </button>
      {open &&
        center &&
        // Portal: the tab bar's backdrop-filter would otherwise become the
        // containing block for these fixed-position items.
        createPortal(
          <div className="radial" role="menu" aria-label="Add">
            <div className="radial-backdrop" onPointerDown={close} />
            {ITEMS.map((item, i) => (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                data-radial={item.key}
                className={`radial-item${hover === item.key ? ' radial-item-hover' : ''}`}
                style={{
                  left: center.x,
                  top: center.y,
                  '--dx': `${OFFSETS[i].x}px`,
                  '--dy': `${OFFSETS[i].y}px`,
                  '--delay': `${i * 25}ms`,
                }}
                onClick={() => go(item.path)}
              >
                <span className="radial-circle">
                  <Icon name={item.icon} />
                </span>
                <span className="radial-label">{item.label}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
