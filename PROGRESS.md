# Progress

**State:** complete, published and tested on the live site: https://dr-sam-g.github.io/my-coach-fitness-web-app/

| Section | State |
|---|---|
| Interview, summary, proposal, approval, editing with preview, four-week review | done |
| Home, triathlon, gym, running, intervals, mobility: 20 plan templates | done |
| Planner: shared load, shifts, overtime, recovery, missed sessions, conflicts, move, lock, undo | done |
| Shifts: tap, copy week, paste, .ics import. Schedule export | done |
| Exercises: 117 coached home moves, 71 drawings, 897 in the library | done |
| Player with timer, sound, voice, swap, pain, recovery after closing | done |
| Tracking: FIT, TCX, GPX, manual, GPS, bests, badges, skills, charts, food | done |
| Garmin through Intervals.icu: plan out, activities, sleep and pulse in | done, needs the user's own free account and key |
| Copy for Claude, Import plan | done |
| Reminders: app side, sender and database tested locally | done, needs the user's own free Supabase project (SETUP.md) |
| Design pass: line-up on Today, body map, player, finish screen, Train tiles | done |
| Level numbers, equipment, big skill goals, second design pass | done |
| Offline, backup, light and dark | done |
| Deployment | done, every push to `main` publishes |

## Tests
- `npm test`: planner rules, workouts, importers, answers, reminders, and the reminder sender against a real Postgres engine.
- `npm run e2e`: browser tests at iPhone 14 size, including a sweep that taps every kind of button on every page. Set `LIVE_URL` to run them against the published site.

## Not tested
Real iPhone hardware (sound, voice, screen lock, Apple's push delivery), Safari itself, the sender on real Supabase, and the Garmin connection with a real account.

## To resume
Run `npm ci && npm test && npm run build && npm run e2e`. Design rules are in DECISIONS.md.
