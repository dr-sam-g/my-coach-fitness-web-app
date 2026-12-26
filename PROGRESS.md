# Progress

**State:** complete and tested locally. Saved on GitHub. Next: make the repository public, switch on Pages, check the live site.

| Section | State |
|---|---|
| Interview, summary, proposal, approval, editing with preview, four-week review | done |
| Home, triathlon, gym, running, intervals, mobility: 20 plan templates | done |
| Planner: shared load, shifts, overtime, recovery, missed sessions, conflicts, move, lock, undo | done |
| Shifts: tap, copy week, paste, .ics import. Schedule export | done |
| Exercises: 74 coached home moves, 53 drawings, 897 in the library | done |
| Player with timer, sound, voice, swap, pain, recovery after closing | done |
| Tracking: FIT, TCX, GPX, manual, GPS, bests, badges, skills, charts, food | done |
| Copy for Claude, Import plan | done |
| Reminders: app side, sender and database tested locally | done, needs the user's own free Supabase project (SETUP.md) |
| Offline, backup, light and dark | done |
| Deployment | waiting for a public repository, or another free host that accepts private ones |

## Tests
- `npm test`: planner rules, workouts, importers, answers, reminders, and the reminder sender against a real Postgres engine.
- `npm run e2e`: browser tests at iPhone 14 size, including a sweep that taps every kind of button on every page.

## Not tested
Real iPhone hardware (sound, voice, screen lock, Apple's push delivery), Safari itself, the live site, and the sender on real Supabase.

## To resume
Run `npm ci && npm test && npm run build && npm run e2e`. Design rules are in DECISIONS.md.
