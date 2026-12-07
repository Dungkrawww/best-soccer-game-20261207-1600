# Through Ball — One-Touch Football

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Dungkrawww/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Dungkrawww/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**PASS INTO SPACE, THEN SHOOT — one-touch football where the through ball creates the goal.**

A complete 5v5 arcade soccer game that runs offline in a desktop browser from static files.
No libraries, no network requests, no build step — plain canvas 2D and vanilla ES modules.

## The game

- **5v5, 90 minutes** (90 real seconds), Kancil Merah vs Elang Biru, on a marked pitch with two goals, a scoreboard and a clock. The match can end: full-time whistle, result screen, press R to play again.
- **The through ball is the mechanic.** Click to pass — aim at a teammate and the ball goes to feet; aim into open space ahead of a runner and it becomes a through ball the runner chases. Shaping the move beats chasing the ball.
- **Depth:** pressing (the two nearest opponents hunt the carrier), shooting with hold-to-charge power, stamina (sprint drains it, it regens), a goalkeeper who tracks the ball and dives, and teammates who make runs into space.
- **Feel:** passes that travel, shots that rise, a crowd that jumps and cheers when the ball crosses the line, confetti, a GOAL! banner, and synthesized whistle/kick/cheer sounds (WebAudio, no audio files).

## Controls

| Input | Action |
|---|---|
| WASD / Arrow keys | Move (you control the player nearest the ball) |
| Mouse | Aim |
| Click | Pass — to a teammate, or a through ball into space |
| Space (hold + release) | Shoot — hold to charge power |
| Shift | Sprint (drains stamina) |
| Enter / Click | Start from the title screen |
| R | Restart after full-time |

## Run it

```bash
node serve.ts        # or: python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

## Hand it in

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`
with the vendored make.fun library (`vendor/makefun-game.ts`).

## Files

| File | Job |
|---|---|
| `game/index.html` | Page, canvas, HUD shell |
| `game/src/config.js` | Pitch, teams, colours, tuning |
| `game/src/input.js` | Keyboard + mouse state |
| `game/src/random.js` | Seeded RNG |
| `game/src/world.js` | Match state, ball/player physics, goals, clock, stamina |
| `game/src/ai.js` | Teammate runs, opponent press, goalkeeper |
| `game/src/shots.js` | Pass, through ball, shoot |
| `game/src/render.js` | Pitch, players, ball, crowd, HUD, banners |
| `game/src/main.js` | Game loop, states, sound, screenshot staging |
| `main.ts` | Hand-in program |
| `vendor/makefun-game.ts` | Kit library, unchanged |

## License

MIT — see `LICENSE`.
