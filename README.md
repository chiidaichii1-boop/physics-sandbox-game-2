# Crash Yard — a physics sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun · rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/chiidaichii1-boop/physics-sandbox-game-2/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun · reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/chiidaichii1-boop/physics-sandbox-game-2/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A complete, original 2D physics sandbox game that plays offline in a desktop browser from static files. Build with crates, planks, wheels, ropes and balls, knock the golden star off its perch, stack the tallest tower you can, and roll balls into the bucket — or just drop a bomb on the whole yard and watch it come down.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server). No network, no libraries — the whole simulation is a hand-written verlet particle engine.

Tools (keys 1–8): Grab, Ball, Crate, Plank, Wheel, Rope, Bomb, Erase. Drag to lay planks and ropes, grab and fling any part, pause with Space, reset with R. Gravity and wind sliders let you play on the Moon or in a storm.

Goals: knock the star down (+100), build the tallest crate tower, roll balls into the bucket on the platform.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/index.html` — the page and toolbar.
- `game/physics.js` — the verlet engine: particles, constraints, collisions.
- `game/shapes.js` — buildable parts: ball, crate, plank, wheel, rope, wrecker, star, tower, cart.
- `game/render.js` — the canvas painter: dusk sky, yard, wood grain, effects.
- `game/tools.js` — the toolbar and mouse play.
- `game/game.js` — the main loop, scene, scoring and sound.
- `game/style.css` — the yard-office look.
- `screenshots/` — real renders of the game in a browser.

[Play the bounty on make.fun](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
