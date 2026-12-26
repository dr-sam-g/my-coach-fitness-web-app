# My Coach

A personal fitness app for iPhone. It interviews you, then builds one realistic week from all your plans: short daily home strength, gym, running, triathlon, intervals and mobility. It works offline, and your data stays on your phone.

- **Use it:** open https://dr-sam-g.github.io/my-coach-fitness-web-app/ in Safari, tap Share, then "Add to Home Screen".
- **Reminders:** optional, see [SETUP.md](SETUP.md).
- **Choices made while building:** [DECISIONS.md](DECISIONS.md). **State of the work:** [PROGRESS.md](PROGRESS.md). **Sources and licences:** [CREDITS.md](CREDITS.md).

My Coach gives general training advice, not medical advice.

## For developers
`npm ci`, then `npm run dev`. `npm test` runs the rule tests, `npm run build` makes `dist/`, `npm run e2e` runs the browser tests against `dist/` (needs Playwright with Chromium). Planner rules are in `src/core/planner.ts`, workouts in `src/core/workout.ts`, drawings in `src/anim/`, the reminder sender in `supabase/`.
