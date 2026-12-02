// Page transitions with the View Transitions API (same document). The router
// calls pageTransition() on every route change when the browser supports it.
//
// - Every page change slides and fades the page (app.css, "Page
//   transitions"); <html data-nav> says forward, back or replace.
// - A detail page and the list it opens from share one element, which
//   morphs between the two: the car photo (Garage card or Home photo <-> the
//   photo on the car's page) and an entry's title (Home row <-> the
//   entry's page title, h1.entry-title). Elements opt in with data-vt (the
//   shared name) and data-vt-id (whose it is). Only the one element for
//   the opened car or entry gets the name, and only during the transition,
//   so names stay unique.
// - While a transition runs, <html data-vt-active> gives the tab bar and the
//   status-bar shade their own names, so they stay put instead of sliding.

let running = null;

export function transitionsSupported() {
  return typeof document !== 'undefined' && typeof document.startViewTransition === 'function';
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The car or entry a detail route shows: { kind, id } or null. */
function detailOf(path) {
  let m = /^\/vehicle\/([^/]+)$/.exec(path);
  if (m && m[1] !== 'new') return { kind: 'car', id: decodeURIComponent(m[1]) };
  m = /^\/entry\/([^/]+)$/.exec(path);
  if (m) return { kind: 'entry', id: decodeURIComponent(m[1]) };
  return null;
}

const visible = (el) => el.getClientRects().length > 0;

/** Names the shared elements of `focus` on the page as it is now. */
function nameShared(focus) {
  const named = [];
  if (!focus) return named;
  const taken = new Set();
  for (const el of document.querySelectorAll('[data-vt]')) {
    const name = el.dataset.vt;
    if (!name.startsWith(focus.kind + '-') || el.dataset.vtId !== focus.id) continue;
    if (taken.has(name) || !visible(el)) continue;
    taken.add(name);
    el.style.viewTransitionName = name;
    named.push(el);
  }
  // An entry's own page: its title (EntryForm.jsx renders one h1.entry-title).
  const title = focus.kind === 'entry' && !taken.has('entry-title') && document.querySelector('h1.entry-title');
  if (title && visible(title)) {
    title.style.viewTransitionName = 'entry-title';
    named.push(title);
  }
  return named;
}

const unname = (els) => els.forEach((el) => (el.style.viewTransitionName = ''));

export function pageTransition({ from, to, dir, freeze, update, plain }) {
  const root = document.documentElement;
  if (running && dir === 'replace') {
    plain();
    return;
  }
  // A tap while the last transition still runs: finish it at once.
  if (running) running.skipTransition();

  const motion = !reducedMotion();
  const focus = motion && dir !== 'replace' ? detailOf(dir === 'back' ? from : to) : null;
  root.dataset.nav = dir;
  root.dataset.vtActive = '';
  freeze();
  let oldNamed = nameShared(focus);
  let newNamed = [];

  const t = document.startViewTransition(() => {
    unname(oldNamed);
    oldNamed = [];
    update();
    newNamed = nameShared(focus);
  });
  running = t;
  const done = () => {
    unname(oldNamed);
    unname(newNamed);
    if (running === t) {
      running = null;
      delete root.dataset.vtActive;
    }
  };
  // A skipped transition rejects these; nothing to report.
  t.ready.catch(() => {});
  t.updateCallbackDone.catch(() => {});
  t.finished.then(done, done);
}
