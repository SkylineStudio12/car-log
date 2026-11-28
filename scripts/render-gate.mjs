#!/usr/bin/env node
// Render gate: load dist/index.html in jsdom, run the real bundle, and fail if
// the app did not mount or rendered suspiciously little.
// Run after the build: npm run gate
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

// Threshold: the app shell (tab bar, header, empty screen) renders ~1,570
// chars of #root HTML. A failed mount renders 0. 1,000 sits well clear of both.
const MIN_RENDER = 1000;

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
  console.error(`render gate: #root rendered ${len} chars, need > ${MIN_RENDER}. App did not mount properly.`);
  process.exit(1);
}
console.log(`render gate: OK, #root rendered ${len} chars (> ${MIN_RENDER})`);
process.exit(0);
