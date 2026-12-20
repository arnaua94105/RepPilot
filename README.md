# REP PILOT

**Your next Hevy session, worked out from your own history.** By Arnau Garcia Lluch.

REP PILOT reads your Hevy workouts, tells you what to load next, explains why, and updates your Hevy routine when you confirm. It also checks its own rule against your past sessions, so you can see how far to trust it.

![Next session, with demo data](capturas/1-next-session.jpg)

## What it does

- **Next session.** One recommendation per exercise: add weight, add a rep, repeat, or back off. Each one says why and how confident it is.
- **Checked against your history.** It replays your past sessions and shows how many of your last weight increases held up, with the full list.
- **Only weights you can load.** Choose your bar and plates, and new barbell weights use those.
- **You confirm every change.** Edit the numbers, save to Hevy, and undo it later. If the routine changed in Hevy meanwhile, nothing is overwritten.
- **Ranks for consistency.** Training more days than your weekly goal earns nothing extra, and a planned rest week keeps your streak.
- **Leagues scored by improvement**, not by who lifts most. Opt-in; the weights you lift and your body weight stay private.
- English and Spanish, kilograms and pounds.

## How a recommendation is made

Fixed rules, no AI. The same workouts always give the same answer. The main ones:

| What your history shows | What it recommends |
| --- | --- |
| Fewer than 2 sessions, or an exercise measured by time or distance | Nothing, and it says so |
| More than 4 weeks since the last session | About 10% less, bottom of the rep range |
| You didn't complete all the sets | Same weight, complete them |
| Every set at the top of the range, average RPE 9.5 or more | Repeat once, then go up |
| Every set at the top, but the next jump is over 10% | Two more reps per set first |
| Every set at the top of the range | Next weight up, bottom of the range |
| Two drops in a row, or 4 sessions without progress | About 10% less |
| One bad day | Repeat the same weight |
| Average reps below the range | One step less |
| Anything else | Same weight, one more rep |

The rep range comes from your routine. If it sets none, the app uses 8 to 12 and tells you.

**Confidence** depends only on how much recent data there is: high with 5 sessions in 8 weeks and one in the last 14 days; medium with 3 and one in the last 21 days; low otherwise.

## What it can't know

- The check counts times the rule said "go up" and you did. It shows what happened, not what the rule caused, and it doesn't predict the next session.
- It replays the past using your current routine, bar and plates.
- It doesn't see sleep, food, injuries or technique. It isn't medical or coaching advice.
- Estimated max is a formula, not a tested lift, and sets of more than 10 reps are left out.
- Strength levels are our own scale, based on body weight. They are not population percentiles.

## Try it

Open `/demo` on the live site. No account needed: save, undo and change settings with made-up data.

To run it on your computer you need Node 24 or later:

```
npm install
node prueba/local.js              # full app with a simulated Hevy, http://localhost:4173
npm test                          # tests, on SQLite and on Postgres
```

With a real Hevy account: create an OAuth app at https://developers.hevy.com/apps with `read-workout`, `modify-routine` and `read-exercise`, copy `.env.ejemplo` to `.env`, fill it in, and run `node servidor.js`. The live site runs on Netlify: `netlify.toml` has the setup, and `PUBLICAR.md` explains it in Spanish.

## Privacy and security

- Tokens are encrypted at rest and never reach the browser.
- Only the last year of workouts is kept. Workout notes and photos are not stored.
- Users can delete everything from Account. If they disconnect in Hevy, their data is deleted once the app detects it.
- Full notice at `/privacy`.

## Code map

- `piloto.js`: recommendations, self-check and strength.
- `rangos.js`: XP, ranks and missions. `motor.js`: estimated max, levels and league points.
- `hevy.js`, `almacen.js`, `servidor.js`: Hevy API, database (Postgres on Netlify, SQLite locally and for the demo) and routes.
- `netlify/`: functions, daily check and database schema. `construir.js` builds the public folder.
- `app.html`, `app.js`, `estilo.css`, `movimiento.js`: interface and motion. `idioma.js`: English. `compartir.js`: share image.
- `ejemplo.js`: demo data. `prueba/`: tests and the simulated Hevy.

---

© 2026 Arnau Garcia Lluch. All rights reserved. Independent app, not made or endorsed by Hevy.
