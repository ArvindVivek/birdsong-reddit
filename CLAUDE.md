# Birdsong (Reddit Game of the Day 2026)

Devvit Web 0.15.6 app `birdsong-daily`. The prototype game runs unchanged inside the daily shell; read `docs/DAILY-SHELL.md` first.

## Gate

`npm run gate`: game rules (`node tests/game/birdsong.test.cjs`), Vitest (server + stats line), `tsc --build`, ESLint, `vite build`, Playwright (`tests/e2e`, 390x512 and 320 wide, /api mocked). Screenshots land in `test-results/shots/`.

## Rules

- Never `devvit publish`. Install only on the private test subreddit. Never touch r/UkiyoDuels or r/ukiyo_duels_dev.
- `public/game/*` is the prototype: change it only for the shell contract (the `share` field in the done report, and keeping today's state under `today:birdsong` so a reopened post restores it).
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
- Client CSS imports need `"types": ["vite/client"]` in `tools/tsconfig.client.json`.
