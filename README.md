# Car Log

Personal car log PWA, used from the iPhone home screen. Local-only (IndexedDB), hosted on GitHub Pages at `/car-log/`.

- Data model and backup format: [`docs/data-model.md`](docs/data-model.md) (source of truth).

## Privacy
Never commit real data. Fixtures under `test/fixtures/` are synthetic. Backup files and anything under `data/` are gitignored.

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
