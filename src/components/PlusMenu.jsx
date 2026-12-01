// The tab bar's + button. Tap: the entry types pop out of the button as
// liquid droplets (liquid-gooey) on an arc above it; tap one, or × or outside
// to close. Hold: voice entry (VoiceRecorder) — speak, release, and the
// matching form opens filled in.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icons.jsx';
import { navigate } from '../router.js';
import { Liquid } from 'liquid-gooey';
import { getAudioContext } from 'voice-glow';
import { VoiceRecorder } from './VoiceRecorder.jsx';

// How long a press must last to count as a hold. Ordinary taps last about
// 100-150 ms; iOS uses ~500 ms for its own long-press.
export const HOLD_MS = 350;
// A press that moves further than this before the hold is a scroll, not a hold.
const MOVE_CANCEL = 10;
// Items sit on an arc this far from the button centre, close enough to
// stretch a liquid neck as they leave it, far enough to part at rest.
const RADIUS = 118;
const ITEM = 56;
// The liquid group's box: wide and tall enough for the whole arc, with the
// button centre at HUB_X, HUB_Y inside it.
const BOX_W = 2 * (RADIUS + ITEM);
const BOX_H = RADIUS + ITEM + ITEM / 2 + 8;
const HUB_X = BOX_W / 2;
const HUB_Y = BOX_H - ITEM / 2 - 8;
// How long the droplets take to fall back in before the menu unmounts.
const CLOSE_MS = 320;

// Left to right; refuel, the common one, at the top.
const ITEMS = [
  { key: 'cost', label: 'Cost', icon: 'expense', path: '/entry/new/cost' },
  { key: 'odometer', label: 'Odometer', icon: 'odometer', path: '/entry/new/odometer' },
  { key: 'refuel', label: 'Refuel', icon: 'refuel', path: '/entry/new/refuel' },
  { key: 'note', label: 'Note', icon: 'note', path: '/entry/new/note' },
  { key: 'reminder', label: 'Reminder', icon: 'reminders', path: '/reminder/new' },
];

// On an arc above the button, from left to right. The arc is a little
// narrower than it is tall so the end labels stay on screen.
const ANGLES = [164, 130, 90, 50, 16];
const RADIUS_X = 104;
function arcOffsets(n) {
  return ANGLES.slice(0, n).map((deg) => {
    const rad = (deg * Math.PI) / 180;
    return { x: Math.round(Math.cos(rad) * RADIUS_X), y: Math.round(-Math.sin(rad) * RADIUS) };
  });
}
const OFFSETS = arcOffsets(ITEMS.length);

export function PlusButton({ active, onOpenChange }) {
  const [open, setOpen] = useState(false);
  // Mounted while open and while the droplets fall back in after closing.
  const [shown, setShown] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [center, setCenter] = useState(null);
  const btn = useRef(null);
  const press = useRef(null); // { x, y, timer, opened, cancelled }

  useEffect(() => {
    if (open) {
      setShown(true);
      // Mount at the button first, then move out, so the droplets travel.
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setExpanded(true)));
      return () => cancelAnimationFrame(frame);
    }
    setExpanded(false);
    const t = setTimeout(() => setShown(false), CLOSE_MS);
    return () => clearTimeout(t);
  }, [open]);
  // The tab bar stays above the menu layer until the droplets are back in.
  useEffect(() => onOpenChange && onOpenChange(shown), [shown, onOpenChange]);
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
  }

  function go(path) {
    close();
    navigate(path);
  }

  // Voice entry: { released } while the recorder is up.
  const [voice, setVoice] = useState(null);

  function onPointerDown(e) {
    if (e.button !== 0) return;
    if (open) {
      // Tapping × closes the menu.
      press.current = { cancelled: true };
      close();
      return;
    }
    // Safari starts audio only inside a user gesture: wake the shared audio
    // context now, in case this press becomes a hold that opens the mic.
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = { x: e.clientX, y: e.clientY, held: false, cancelled: false };
    p.timer = setTimeout(() => {
      p.held = true;
      if (navigator.vibrate) navigator.vibrate(10);
      setVoice({ released: false });
    }, HOLD_MS);
    press.current = p;
  }

  function onPointerMove(e) {
    const p = press.current;
    if (!p || p.cancelled || p.held) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_CANCEL) {
      clearTimeout(p.timer);
      p.cancelled = true;
    }
  }

  function onPointerUp() {
    const p = press.current;
    press.current = null;
    if (!p || p.cancelled) return;
    clearTimeout(p.timer);
    if (p.held) setVoice((v) => v && { ...v, released: true });
    else openMenu();
  }

  function onPointerCancel() {
    const p = press.current;
    press.current = null;
    if (!p) return;
    clearTimeout(p.timer);
    if (p.held) setVoice((v) => v && { ...v, released: true });
  }

  // Keyboard (Enter/Space) gives a click with detail 0: treat it as a tap.
  function onClick(e) {
    if (e.detail === 0 && !open) openMenu();
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`tab-plus${open ? ' tab-plus-open' : ''}`}
        aria-current={active ? 'page' : undefined}
        aria-label={open ? 'Close menu' : 'Add entry (hold to speak)'}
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
      {shown &&
        center &&
        // Portal: the tab bar's transform would otherwise become the
        // containing block for this fixed-position layer.
        createPortal(
          <div className={`radial${expanded ? ' radial-open' : ''}`} role="menu" aria-label="Add">
            <div className="radial-backdrop" onPointerDown={close} />
            <Liquid
              className="radial-liquid"
              blur={7}
              contrast={40}
              fill="var(--tabbar-goo)"
              shadow="0 10px 18px rgba(15, 17, 15, 0.3)"
              style={{ left: center.x - HUB_X, top: center.y - HUB_Y, width: BOX_W, height: BOX_H }}
            >
              {/* The droplets leave from here; it sits under the × button. */}
              <Liquid.Item className="radial-slot" style={{ left: HUB_X - ITEM / 2, top: HUB_Y - ITEM / 2 }}>
                <span className="radial-hub" />
              </Liquid.Item>
              {ITEMS.map((item, i) => (
                <Liquid.Item
                  key={item.key}
                  className="radial-slot"
                  style={{ left: HUB_X - ITEM / 2, top: HUB_Y - ITEM / 2 }}
                  x={expanded ? OFFSETS[i].x : 0}
                  y={expanded ? OFFSETS[i].y : 0}
                  transition="bouncy"
                  delay={expanded ? i * 30 : (ITEMS.length - 1 - i) * 20}
                >
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={expanded ? 0 : -1}
                    data-radial={item.key}
                    className={`radial-item${
                      i === 0 ? ' radial-item-left' : i === ITEMS.length - 1 ? ' radial-item-right' : ''
                    }${item.key === 'refuel' ? ' radial-item-main' : ''}`}
                    onClick={() => go(item.path)}
                  >
                    <Icon name={item.icon} />
                    <span className="radial-label">{item.label}</span>
                  </button>
                </Liquid.Item>
              ))}
            </Liquid>
          </div>,
          document.body,
        )}
      {voice && <VoiceRecorder released={voice.released} onClose={() => setVoice(null)} />}
    </>
  );
}
