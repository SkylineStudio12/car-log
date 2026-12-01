#!/usr/bin/env node
// Render gate: load dist/index.html in jsdom, run the real bundle, and fail if
// the app did not mount or rendered suspiciously little.
// Run after the build: npm run gate
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';
import * as fakeIDB from 'fake-indexeddb';
import { openDB } from 'idb';
import { DB_NAME, DB_VERSION, SETTINGS_KEY, upgrade } from '../src/db/schema.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

// Thresholds. With the synthetic fixture, Home shows the active vehicle
// ("Test Hatch", 55 entries) and renders ~39,000 chars of #root HTML.
// Failure modes and their sizes:
// - bundle crashes or never mounts: 0 chars
// - mounts but the database read fails or the timeline is empty: ~2,500 chars
//   (header, banner, buttons, tab bar)
// 15,000 sits far above both, and leaves room for the visual redesign to make
// the markup ~60% smaller before the gate needs adjusting. The row count check
// catches a timeline that renders but drops entries.
const MIN_RENDER = 15000;
const MIN_ROWS = 40;

// Seed a fake IndexedDB with the synthetic fixture, then hand the same
// factory to the jsdom window so the real bundle reads it.
const IDB_GLOBALS = [
  'indexedDB',
  'IDBKeyRange',
  'IDBRequest',
  'IDBOpenDBRequest',
  'IDBTransaction',
  'IDBDatabase',
  'IDBObjectStore',
  'IDBIndex',
  'IDBCursor',
  'IDBCursorWithValue',
  'IDBVersionChangeEvent',
  'IDBFactory',
];
for (const k of IDB_GLOBALS) globalThis[k] = fakeIDB[k];
const fixture = JSON.parse(readFileSync(join(ROOT, 'test/fixtures/synthetic.json'), 'utf8'));
{
  const db = await openDB(DB_NAME, DB_VERSION, { upgrade });
  const tx = db.transaction(['vehicles', 'entries', 'reminders', 'meta'], 'readwrite');
  for (const v of fixture.vehicles) tx.objectStore('vehicles').put(v);
  for (const e of fixture.entries) tx.objectStore('entries').put(e);
  for (const r of fixture.reminders) tx.objectStore('reminders').put(r);
  tx.objectStore('meta').put(fixture.settings, SETTINGS_KEY);
  await tx.done;
  db.close();
}

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => errors.push(e));
vc.on('error', (...a) => errors.push(new Error(a.join(' '))));

const dom = new JSDOM(html, {
  url: 'https://example.test/car-log/',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
  virtualConsole: vc,
});
const { window } = dom;
window.scrollTo = () => {};
// Browser APIs every supported browser has but jsdom lacks (used by the
// liquid-gooey tab bar).
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.matchMedia = (query) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
});
for (const k of IDB_GLOBALS) window[k] = fakeIDB[k];
for (const m of html.matchAll(/<script src="([^"]+)"><\/script>/g)) {
  window.eval(readFileSync(join(DIST, m[1]), 'utf8'));
}

await new Promise((r) => setTimeout(r, 1500));

const root = window.document.getElementById('root');
const len = root ? root.innerHTML.length : 0;
const fatal = errors.filter((e) => !/Not implemented/i.test(String((e && e.detail) || e)));
if (fatal.length) {
  console.error('render gate: runtime errors during boot:');
  for (const e of fatal) console.error('  ', String((e && e.detail) || e).split('\n')[0]);
  process.exit(1);
}
if (len < MIN_RENDER) {
  console.error(
    `render gate: #root rendered ${len} chars, need > ${MIN_RENDER}. App did not mount or the timeline is empty.`,
  );
  process.exit(1);
}
const rows = window.document.querySelectorAll('.list li').length;
if (rows < MIN_ROWS) {
  console.error(`render gate: timeline has ${rows} rows, need >= ${MIN_ROWS}.`);
  process.exit(1);
}
console.log(`render gate: OK, #root rendered ${len} chars (> ${MIN_RENDER}), ${rows} timeline rows (>= ${MIN_ROWS})`);
process.exit(0);
