# Birdsong for Reddit

A bird sings five notes. Put birds on the wires to sing the tune back, in six tries or fewer. One tune a day for everyone, posted daily as an interactive Reddit post (Devvit Web 0.15).

- The game: `public/game/` (the prototype, unchanged but for one line), design notes in `docs/BIRDSONG-NOTES.md`.
- The daily shell it runs in, and how to port another game onto it: `docs/DAILY-SHELL.md`.
- Credits: `docs/CREDITS.md`.

```sh
npm install          # Node 24
npm run gate         # game rules, Vitest, types, lint, build, Playwright (390x512 and 320 wide)
npx devvit upload    # app: birdsong-daily
```
