# Rally Chaos — 5 stages, 7 rivals, 4 obstacle types, 3 grip zones, damage + repair

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![make.fun rank](https://make.fun/badge/best-racing-game-20261202-2000/masoplek1011/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![make.fun reward](https://make.fun/badge/best-racing-game-20261202-2000/masoplek1011/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down rally racer built for make.fun's **"Make the best racing game"** bounty ($100 in USDC).

Race 3 laps against 7 rivals across 5 stages, each with its own track shape and grip mix. Tarmac grips, gravel slides, mud drags. Smash barrels, fence panels, hay bales and tyre stacks — every hit damages your car, and a hurt engine smokes and loses top speed until you cross a green repair pad. Countdown lights, lap timer, best lap, live positions, a minimap, and a results sheet at the line.

- **5 stages** — Meadow Sprint, Pine Hairpins, Quarry Switchbacks, Coast Cliffs, Mud Bowl
- **7 rivals** with different pace and rubber-banding, so the field stays close
- **4 destructible obstacle types** — barrels, fences, hay bales, tyre stacks
- **3 grip zones** — tarmac, gravel, mud, each with its own handling
- **Damage + repair** — hits hurt, green pads heal
- **Deterministic** — one seeded generator builds every track; fixed-step physics

## Controls

- **Arrows / WASD** — steer and throttle/brake
- **Space** — handbrake / drift (also confirms on menus)
- **1–5** — pick a stage on the title screen
- **P** — pause, **M** — mute, **T** — back to title, **N** — next stage on results
- **Mouse** — stage buttons on the title screen

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Hand it in (writes `out/` with `game/`, `screenshots/` and `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page
- `game/src/config.js` — tuning, stages, colours
- `game/src/random.js` — the seeded generator (mulberry32)
- `game/src/trackgen.js` — spline tracks, obstacles, repair pads, scenery
- `game/src/gripzones.js` — what each surface does to a car
- `game/src/obstacles.js` — destructible obstacles
- `game/src/physics.js` — car physics, damage, particles
- `game/src/ai.js` — rival drivers and rubber-banding
- `game/src/race.js` — the race: grid, countdown, laps, positions, finish
- `game/src/camera.js` — follow camera and screen mapping
- `game/src/render.js` — drawing the world
- `game/src/hud.js` — HUD, panels, minimap
- `game/src/audio.js` — synthesized WebAudio engine, skid and crash sounds
- `game/src/input.js` — keyboard and pointer input
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — boot and the game loop
- `main.ts` — copies `game/` + `screenshots/` to the output and writes `dossier.json`
- `serve.ts` — a tiny static server for local play
