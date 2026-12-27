# Improvement backlog

Prioritized queue for the daily self-improvement task. Pick the **top unchecked, low-risk** item
that fits in one focused PR. Keep each change small and reviewable. When done, check it off, move it
to "Shipped" with the PR number, and add any follow-ups you discovered. Add new ideas any time.

Guiding rules: correctness and reliability before features; every scoring change needs a test and
(if research-based) a `docs/research.md` line; never merge your own PR.

## Owner priorities (2026-12-27)

Set by the owner to steer the daily picks. Weight the queue this way until told otherwise:

1. **Forecast accuracy + the data feedback loop come first.** The owner hunts their own land, logs
   sits (including blanks), and runs trail cameras. The single biggest accuracy lever is making the
   model learn from that ground truth. Prioritize anything that (a) gets real outcomes in with low
   friction and (b) feeds them into `calibration.ts` / patterns.
2. **Deer first** right now (whitetail in season — late season / second rut). Keep turkey healthy
   but lead with deer until spring approaches.
3. Teaching/coaching depth and polish/reliability are wanted too — fit them in behind the top two.
4. Cadence: one small PR per day; the owner reviews and merges each.

## High priority

- [ ] **Blank sits as negative evidence in calibration.** The owner logs hunts where they saw no
  deer; today those are ignored. Teach `calibration.ts` (and/or patterns) to treat a logged daylight
  hunt with zero sightings as a gentle negative signal for those conditions, so the score stops
  over-rating days that have historically produced nothing at this place. Keep the nudge bounded and
  symmetric with the existing positive side (±12%, min-sample floor); pure + tested; add a
  `docs/research.md` line on the rationale. This is the owner's explicit #1.
- [ ] **Frictionless hunt logging.** Make logging a sit (and its result) take one or two taps from
  the Hunt/Forecast screen — "I hunted here today → saw N deer / none, time in/out" — prefilled with
  the current place, date, and weather so every log carries `weather` for the learning layer. The
  easier this is, the more ground truth the model gets.
- [ ] **Verify trail-cam import reliably creates sightings _with weather_** from Browning stamps.
  The learning layer (`calibration.ts`) and per-buck patterns only work when sightings have
  `weather`. Trace import → `stamp.ts` OCR → `fillConditions`; add a test for a Browning
  `"24 F  29.64 inHg  PERCY PRI  12/12/2026  07:42AM"`-style strip; surface a clear count of
  "photos missing weather" in the Trail Cam UI with a one-tap backfill.
- [ ] **Surface the calibration in the UI.** When a place's score is being tuned by its own camera
  activity (and now blank sits), show a small "Dialed in from your data (N sightings)" badge on the
  day/sit cards, not just a factor row. Builds trust in the number.
- [ ] **Late-season / second-rut coaching copy.** The Coach is thin for mid-Dec post-rut. Add
  food-source + cold-front afternoon guidance tied to `season.ts` phase + temperature anomaly.

## Medium priority

- [ ] **Deepen the Learn hub + day coaching** (shipped PR #62): add lessons the owner asks for
  (food plots, scrape/mock-scrape strategy, shed hunting, meat care), and make `explain.ts` cite the
  property calibration once it exists ("your land runs quiet on south winds").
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
- [ ] Turkey spring-prep push (ahead of season): sharpen roost/strut tools and calling guidance.

## Shipped

- [x] Scouting heat map on the Forecast map — PR #48
- [x] Barometer recalibration + learn-from-trail-cams calibration — PR #49
- [x] Per-structure wind/scent + elevated/enclosed stands + gun-shot logging — PR #60
- [x] Season-aware scoring (AM/PM shaping + season weather weights) — PR #61
- [x] Learn hub + per-day "Why this rating" coaching — PR #62
