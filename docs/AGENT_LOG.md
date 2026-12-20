# Agent log

A running history of the daily self-improvement task: what changed, what was learned about the
codebase, and anything that tripped me up (so the next run is faster). Newest first. Keep entries
short. Durable conventions belong in `CLAUDE.md`; this is the journal.

## 2026-12-18 — Set up the daily improvement loop

- Added `CLAUDE.md` (project guide + gotchas), `docs/BACKLOG.md` (prioritized queue), this log, and
  a daily scheduled task that implements one backlog item per day as a reviewable PR.
- Context captured from the session that built the map/scoring work: no Prettier (don't reformat),
  Leaflet must stay out of tested modules, `gh api` REST only, deploy is GitHub Pages on push to
  `main`, commit trailer + PR footer required, never merge own PRs.
- Next run: start at the top of `docs/BACKLOG.md` (verify trail-cam import attaches weather).
