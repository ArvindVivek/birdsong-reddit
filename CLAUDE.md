# Birdsong (Reddit Game of the Day 2026)

Devvit Web 0.15.6 app `birdsong-daily`. The prototype game runs unchanged inside the daily shell; read `docs/DAILY-SHELL.md` first.

## Gate

`npm run gate`: game rules (`node tests/game/birdsong.test.cjs`), Vitest (server + stats line), `tsc --build`, ESLint, `vite build`, Playwright (`tests/e2e`, 390x512 and 320 wide, /api mocked). Screenshots land in `test-results/shots/`.

## Rules

- Never `devvit publish`. Install only on the private test subreddit. Never touch r/UkiyoDuels or r/ukiyo_duels_dev.
- `public/game/*` is the prototype: change it only for the shell contract (the `share` field in the done report).
- Technical errors go to the console; with /api down the game plays from local state.

## Gotchas (with causes)

- The repo is `"type": "module"`, so `require('public/game/logic.js')` loads it as an ES module and `module.exports` is lost. The game test runs it with `vm` instead.
- `#shared` has no box of its own (its pieces are absolutely placed), so Playwright's `toBeVisible` on it is always false; check `#frame[data-view]`.
- Core reads `location.hash` once and reloads on `hashchange`: the bridge uses `history.replaceState`, never `location.hash =`.
- localStorage is wiped on each app version, so the record lives in Redis (`POST /api/store`).
- Client CSS imports need `"types": ["vite/client"]` in `tools/tsconfig.client.json`.
