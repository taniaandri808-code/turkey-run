# TURKEY RUN: The Great Escape

An original browser turkey-escape runner: Timmy the turkey bolts from the barn at golden hour with Thanksgiving at dawn. A farmer chases on his tractor behind you; dodge hay bales, fences, rooster pens, slamming ovens and the swinging carving knife across a three-lane 3D-perspective farm track. Catch corn (combo bonuses), grab a golden feather for a 6-second shield, and outrun 2000 m through farmyard → harvest field → kitchen approach before you are CAUGHT — or ESCAPED. Three lives, distance + score HUD, stage banners, procedural WebAudio sound (M mutes).

Canvas 2D only, no libraries, no network requests, no build step. True 3D feel via a projected perspective mesh (`y = horizon + (camY − wy) · focal / dz`), quads drawn far-to-near with per-face sun shading, warm fog and hairline-gap stroking; barn, silo, windmill and treeline silhouettes on parallax hills under a dusk-gold gradient sky.

Play offline: serve `game/` statically (e.g. `node serve.ts`) and open `game/index.html` in desktop Chrome. Keyboard: ←/→ or A/D steer, Space/W jump, S duck, M mute; mouse also steers/clicks.

[![Make the best turkey escape game](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01)
[![Turkey Run rank](https://make.fun/badge/turkey-run-game-01/taniaandri808-code/turkey-run/rank.svg)](https://make.fun/bounty/turkey-run-game-01)
[![Turkey Run reward](https://make.fun/badge/turkey-run-game-01/taniaandri808-code/turkey-run/reward.svg)](https://make.fun/bounty/turkey-run-game-01)

## Structure
- `main.ts` — entry: copies `game/` + `screenshots/` and writes `dossier.json` via `vendor/makefun-game.ts`
- `game/index.html` — full-bleed canvas shell, loads `./src/main.js`
- `game/src/main.js` — loop, screens (title / play / end), wiring
- `game/src/state.js` — state machine, score, lives, distance, stage
- `game/src/world.js` — stage progression, spawn tables, chase lead
- `game/src/render.js` — perspective projector, ground mesh, patches, effects
- `game/src/sky.js` — dusk gradient, sun, clouds, hills, silhouettes, leaves
- `game/src/turkey.js` / `farmer.js` / `obstacles.js` / `pickups.js` — shaded 3D box models + logic
- `game/src/hud.js` / `audio.js` / `input.js` / `config.js` / `random.js` — HUD, WebAudio, controls, constants, seeded RNG
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=start|play|end`)
- `screenshots/` — real renders of the game's own code (cover first)

## License
MIT — see [LICENSE](LICENSE).
