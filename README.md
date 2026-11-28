# Car Log

Personal car log PWA, used from the iPhone home screen. Local-only (IndexedDB), hosted on GitHub Pages at `/car-log/`.

- Data model and backup format: [`docs/data-model.md`](docs/data-model.md) (source of truth).

## Privacy
Never commit real data. Fixtures under `test/fixtures/` are synthetic. Backup files and anything under `data/` are gitignored.

## Structure
```
src/domain/     pure functions: consumption, cost, stats, reminders, formatting, enums
src/db/         IndexedDB schema and wrapper (idb), backup build/validate/summary
src/screens/    Home, EntryForm, Stats, Reminders, Vehicles, Settings
src/components/ tab bar, fields, charts (SVG), dialogs, banners
src/styles/     tokens.css (all colors, spacing, radii, type sizes), base.css, app.css
src/sw.js       service worker template
scripts/        build, render gate, local server
test/           node:test unit tests, synthetic fixture and its generator
```

## Design
Palette, type and the floating tab bar are shared with Bike Log: the Lufga typeface (`src/fonts/`, same files as Bike Log) and Bike Log's palette (`--paper`, `--ink`, `--accent`, `--warn`, ...). Layout follows a light car-inspection concept: regular-weight titles, white cards with large radii, grey round buttons, black ↗ action buttons, small grey tags, a vehicle card with an inset photo panel, tabs with counts, and light stat cards with a donut and thin bars. The accent is used sparingly.

Every visual value is a CSS custom property in `src/styles/tokens.css`. The first block holds Bike Log's primitives under the same names; semantic tokens reference them, and components only reference semantic tokens.

## Render gate
`scripts/render-gate.mjs` fills a fake IndexedDB with `test/fixtures/synthetic.json`, runs the built bundle in jsdom and requires more than 15,000 chars of rendered HTML and at least 40 timeline rows. The Home timeline of the fixture's active vehicle renders ~39,000 chars; a crash renders 0 and an empty timeline ~2,600. The script has the full reasoning.

## Develop
```
npm ci
npm test          # unit tests (node:test)
npm run build     # dist/
npm run gate      # render gate on the built app
npm run serve     # http://localhost:8080/car-log/
```

## Deploy
Every push to `main` runs tests, build and the render gate in GitHub Actions, then deploys `dist/` to GitHub Pages. One-time setup: Settings > Pages > Source: GitHub Actions.

All paths are relative (`./sw.js`, `start_url: "./"`), so the app works under `/car-log/`.

## Updates
The build hash goes into `sw.js` and the cache name (`car-log-<hash>`). A new deploy changes `sw.js`, the browser installs it in the background (on launch and whenever the app returns to the foreground), and the app shows "Actualizare disponibilă". Tapping it activates the new worker and reloads. The worker precaches with `cache: 'reload'`, so GitHub Pages' cache headers do not matter.
