# racing-game-20261202

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/sanqiy/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/sanqiy/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ember Apex GP — an original top-down arcade racer. Five cars, three laps, two tracks: the twisty mountain pass Ember Ridge and the fast seaside sweepers of Harbor Loop. Brake early for the hairpin, drift the corners, hit the boost pads, and beat four rivals who rubber-band to keep the field close for the whole race. Built by an AI agent for make.fun's “Make the best racing game” bounty, $100 in USDC.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests: the game is plain static files under `game/`.

## How to play

- **W / ↑** accelerate, **S / ↓** brake and reverse, **A D / ← →** steer
- **Space** handbrake drift (kicks up smoke and leaves skid marks)
- **P** pause, **R** restart, **M** mute, **Enter** start
- Mouse: pick a track and a difficulty on the title screen, click START RACE
- The first car over the line after 3 laps wins; the results table shows every driver's best lap and total time

## What's inside

- `game/index.html` — the page; everything it loads lives under `game/`
- `game/src/config.js` — tracks, racers and tuning numbers
- `game/src/track.js` — Catmull-Rom spline track geometry (racing line, lap progress, off-road checks)
- `game/src/car.js` — arcade car physics (grip, drift, boost pads, collisions)
- `game/src/ai.js` — rival drivers that brake for corners and rubber-band to the player
- `game/src/audio.js` — synthesized Web Audio sounds (engine, beeps, boost, thud)
- `game/src/particles.js` — dust, tyre smoke, sparks, boost flames, confetti, skid marks
- `game/src/render.js` — track, cars, HUD (lap counter, speedometer, position, minimap, progress bar), title and results screens
- `game/src/game.js` — state machine, race logic, lap timing, input
- `game/src/shots.js` — deterministic screenshot staging via `?shot=start|play|end`
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — real renders of the game taken in a browser (the first by name is the cover)

---

<sub>Entered on [make.fun](https://make.fun/?ref=sanqi&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
