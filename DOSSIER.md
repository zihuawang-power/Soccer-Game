# Moonlight Cup — dossier

- **Game:** Moonlight Cup, an original soccer game. Crimson Foxes (red, player) vs Azure Owls (blue, AI). 90-second match, first to 3 goals wins, full-time screen with play again.
- **Tech:** one HTML canvas, vanilla JavaScript, no libraries, no network requests, no copied assets. Synthesized WebAudio whistle/kick/cheer.
- **Controls:** WASD / arrow keys to move, Space to shoot at goal, click to shoot toward the click, R to restart, M to mute.
- **Entry:** `main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- **Screenshots:** 4 real renders — `1-start.png` (title/kickoff), `2-play.png` (ball in play), `3-goal.png` (goal moment), `4-end.png` (full-time screen).
