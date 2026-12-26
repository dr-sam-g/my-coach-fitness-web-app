# Credits and licences

| What | Source | Licence |
|---|---|---|
| Exercise photos and library texts | [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db), resized and converted to WebP | Unlicense (public domain) |
| Font Archivo | Omnibus-Type, through `@fontsource-variable/archivo` | SIL Open Font License 1.1 |
| Preact | preactjs | MIT |
| Move drawings, icons, app icon | Drawn in code for this app (`src/anim`, `src/ui/kit.tsx`, `scripts/icons.mjs`) | Original work |
| Plans, workouts, cues, recipes, texts | Written for this app | Original work |

Used only while building or testing, not part of the app: Vite, TypeScript, Vitest, sharp, esbuild, PGlite, fit-file-parser, Playwright. No other media is used.

## Design guidance used while building (not part of the app)
Kept in `.claude/skills` so later work follows the same standard.
- `frontend-design` by Anthropic, Apache 2.0, github.com/anthropics/skills
- `mobile-design` by RubenGlez, MIT, github.com/RubenGlez/mobile-design (commit fac8ab4)
- `taste-skill` by Leonxlnx, MIT, github.com/Leonxlnx/taste-skill (commit 033b4aa). Left out: a hook that ran a script after every reply, scripts and media
- `impeccable` by Paul Bakaus, Apache 2.0, github.com/pbakaus/impeccable (commit a80f046). Left out: the scripts folder, which could download and run a program
- `interface-design` by Dammyjay93, MIT, github.com/Dammyjay93/interface-design (commit 2f9be32)
- `shadcn` by shadcn, MIT, github.com/shadcn-ui/ui. Left out: a command that ran while loading. Its components need React and Tailwind, which this app does not use
- `ui-ux-pro-max` by nextlevelbuilder, MIT, github.com/nextlevelbuilder/ui-ux-pro-max-skill (commit 6ee57c6). Left out: tests
- `web-interface-guidelines` rules by Vercel, MIT, github.com/vercel-labs/web-interface-guidelines
