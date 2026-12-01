// Scroll distance the header parallax runs over: 600 px, or less when the
// page can't scroll that far. Safari stretches a scroll-driven animation over
// the whole scroll range when the range set in CSS is longer than the page
// can scroll, which made the photo move faster than the page (downwards).
// Keeping the range within the real scroll length gives the same result in
// every browser. Published as --parallax-range (unitless px) on <html>.
export const PARALLAX_MAX = 600;

export function watchParallaxRange() {
  const root = document.documentElement;
  let frame = 0;
  const update = () => {
    frame = 0;
    const max = root.scrollHeight - window.innerHeight;
    const range = Math.max(1, Math.min(PARALLAX_MAX, Math.round(max)));
    root.style.setProperty('--parallax-range', String(range));
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  update();
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  if (ro) ro.observe(document.body);
  window.addEventListener('resize', schedule);
  return () => {
    if (ro) ro.disconnect();
    window.removeEventListener('resize', schedule);
    if (frame) cancelAnimationFrame(frame);
  };
}
