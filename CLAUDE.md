# HuntCoach — project guide for Claude

A whitetail & turkey hunting forecast PWA. React 19 + TypeScript + Vite, Supabase (auth + sync),
Capacitor (iOS), Leaflet maps. Hosted at https://jfulton517.github.io/Hunting-App (GitHub Pages,
auto-deploys on push to `main` via `.github/workflows/deploy.yml`).

## Commands

- `npm run typecheck` — `tsc -b` (must be clean before any commit)
- `npm test` — `vitest run` (the whole suite; keep it green)
- `npm run build` — `tsc -b && vite build` (production build; run before claiming a UI change works)
- `npm run dev` / `npm run preview` — local dev / preview server
- Browser checks: there is **no committed Playwright setup**. Write throwaway scripts in the
  scratchpad, launch Chromium with `chromium.launch({ proxy: { server: process.env.HTTPS_PROXY,
  bypass: 'localhost,127.0.0.1' } })`, build + `vite preview --port 4173`, and drive an iPhone-13
  device context. Satellite/basemap tiles (arcgisonline) are blocked in the sandbox — that's
  expected; the grey base still proves overlays render.

## Architecture (where things live)

- **Scoring** `src/lib/scoring.ts` — pure hourly 0–100 model: `scoreHour(species, ctx)`. Weather
  factors (pressure, temp, wind, precip) × activity (time/season) × season × hunting pressure.
  Every factor returns a 0–1 score **and** a human-readable `detail` so the UI shows *why*.
- **Forecast assembly** `src/lib/forecast.ts` — `buildForecast(input)` turns weather + settings
  into days of scored hours, best windows, highlights. Applies the calibration layer.
- **Learning**
  - `src/lib/patterns.ts` — learns a single buck's movement pattern (bins sightings by
    time/pressure/temp/moon/wind vs a background) and matches it to the forecast.
  - `src/lib/calibration.ts` — property-level nudge: learns which pressure/temp-trend conditions
    produce daylight deer sightings at a place and gently (±12%, min 10 daylight sightings) adjusts
    the Huntability score. Surfaced as a "Your activity" factor.
- **Season/rut** `src/lib/season.ts` (phase multipliers), `src/lib/rut.ts` / `rutMap.ts`.
- **Data** `src/lib/data/` — `useData()` store exposes `rows` (places, stands, cameras, deer,
  sightings, hunts, marks, tracks), `save`, `remove`, `settings`. Local-first + Supabase sync.
- **Trail cam** `src/lib/photos.ts`, `stamp.ts` (on-device OCR of the info strip), `dedupe.ts`.
  Sightings carry `weather: SightingConditions` — this is what the learning feeds on.
- **Map** `src/components/MapView.tsx` (Forecast "My Land": heat map by default + Layers panel),
  `src/components/Scout.tsx` (Scout tab: icons for logging sign). `heatLayer.ts` is a
  dependency-free canvas heat layer. Marks are categorized in `tracking.ts` (`MARK_CATEGORY`).
- **Research basis** `docs/research.md` — every scoring weight cites a study. Keep it in sync when
  you change the model.

## Conventions & gotchas

- **Branch/PR rules:** develop on a `claude/<topic>-<timestamp>` branch. **Never push to `main`**
  and **never merge**; open a PR and let the owner merge. One focused change per PR.
- **Commit trailer** (every commit):
  ```
  Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>
  Claude-Session: <the current session URL>
  ```
  **PR body footer:** `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
  Never put a model ID anywhere pushed to the repo (commits/PRs/code).
- **GitHub:** `gh api` REST only (no `gh pr`/porcelain, no GitHub MCP). Scope is
  `jfulton517/hunting-app`.
- **Prettier is NOT configured.** Do not run `npx prettier --write` — it reflows whole files and
  creates noisy diffs. Match the surrounding style by hand.
- **Leaflet breaks vitest** (`window is not defined`). Never import `leaflet` from a module that a
  test imports. Keep Leaflet-touching code in component files or clearly map-only modules
  (`heatLayer.ts`, `parcelLayer.ts`) that tests don't import. `parcels.ts` (tested) must stay
  Leaflet-free.
- **Keep scoring pure & tested.** Changes to the model need a test in `*.test.ts` and, when the
  weight has a research basis, a line in `docs/research.md`.
- Treat the owner's email and property details as private; never send them to external services.

## Daily self-improvement loop

A scheduled task runs daily and makes one small, reviewable improvement. See
`docs/BACKLOG.md` for the prioritized queue and `docs/AGENT_LOG.md` for the running history and
learnings. Each run: pick the top item, implement on a branch, `typecheck` + `test` green, open a
PR, then update both docs. Append anything learned about the codebase to this file's gotchas.
