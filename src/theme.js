// Appearance preference (system | light | dark). UI state for this device,
// kept in localStorage, not in the backup.
const KEY = 'car-log:theme';
export const THEMES = ['system', 'light', 'dark'];

export function getTheme() {
  try {
    const v = localStorage.getItem(KEY);
    return THEMES.includes(v) ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Keeps the browser/status bar color in step with the page background. */
function syncThemeColor() {
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim();
  if (!bg) return;
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute('content', bg);
}

export function applyTheme(theme = getTheme()) {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  syncThemeColor();
}

export function setTheme(theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* private mode: applies for this session only */
  }
  applyTheme(theme);
}

export function watchSystemTheme() {
  if (typeof window.matchMedia !== 'function') return;
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const on = () => syncThemeColor();
  if (mq.addEventListener) mq.addEventListener('change', on);
  else if (mq.addListener) mq.addListener(on);
}
