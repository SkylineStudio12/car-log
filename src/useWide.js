import { useSyncExternalStore } from 'react';

/** True on a desktop-size window: top navigation and multi-column pages. */
const QUERY = '(min-width: 1100px)';
const mq = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null);

const subscribe = (l) => {
  const m = mq();
  if (!m) return () => {};
  if (m.addEventListener) m.addEventListener('change', l);
  else m.addListener(l);
  return () => (m.removeEventListener ? m.removeEventListener('change', l) : m.removeListener(l));
};

export const useWide = () =>
  useSyncExternalStore(
    subscribe,
    () => !!mq()?.matches,
    () => false,
  );
