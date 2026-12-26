// The voice ring: a bundle of thin neon loops that twist slowly and swell
// with the voice. `stream` drives it while listening; `busy` makes it turn
// faster while the entry is being worked out.
import { useEffect, useRef } from 'react';
import { acquireAnalyser } from 'voice-ring';

const LOOPS = 22;
const ARCS = 20; // each loop in arcs, so its light can fade around the ring
const POINTS = 6;

export function NeonRing({ size = 320, stream = null, busy = false }) {
  const canvas = useRef(null);
  const props = useRef({});
  props.current = { busy };

  useEffect(() => {
    const el = canvas.current;
    const ctx = el && el.getContext('2d');
    if (!ctx) return undefined;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = size * dpr;
    el.height = size * dpr;
    const lease = stream ? acquireAnalyser(stream) : null;
    const wave = lease ? new Uint8Array(lease.analyser.fftSize) : null;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let level = 0;
    let clock = 0;
    let last = performance.now();
    let frame = 0;

    const draw = (now) => {
      const dt = Math.min(60, now - last) / 1000;
      last = now;
      let target = 0;
      if (lease) {
        lease.analyser.getByteTimeDomainData(wave);
        let sum = 0;
        for (const v of wave) sum += ((v - 128) / 128) ** 2;
        target = Math.min(1, Math.sqrt(sum / wave.length) * 6);
      }
      level += (target - level) * (target > level ? 0.35 : 0.08);
      if (!still) clock += dt * (props.current.busy ? 2.4 : 0.55 + level * 1.6);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.translate(size / 2, size / 2);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const amp = 0.8 + level * 1.5;
      for (let k = 0; k < LOOPS; k++) {
        const q = k / (LOOPS - 1);
        const at = (t) => {
          const r =
            0.62 +
            amp *
              (0.06 * Math.sin(3 * t + q * 2.6 + 0.5 + clock) * (0.4 + q) +
                0.045 * Math.sin(2 * t - q * 3.4 - clock * 0.7) +
                0.018 * Math.sin(5 * t + q * 4 + clock * 1.3));
          const R = r * (0.955 + 0.06 * q) * (size / 2);
          return [Math.cos(t) * R, Math.sin(t) * R];
        };
        for (let a = 0; a < ARCS; a++) {
          const t0 = (a / ARCS) * Math.PI * 2;
          const w = 0.5 + 0.5 * Math.cos(t0 - q * 5 - 0.6 - clock * 0.8);
          const hot = w ** 3;
          ctx.strokeStyle = `rgba(${230 + 25 * hot},255,${42 + 190 * hot},${(0.16 + 0.5 * w * w).toFixed(3)})`;
          ctx.beginPath();
          for (let i = 0; i <= POINTS; i++) {
            const [x, y] = at(t0 + (i / POINTS) * ((Math.PI * 2) / ARCS));
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          }
          ctx.lineWidth = 1;
          ctx.stroke();
          if (k % 5 === 2) {
            // Soft light around the bundle.
            ctx.strokeStyle = `rgba(200,255,30,${(0.02 + 0.03 * w).toFixed(3)})`;
            ctx.lineWidth = 14;
            ctx.stroke();
          }
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      if (lease) lease.release();
    };
  }, [size, stream]);

  return <canvas ref={canvas} className="neon-ring" style={{ width: size, height: size }} aria-hidden="true" />;
}
