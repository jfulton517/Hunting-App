# Agent log

A running history of the daily self-improvement task: what changed, what was learned about the
codebase, and anything that tripped me up (so the next run is faster). Newest first. Keep entries
short. Durable conventions belong in `CLAUDE.md`; this is the journal.

## 2026-12-27 — Owner set priorities; re-aimed the backlog

- Owner confirmed the daily loop and gave steering (recorded in `docs/BACKLOG.md` → "Owner
  priorities"): forecast **accuracy + the data feedback loop first**, **deer first** this season,
  teaching + polish behind them, one PR/day they merge.
- Owner will log hunts (including blanks) and run cameras. Promoted two items to the top: **blank
  sits as negative evidence in `calibration.ts`** (their explicit #1) and **frictionless hunt
  logging** so every log carries `weather`.
- Also merged today: PR #60 (per-structure wind/scent + shot logging), #61 (season-aware scoring),
  #62 (Learn hub + "Why this rating"). Moved to Shipped.
- Next run: start at the top of High priority (blank sits as negative evidence).

## 2026-12-18 — Set up the daily improvement loop

- Added `CLAUDE.md` (project guide + gotchas), `docs/BACKLOG.md` (prioritized queue), this log, and
  a daily scheduled task that implements one backlog item per day as a reviewable PR.
- Context captured from the session that built the map/scoring work: no Prettier (don't reformat),
  Leaflet must stay out of tested modules, `gh api` REST only, deploy is GitHub Pages on push to
  `main`, commit trailer + PR footer required, never merge own PRs.
- Next run: start at the top of `docs/BACKLOG.md` (verify trail-cam import attaches weather).
