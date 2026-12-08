# Birdsong (Reddit Game of the Day 2026)

Devvit Web 0.15.6 app `birdsong-daily`. The prototype game runs unchanged inside the daily shell; read `docs/DAILY-SHELL.md` first.

## Gate

`npm run gate`: game rules (`node tests/game/birdsong.test.cjs`), Vitest (server + stats line), `tsc --build`, ESLint, `vite build`, Playwright (`tests/e2e`, 390x512 and 320 wide, /api mocked). Screenshots land in `test-results/shots/`.

The `fit` project (`tests/e2e/fit.spec.ts`) runs every screen at 13 window sizes (phones, landscape, Reddit's 552x512 inline and 717x640 popup, tablet, desktop) at DPR 1-3 and measures the text itself: each text fits its element, each text Range sits inside its painted box, no sideways page scroll, every control on screen. The `sheet` project then writes `test-results/fit/sheet-1.png` (phones) and `sheet-2.png` (wider): look at them after any layout change. Fix a misfit at its cause (a shorter label, a smaller size), never with `overflow: hidden`.

## Rules

- Never `devvit publish`. Install only on the private test subreddit. Never touch r/UkiyoDuels or r/ukiyo_duels_dev.
- `public/game/*` is the prototype: change it only for the shell contract (the `share` and `variant` fields in the done report, and keeping today's games under `today:birdsong` as `{ day, games: { [level id]: game }, last }` so a reopened post restores each level), plus the three levels (Easy 4 notes `easy`, Medium 5 `''` unchanged, Hard 6 `hard`; `L.LEVELS` in `logic.js`).
- Medium must stay the day it always was: the game test checks `tuneFor(d, 5)` against the plain `tuneFor(d)`.
- No made-up crowd numbers anywhere: the result bars come from the shell's real stats (`window.BirdsongHost`, set in `src/client/game/game.ts`; `Stats.scores` keyed "mark:score").
- A reopened finished day must land on its end screen, never replay (see "Reopening a post" in `docs/DAILY-SHELL.md`).
- Technical errors go to the console; with /api down the game plays from local state.

## Gotchas (with causes)

- The repo is `"type": "module"`, so `require('public/game/logic.js')` loads it as an ES module and `module.exports` is lost. The game test runs it with `vm` instead.
- `#shared` has no box of its own (its pieces are absolutely placed), so Playwright's `toBeVisible` on it is always false; check `#frame[data-view]`.
- Core reads `location.hash` once and reloads on `hashchange`: the bridge uses `history.replaceState`, never `location.hash =`.
- localStorage is wiped on each app version, so the record lives in Redis (`POST /api/store`).
- An agent's shell cwd may be another repo, so a relative path in a script writes there. Run scripts with `npm --prefix <repo>` and build paths from `import.meta.url`.
- Each game has its own e2e port (Birdsong 4331) with `reuseExistingServer: false`: a shared port once served another game's page to these tests.
- Playwright empties `test-results/` at the start of each run.
- The first `devvit upload` of a new app stops at a "Please open Reddit to continue" link that the owner must open in a browser.
- `npm run media` writes the Devpost images to `docs/media/` (1500x1000).
- The shell keeps `body.booting` (frame hidden) until init returns, so the in-page selftest waits for it first: an audit run while hidden fails with "no goal line in view".
- Fredoka's content box is 1.15em, so a `line-height: 1` line spills its box (the fit check caught the 40px stat count). Use 1.2 or more.
- The window around the scaled frame is drawn by `body` in `birdsong.css`: its band stops use `--H` (half the frame's height on screen) and the hill heights at the frame's edges. If you move the hills in `index.html`, update those numbers and the frame's 2px edge columns too, or the bands step and a light hairline shows at fractional scales.
- Never `pkill -f tests/e2e/serve.mjs`: every game repo has that path, so it kills other agents' servers. Free port 4331 by PID (`lsof -ti tcp:4331`).
- Client CSS imports need `"types": ["vite/client"]` in `tools/tsconfig.client.json`.

## Promo video

`npm run video` (build, `video:capture`, `video:make`) writes `docs/media/demo.mp4`, `YOUTUBE.md` and `CREDITS.md`; the pipeline is Stud Swap's (see its CLAUDE.md), port 4351. Birdsong's own additions: `gameSound` wraps the game's `Core.sound.play`/`stop` so every note the bird sings and the player taps is logged and placed from the game's own clips (cut where the game hushed them), `duck` silences the music around those, and `music.style: 'airy'` is the soft pentatonic score. `gameSound.lag` (40 ms) delays the clips to match the screen: the tune strip's dots first show 30 to 75 ms after the logged note. `shotUrl`/`outroUrl` give the title and closing cards a `#demo=` moment of play. Capture time swings with machine load (67 to 104 s for one script at load 25 to 40): check the duration and trim waits.
