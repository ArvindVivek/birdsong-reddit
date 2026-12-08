# Devpost submission: Birdsong

## Name (60 max)

Birdsong: a daily tune to copy

## Pitch (200 max)

A bird sings a tune. Perch birds on the wires to copy it in six tries, at Easy, Medium or Hard, then see how everyone on the subreddit did. A new bird and new tunes every day.

## About (Markdown, 350 words max)

### Inspiration

Daily word puzzles turned a five-minute habit into a shared conversation. We wanted the same feeling with sound instead of letters: something you can play with your ears, where everyone hears the same little song each morning.

### What it does

Each day a different bird sings. Pick a level: Easy is a 4-note tune, Medium 5 and Hard 6, each its own daily puzzle. Place one bird on a wire for each note, higher wires for higher notes, and press Sing. The birds show which notes were right. You get six tries. Then see how many played that level today, how many you beat and your streak, and share your result as a comment in one tap. Earlier days replay as practice. A three-step guide teaches by playing, so nothing needs reading first.

### How we built it

Birdsong is a Devvit Web app. The game is a plain HTML and TypeScript page that runs inside the post. A small Hono server on Devvit stores each player's record and streak in Redis, counts today's results, and posts a new puzzle every day on a schedule. We wrote this server as a reusable "daily shell" so the same backend can run other daily games.

### Challenges we ran into

The post shows the game in a small inline frame, so every screen had to work at 390 by 512 pixels and on narrow phones. Browser storage is wiped with each app version, so progress lives on the server, and the game still plays if the server is down.

### Accomplishments that we're proud of

The first screen tells you what to do in one line, and the guide teaches the rest by doing. Every tune is checked to be solvable with the sound off: in 3 tries or fewer on Easy, 4 to 5 on Hard.

### What we learned

Sound puzzles need visual feedback as much as audio: the line of dots showing the tune going up and down made the game click for new players.

### What's next

More birds, leaderboards for each level, and weekly themes picked by the subreddit.

## Built with

devvit, reddit, typescript, hono, redis, vite, web-audio, playwright, vitest

## Ported?

No, N/A

## Links

- Reddit username: u/Individual-Job-9355
- App page: https://developers.reddit.com/apps/birdsong-daily
- Test subreddit: https://www.reddit.com/r/birdsong_daily_dev
- Demo post (day #1): https://www.reddit.com/r/birdsong_daily_dev/comments/1yfq6n5
- Source: https://github.com/ArvindVivek/birdsong-reddit (public)

**Video demo link:** your YouTube link for `docs/media/demo.mp4` (title and description in `docs/media/YOUTUBE.md`).
- Source: https://github.com/ArvindVivek/birdsong-reddit (public)

**Video demo link:** your YouTube link for `docs/media/demo.mp4` (title and description in `docs/media/YOUTUBE.md`).

## Images

`docs/media/thumbnail.png`, `docs/media/gallery-1.png`, `docs/media/gallery-2.png`, `docs/media/gallery-3.png` (1500x1000, regenerate with `npm run media`).
