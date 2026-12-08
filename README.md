# Birdsong for Reddit

A bird sings a tune. Put birds on the wires to sing it back, in six tries or fewer. Three levels (Easy 4 notes, Medium 5, Hard 6), each one tune a day for everyone, posted daily as an interactive Reddit post (Devvit Web 0.15).

- The game: `public/game/` (the prototype, plus its three levels and the shell contract), design notes in `docs/BIRDSONG-NOTES.md`.
- The daily shell it runs in, and how to port another game onto it: `docs/DAILY-SHELL.md`.
- Credits: `docs/CREDITS.md`.

```sh
npm install          # Node 24
npm run gate         # game rules, Vitest, types, lint, build, Playwright (390x512 and 320 wide)
npx devvit upload    # app: birdsong-daily
```
