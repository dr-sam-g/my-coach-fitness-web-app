# Decisions

Chosen without asking, as requested. Everything marked (setting) can be changed in the app.

## Training
- **One load number:** minutes times effort (easy 3, moderate 4.5, hard 6.5), split into upper and lower body. Home, gym, swimming and logged sports all count.
- **Growth:** at most 7% a week, every fourth week about a third lighter. The four-week review can move the total up or down a little.
- **Safety rules:** no hard pulling on consecutive days, at most one hard session a day, at least one easy day a week, no heavy legs the day before a key run or ride.
- **Home sessions:** bodyweight and pull-up bar only, enforced by a test over every home move and by the import check. 10, 15 or 20 minutes include warm-up and cooldown.
- **Harder, not longer:** targets move through reps, then tempo, pauses and sets, then a harder move. Advanced skills open only after clean results in the easier ones.
- **Leg work at home** appears only if no other plan covers legs.
- **Design:** the day's line-up of moves is the first thing on Today, and the body map is the one bold extra. Both show only real data. Sentence case, one champagne action per screen, no confetti for routine workouts.
- **Body map:** the main muscle of a move counts a full set, helpers half. It shows sets done, not a made-up recovery score.
- **Home is mostly strength.** Pull, push and core fill the week, with about one easy day. A work day counts as very long from 13 hours including overtime. Before such a shift short home strength is fine; after it, and after nights, only easy work.
- **Easy mobility keeps the streak.** Illness, injury or time away pauses it.
- **Missed sessions** are dropped or replaced within the budget. They are never added on top.
- **Overlap:** a gym or swim session can count for the home plan's upper body work, and the load is shared between plans.

## Work
- Shifts end 2 hours late by default (setting). After a night shift: easy only, from the afternoon. Before a night: daytime, finished 90 minutes before you get ready.
- Without a roster, weekdays use your normal hours. The day after a night shift never does.
- The exported calendar holds titles and times only. No reasons, because they could reveal shifts.

## Level, equipment and big skills
- Twelve benchmarks (pull-ups, push-ups, hangs, core, legs) set the exercises. Sets use about 70% of your best reps, or 60% of your best hold. Related moves are estimated, and the app says which number it used.
- Goals for the next four weeks are a small step up. After four weeks the app asks for new numbers.
- Changing your numbers resets home targets, also downwards. Personal bests and gym progress stay.
- Home sessions use a pull-up bar and bodyweight until you add equipment yourself. "Ordered" changes nothing until you tap "Arrived". Weights stay inside the range you own, and bodyweight strength always stays in the session.
- Up to three big skills. Each is a path of steps. The next step leads a matching session, and a step only counts as done from real sets, never from an estimate. Muscle-up moves need a fixed bar, never a door-frame bar.
- Unknown gym lifts start light. When the load would be under the 20 kg bar, the coach picks dumbbells.

## Personal bests
- Shown only when tested, estimated by you or logged. The coach's own starting guesses stay hidden.

## Privacy
- Everything is stored in the browser's database on the phone. The backup is a readable file.
- "Copy for Claude" leaves out age, height, weight, health, free text and work limits unless you switch them on.
- Reminders send a push address and a list of times with one of four kinds. The words of a notification are written on the phone.

## Garmin
- Garmin gives direct access to companies only, so the app uses Intervals.icu, a free service linked to Garmin, with the user's own key.
- The key, sleep and pulse are stored beside the app data. They are never in a backup or in "Copy for Claude". Only the name, time, type and exercises of planned sessions are sent.
- The next 7 days are sent. Runs, rides and swims have steps or sets, strength arrives as a list because Intervals.icu has no counted strength sets.
- Every entry the app creates starts with `mycoach:` in its external id. Other calendar entries are never changed.
- A workout done in the app and recorded on the watch counts once. A deleted activity stays deleted.
- The watch suggests the sleep answer in the check-in. The plan only changes after the user saves it.

## Look
- **Palette:** pine, chalk and champagne. Controls are ink, champagne marks the main action and today's numbers, green means done. Bright colour is kept for sport marks and charts.
- **Session colours:** each kind of session keeps its own colour, now as a dark, muted tone of similar depth.
- **Type:** one family (Archivo), wide and medium weight for titles and numbers instead of extra heavy.
- **Surfaces:** fine lines, thinner icons and one soft shadow. The only light effect is behind the figure on Today.
- **Reason:** well-regarded fitness apps keep surfaces neutral and use colour only where it means something.

## Technology
- Preact, TypeScript and Vite, with a hand-written service worker. Relative paths, so any repository name works.
- 897 library exercises with photos (14 MB) load when viewed. All home moves are stored for offline use at once, and Settings can store the rest.
- 71 original drawings. Moves without a drawing use the photos.
- GPS works only while the screen is on. That is an iPhone rule for web apps.
- **Supabase:** no project was created. The only organisation in the account is on a paid plan, where an extra project costs money, and existing projects were not touched. SETUP.md has the free route.
- **Emergency number:** 144 (Switzerland), with a note for other countries.
