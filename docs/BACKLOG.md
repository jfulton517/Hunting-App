# Improvement backlog

Prioritized queue for the daily self-improvement task. Pick the **top unchecked, low-risk** item
that fits in one focused PR. Keep each change small and reviewable. When done, check it off, move it
to "Shipped" with the PR number, and add any follow-ups you discovered. Add new ideas any time.

Guiding rules: correctness and reliability before features; every scoring change needs a test and
(if research-based) a `docs/research.md` line; never merge your own PR.

## High priority

- [ ] **Verify trail-cam import reliably creates sightings _with weather_** from Browning stamps.
  The learning layer (`calibration.ts`) and per-buck patterns only work when sightings have
  `weather`. Trace import → `stamp.ts` OCR → `fillConditions`; add a test for a Browning
  `"24 F  29.64 inHg  PERCY PRI  12/12/2026  07:42AM"`-style strip; surface a clear count of
  "photos missing weather" in the Trail Cam UI with a one-tap backfill.
- [ ] **Surface the calibration in the UI.** When a place's score is being tuned by its own camera
  activity, show a small "Dialed in from your cameras (N sightings)" badge on the day/sit cards, not
  just a factor row. Builds trust in the number.
- [ ] **Late-season / second-rut coaching copy.** The Coach is thin for mid-Dec post-rut. Add
  food-source + cold-front afternoon guidance tied to `season.ts` phase + temperature anomaly.

## Medium priority

- [ ] **Accessibility pass** on the map toolbar and Layers panel: aria-labels on icon-only buttons,
  focus states, and color-contrast check on the score pills (light + dark).
- [ ] **Test coverage** for currently-untested lib modules (check `src/lib/*.ts` without a matching
  `*.test.ts`): prioritize `coach.ts` branches, `standFactors.ts`, `alerts.ts`.
- [ ] **Offline resilience:** confirm the forecast + map degrade gracefully with no signal (topo
  tiles cached, last weather used, no uncaught errors). Add a test or a guarded fallback where missing.
- [ ] **Bundle size:** audit the production build for the largest chunks; confirm heavy screens are
  lazy and no accidental eager imports of Leaflet/large libs on first paint.
- [ ] **Season recap polish:** a shareable image/summary of the season (ties into existing recap.ts).

## Low priority / ideas

- [ ] Per-stand wind rose from logged sightings (which winds actually produced deer at each stand).
- [ ] "Why is today better than yesterday?" one-line diff between two days' scores.
- [ ] Moon/solunar explainer that honestly states the small effect (matches research.md).
- [ ] Weapon-range overlay export for printing a property map.

## Shipped

- [x] Scouting heat map on the Forecast map — PR #48
- [x] Barometer recalibration + learn-from-trail-cams calibration — PR #49
