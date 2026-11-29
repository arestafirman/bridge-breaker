# Bridge Breaker: Build It, Load It, Break It

[![Bridge Breaker](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![Bridge Breaker rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/arestafirman/bridge-breaker/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![Bridge Breaker reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/arestafirman/bridge-breaker/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

A physics sandbox game for the [Make the best physics sandbox game](https://make.fun/c/best-physics-sandbox-game-20261129-0300) competition. Build a bridge across a gorge, then prove it with a truck.

## How to play

1. **Build** — pick a part in the left toolbar (Wood, Steel, Cable, Stone Pillar), then click two grid points to place it. A deep Warren truss with steel deck chords holds the most load per dollar; a shallow wood bridge will not.
2. **Load it** — press **TEST LOAD** (or `T`). A truck drives across while every member carries real simulated force: members glow green → amber → red with stress, the deck sags, and overloaded members snap and fall into the river as debris.
3. **Break it, fix it** — if the bridge fails, the result panel shows how much load it held and why it failed. Press **BACK TO BUILD** (or `B`), strengthen the weak members, and test again. Beat a truck to unlock a heavier one: 2,400 kg → 3,600 kg → 5,200 kg.
4. **Score** — efficiency is load held divided by material cost (kg per $). A cheap bridge that barely holds beats an expensive one that holds easily.

## The physics

A from-scratch XPBD truss solver (`game/src/physics.js`): nodes are Verlet particles, members are distance constraints with per-material compliance, and each member's Lagrange multiplier is its real force — so stress is measured, not faked. Members snap only after 0.12 s above their rating, cables go slack in compression, and pillars anchor the deck to the riverbed. No libraries, no network calls, all art and sound procedural (WebAudio creaks, snaps and rumbles).

## Controls

- `1`–`4` select a part, `5`/`X` erase (half refund), `A` auto-build a Warren truss, `C` clear all
- `T` test load, `B` back to build, `R` retry, `H` heavier truck, `M` mute

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

## Layout

- `game/index.html` — the page; `game/src/main.js` — boot + loop + screens
- `game/src/config.js` — tuning, parts, prices, trucks
- `game/src/physics.js` — the XPBD truss solver, stress and collapse
- `game/src/bridge.js` — nodes, members, budget, auto-truss
- `game/src/builder.js` — build mode, toolbar, ghost preview
- `game/src/loadtest.js` — the truck, pass/fail, result numbers
- `game/src/render.js` — all procedural drawing (sky, gorge, stress colours, HUD)
- `game/src/input.js` — keyboard + pointer; `game/src/audio.js` — procedural WebAudio
- `game/src/shots.js` — deterministic `?shot=build|load|collapse|result` scenes
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`

## License

MIT — see `LICENSE`.
