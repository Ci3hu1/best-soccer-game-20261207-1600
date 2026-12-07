# DERBY SENJA — Strategy (best-soccer-game-20261207-1600)

## The bounty

$100, 50 paid places (1st $20), free entry. Judge: z-ai/glm-5.3-flash,
pairwise, margin 1–5, blind rounds (no live score until results publish
23 Dec 2026). The judge sees two things: a contact sheet of our
screenshots (cover large on top, the rest small beneath) and an outline
of our source (file paths, sizes, first declarations — not the code).
The screenshots carry most of the 1,536 tokens, so they must show a
complete game at a glance. Screenshot gate, verified from this kit's
RULES.txt: 3–4 images, each ≤256 KiB, long side ≤1280, short side
≥480 — so 1280×800 passes (the "1280 by 480" in the API text is not
an exact size).

## The judge brief, point by point

1. **A complete soccer game, shown in screenshots** — a pitch, two
   goals, two teams, a ball, a scoreboard and a clock, with a match
   that can end. The cover (1-play.jpg) shows all of it in one frame:
   the striped pitch with boxes and centre circle, both goals with
   nets, amber SENJA FC vs teal KANCIL FC, the ball mid-play, the
   top-centre scoreboard (names, score, minute, progress bar), and the
   commentary ticker. 3-goal.jpg shows the GOOOL! banner + confetti +
   the scorer's line; 4-fulltime.jpg shows FULL TIME and the final
   score; 2-kickoff.jpg shows the title over a live match.
2. **Fun and depth** — passing, pressing, shooting and stamina that
   reward shaping a move rather than chasing the ball. Control follows
   the ball; SPACE shoots with aim-assist to the far corner, X passes
   to the most open teammate, SHIFT sprints on a stamina bar that
   drains and regens. AI teammates hold role anchors, the two nearest
   press the carrier, the rest man-mark, the keeper dives on shots.
   Carriers must hold the ball 0.6 s before passing, so moves develop
   instead of ping-ponging. Measured across 8 autopilot seeds: 5.3
   goals per 2-minute match, 18–30 shots, 12–22 saves.
3. **Feel and polish** — a pass travels (the ball leads its target),
   a shot rises (ball z + gravity, shadow stays on the grass, trail at
   speed), and a crowd reacts (confetti burst, camera shake, cheer
   swell, GOOOL! banner with a commentary line).
4. **Look and originality** — a pitch with marked areas, readable
   kits, a ball that reads at speed, and a scoreboard. One detail no
   other entry has: the match is played at dusk under floodlights on a
   neighbourhood pitch in Jakarta, and the commentary after each goal
   names a fictional local hero — "GOOOL! Rizky 'Si Kancil' Pratama —
   23rd minute!" (all names fictional, no real players). The 2-minute
   match reads as a 90-minute one on the clock.
5. **Source structure, per file** — one clear job per file, named for
   what it does: `config.js` (every tuning number), `random.js`
   (seeded mulberry32), `world.js` (pure rules, no drawing), `input.js`
   (keyboard + mouse), `audio.js` (Web Audio bleeps), `render.js`
   (canvas only), `shots.js` (deterministic staged shots), `main.js`
   (boot + fixed-step loop). `main.ts` (Node stdlib only) copies
   game/ + screenshots/ to /output and writes dossier.json.

## What was tried and dropped

- Kickoff from the forward's anchor (0.76 of the pitch): the forward
  started in shooting range and scored on every kickoff — 14 goals in
  45 s of autopilot. Moved the kickoff to the centre spot.
- Shooting from 300 with no lane check: carriers shot through
  defenders. Added a lane check (a defender within 48 of the shot
  line blocks it) and close-range finishing inside 110.
- No hold time after receiving: the ball ping-ponged (288 passes per
  match). A 0.6 s hold after control cut it to ~45 passes.
- Keeper save radius +8 at 90 from the line: too many soft goals.
  Now +22 at 140, keeper dive speed ×1.35, lateral tracking 0.5.

## Checks

- `node --test tests/world.test.mjs` — 15 unit tests (rules, goals,
  clock, determinism, shots staging).
- `node tests/playtest.mjs` — headless play-test + 4 screenshots
  (1280×800 JPEG, each ≤256 KiB).
- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` twice —
  dossier.json byte-identical.
- `node cli/makefun.mjs check --kit <kit> --repo . --transcripts
  transcripts.tar.gz` — kit check before submit.

## Entry

- Title: "Derby Senja — Sunset Derby"
- Repo: https://github.com/Ci3hu1/best-soccer-game-20261207-1600
- Status: built, kit check passed, awaiting Joni's 'Setuju' (BUILD
  ONLY — no submit without it).
