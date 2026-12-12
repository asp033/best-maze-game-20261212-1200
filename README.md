# The Cartographer's Vault

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/asp033/best-maze-game-20261212-1200/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/asp033/best-maze-game-20261212-1200/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

An original maze game built for the make.fun bounty
[Make the best maze game](https://make.fun/c/best-maze-game-20261212-1200).

You are a chart-maker locked in a vault of three mazes of ink and brass.
Each maze hides a brass key in a far dead end; the vault door only opens
with the key in hand. Brass wardens patrol the dark and chase the light
of your lamp. Chart gems and lamp torches raise your score, the run is
timed and every step is counted, and the chart on the right inks itself
in cell by cell as you explore.

## How to play

- **Arrows / WASD** — walk the maze
- **Click a corridor** — chart a dotted route and follow it
- **P** pause · **H** help · **M** mute · **R** restart the maze
- Find the brass key, then reach the vault door before the lamp burns out.
  A warden that touches you costs a heart and sends you back to the entrance.
- Clear all three mazes: The Ink Cellars, The Brass Galleries and
  The Vault of Charts.

## Run it

Serve `game/` with any static HTTP server and open `game/index.html` in a
desktop browser. No network requests, no build step, no dependencies.

`node main.ts` (Node 22) copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` for the make.fun grader.

## Layout

- `game/index.html` — the page
- `game/src/config.js` — levels, palette, scoring
- `game/src/maze.js` — seeded maze generation and pathfinding
- `game/src/render.js` — board, fog of war, chart minimap, HUD
- `game/src/main.js` — game loop, input, wardens, rules
- `game/src/audio.js` — WebAudio synth sound effects
- `vendor/makefun-game.ts` — the kit's dossier builder, unchanged

MIT licensed.
