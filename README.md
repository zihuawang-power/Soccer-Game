# Moonlight Cup — a tiny soccer game

[![make.fun](https://make.fun/badges/best-soccer-game-20261207-1600/points.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![make.fun](https://make.fun/badges/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![make.fun](https://make.fun/badges/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

An original point-and-click-free soccer game for the [make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600) ($100, 50 places paid).

You are the **Crimson Foxes** (red, attacking right) against the **Azure Owls** (blue, run by the AI). A match lasts 90 seconds on the clock: first to 3 goals wins, or the most goals when time runs out. A pitch, two goals, two teams, a ball, a scoreboard and a clock — and a match that ends, with a full-time screen and a play-again key.

## How to play

- **Move:** WASD or arrow keys — you control the Fox nearest the ball (yellow ring).
- **Shoot:** Space shoots at the Owls' goal; click anywhere to shoot that way.
- **Restart:** R (or Enter on the title / full-time screens).
- **Mute:** M. The whistle, kicks and goal cheer are synthesized in the browser; there are no sound files and no network requests.

Open `game/index.html` in desktop Chrome, or run `node serve.ts` and open http://localhost:8080.

## Files

- `game/index.html`, `game/game.js` — the whole game, one canvas, no libraries.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- `screenshots/` — real renders of the game: kickoff, play, a goal, full time.
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged.
