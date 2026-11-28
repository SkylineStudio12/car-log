// Registers the service worker and reports when a new build is waiting.
// The page only reloads after the user taps the update banner.
export function registerServiceWorker(onUpdateReady) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  let accepted = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (accepted) location.reload();
  });

  navigator.serviceWorker
    .register('./sw.js')
    .then((reg) => {
      const ready = (worker) =>
        onUpdateReady(() => {
          accepted = true;
          worker.postMessage('skipWaiting');
        });
      if (reg.waiting && navigator.serviceWorker.controller) ready(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) ready(w);
        });
      });
      // A home-screen app can stay open for days; check when it comes back.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    })
    .catch(() => {});
}

export function buildId() {
  const m = typeof document !== 'undefined' && document.querySelector('meta[name="build"]');
  return (m && m.content) || 'dev';
}
