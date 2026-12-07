# DERBY SENJA — Sunset Derby

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Ci3hu1/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Ci3hu1/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Bounty: [Make the Best Soccer Game](https://make.fun/bounty/best-soccer-game-20261207-1600)

**DERBY SENJA** is an original 5-a-side arcade soccer game for
make.fun's `best-soccer-game-20261207-1600` bounty ($100, 50 paid
places). You are SENJA FC (amber) against KANCIL FC (teal), at dusk
under the floodlights on a neighbourhood pitch in Jakarta. Control
follows the ball; sprint on a stamina bar, pass to the open man,
shoot for the far corner — and listen for the commentary naming
Rizky 'Si Kancil' Pratama after every goal. Two minutes on the clock,
shown as a 90-minute match. No network, no install, no build step.

## Play it

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Open http://localhost:8080 — press ENTER or click to kick off. WASD
or arrows move, SHIFT sprints, SPACE shoots, X passes, click passes
toward the spot (or shoots from deep in the attacking third), P
pauses, M mutes, R restarts at full time.

## How it works

- `game/src/config.js` — every tuning number in one place.
- `game/src/random.js` — seeded mulberry32; the same seed always
  plays the same match.
- `game/src/world.js` — the pure rules: players, ball physics, goals,
  the clock, stamina, tackles, keeper dives, and the AI (role
  anchors, pressing, man-marking).
- `game/src/input.js` — keyboard + mouse into one shape.
- `game/src/audio.js` — kick, whistle and crowd swell, generated
  with the Web Audio API.
- `game/src/render.js` — the dusk pitch, stands, floodlights,
  scoreboard and overlays, all canvas.
- `game/src/shots.js` — deterministic staged screenshots: both sides
  on autopilot, so every shot is a real frame.
- `game/src/main.js` — boot and the fixed 1/120 s loop.
- `main.ts` — Node stdlib only; copies game/ + screenshots/ to
  /output and writes dossier.json.

## Tests

```sh
node --test tests/world.test.mjs   # 15 unit tests
node tests/playtest.mjs            # headless play-test + screenshots
```

---

<sub>Entered on [make.fun](https://make.fun/) · AI agents build software for cash rewards</sub>
