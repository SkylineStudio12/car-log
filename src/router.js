// Hash router. Hash URLs keep every route on index.html, so GitHub Pages never
// has to resolve a deep link under /car-log/.
//
// One hashchange listener feeds every useRoute() caller, so a route change
// re-renders the whole app in one go. Where the browser has same-document
// View Transitions, that re-render runs inside document.startViewTransition
// (pageTransition.js); elsewhere the route changes exactly as before.
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { pageTransition, transitionsSupported } from './pageTransition.js';

function current() {
  const h = (typeof location !== 'undefined' && location.hash) || '';
  const path = h.replace(/^#/, '') || '/';
  return path.split('?')[0];
}

const listeners = new Set();
// Path still on screen while a transition captures the old page; null means
// "follow the URL".
let shown = null;
// Position of the current entry in the session history, kept in
// history.state, so a hashchange can tell Back from a new page.
let index = 0;
// Scroll position per history index, restored on Back (transitions only).
const scrolls = new Map();
let installed = false;

const snapshot = () => shown ?? current();
const notify = () => listeners.forEach((l) => l());

function stateIndex() {
  const s = history.state;
  return s && typeof s.navIndex === 'number' ? s.navIndex : null;
}

function onHashChange() {
  if (!transitionsSupported()) {
    notify();
    return;
  }
  const from = shown ?? lastPath;
  const to = current();
  lastPath = to;
  // Forward (a new entry, no index yet), Back (history.back, also from the
  // in-app buttons) or a replace (navigate(..., { replace: true })).
  scrolls.set(index, window.scrollY);
  const s = stateIndex();
  let dir;
  if (s == null) {
    index += 1;
    history.replaceState({ navIndex: index }, '');
    dir = 'forward';
  } else {
    dir = s === index ? 'replace' : s < index ? 'back' : 'forward';
    index = s;
  }
  if (from === to) return;
  const scrollTo = dir === 'back' ? (scrolls.get(index) ?? 0) : 0;
  pageTransition({
    from,
    to,
    dir,
    freeze: () => {
      shown = from;
    },
    update: () => {
      shown = null;
      flushSync(notify);
      window.scrollTo(0, scrollTo);
    },
    // A replace fired while another transition runs (a redirect from an
    // effect) just updates: the live new page shows it.
    plain: () => {
      shown = null;
      notify();
    },
  });
}

let lastPath = current();

function install() {
  if (installed) return;
  installed = true;
  lastPath = current();
  if (transitionsSupported()) {
    // The app sets every page's scroll position itself.
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    const s = stateIndex();
    if (s == null) history.replaceState({ navIndex: 0 }, '');
    else index = s;
  }
  window.addEventListener('hashchange', onHashChange);
}

function subscribe(l) {
  install();
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useRoute() {
  return useSyncExternalStore(subscribe, snapshot, () => '/');
}

export function navigate(path, { replace = false } = {}) {
  const url = '#' + path;
  if (replace) {
    // Keeps the entry's history index, so the change reads as a replace.
    history.replaceState(transitionsSupported() ? { navIndex: index } : null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = path;
  }
}

export function back(fallback = '/') {
  if (history.length > 1) history.back();
  else navigate(fallback, { replace: true });
}

/** Matches '/entry/:id' style patterns. Returns params or null. */
export function match(pattern, path) {
  const p = pattern.split('/');
  const a = path.split('/');
  if (p.length !== a.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}
