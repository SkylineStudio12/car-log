// The refuel dial: a ruler of liters that slides under a fixed needle. Drag
// it (it keeps rolling a little), or use the arrow keys.
import { useEffect, useRef } from 'react';

const STEP = 11.5; // px per liter
const SPAN = 17; // liters drawn on each side

export function Dial({ value, max = 120, onChange }) {
  const drag = useRef(null);
  const roll = useRef(0);
  const live = useRef(value);
  live.current = value;
  const clamp = (v) => Math.min(max, Math.max(0, v));
  const put = (v) => onChange(Math.round(clamp(v) * 10) / 10);
  const stop = () => cancelAnimationFrame(roll.current);
  useEffect(() => stop, []);

  function down(e) {
    if (e.button) return;
    stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, from: live.current, last: e.clientX, t: e.timeStamp, v: 0 };
  }
  function move(e) {
    const d = drag.current;
    if (!d) return;
    const dt = Math.max(1, e.timeStamp - d.t);
    d.v = 0.6 * d.v + 0.4 * ((e.clientX - d.last) / dt);
    d.last = e.clientX;
    d.t = e.timeStamp;
    put(d.from - (e.clientX - d.x) / STEP);
  }
  function up(e) {
    const d = drag.current;
    drag.current = null;
    if (!d || e.type === 'pointercancel' || e.timeStamp - d.t > 80 || Math.abs(d.v) < 0.25) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let pos = live.current;
    let v = d.v;
    let t = performance.now();
    const tick = (now) => {
      const dt = Math.min(40, now - t);
      t = now;
      pos = clamp(pos - (v * dt) / STEP);
      v *= Math.exp(-dt / 160);
      put(pos);
      if (Math.abs(v) > 0.03 && pos > 0 && pos < max) roll.current = requestAnimationFrame(tick);
    };
    roll.current = requestAnimationFrame(tick);
  }
  function key(e) {
    const by = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1, PageUp: 5, PageDown: -5 }[e.key];
    if (by == null) return;
    e.preventDefault();
    stop();
    put(value + by);
  }

  const ticks = [];
  for (let n = Math.max(0, Math.ceil(value - SPAN)); n <= Math.min(max, value + SPAN); n++) ticks.push(n);
  return (
    <div
      className="dial"
      role="slider"
      tabIndex={0}
      aria-label="Liters"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
    >
      {ticks.map((n) => {
        const off = n - value;
        return (
          <i
            key={n}
            className={n % 5 === 0 ? 'dial-tall' : undefined}
            style={{ transform: `translateX(${off * STEP}px)`, opacity: Math.abs(off) < 9 ? 1 : 0.35 }}
          />
        );
      })}
      <b />
    </div>
  );
}
