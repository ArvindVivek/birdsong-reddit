# Devpost submission: Birdsong

Copy each field into the Devpost form as is.

## Project overview

**Project name** (60 characters max)

Birdsong: a daily tune to copy

**Elevator pitch** (200 characters max)

A daily music puzzle on Reddit where a bird sings a short tune and you copy it by placing birds on wires, with higher wires for higher notes. You get six tries, and there's a new tune every day.

## Project details

**About the project**

```markdown
### Inspiration

Daily word puzzles turned a five-minute habit into something people talk about together, and I kept wondering what that would feel like with sound instead of letters, where everyone on the subreddit hears the same little song each morning. Birds on wires at dawn felt right, since a row of wires already looks like a music staff.

### What it does

Each day a different engraved songbird sings a short tune, and you perch one bird on a wire for each note, with higher wires ringing higher notes, then tap the sun to sing it back. Every right note gets a tick and stays locked in place, while a wrong one leaves a cross on that wire in that column for the rest of the day, so each try narrows things down.

- You pick a level on the first screen: Easy is a 4-note tune, Medium has 5 notes and Hard has 6, and each level is its own daily puzzle.
- You get six tries, and Hear again replays the day's tune whenever you want it.
- A row of dots above the wires shows whether each note steps up, down or stays level, so you can play with the sound off.
- When you finish, the result card shows how many real players at your level needed each number of tries, plus your streak and a button that shares your result as a comment (under three players it just says "You're one of the first to play today").

Earlier days replay as practice, and a three-step guide teaches the game by having you play a tiny tune, so nothing needs to be read first.

### How I built it

Birdsong is a Devvit Web app. The game itself is a plain HTML and TypeScript page that runs inline in the post, and a small Hono server on Devvit keeps each player's record and streak in Redis, with result tallies keyed per day and per level. Results are counted once per player, day and level, so a second finish never skews the stats, and a scheduler makes one new post just after midnight Pacific every day.

I wrote that server as a reusable "daily shell", and since the game never talks to the server directly (the shell hands it the day and listens for the finish), Stud Swap, Stopgap and Clackworks now run on the same backend with a thin adapter each.

Every tune comes from a seeded generator, and a tune is only used if a solver that can't hear anything finishes it from the dots and the marks alone within the level's par range, which is 1 to 3 tries on Easy and 4 to 5 on Hard.

### Challenges I ran into

Honestly the hardest part was the frame, because the post shows the game in a 390 by 512 window and it also has to work on narrow phones, so I ended up writing a fit test that opens every screen at 13 window sizes and three pixel densities and checks that each piece of text actually sits inside its box. It also turned out that browser storage is wiped with each app version, so progress lives on the server, while the game still plays locally if the server is down.

### Accomplishments I'm proud of

I'm proud that the first screen tells you what to do in one line and the guide handles the rest by doing. I'm also happy that the game is fair to someone playing on mute, since the tests prove that every wrong try strikes a wire in each open column, so for Medium's 7776 possible tunes the sixth try is always forced and right.

### What I learned

Sound puzzles need visual feedback as much as audio, and the line of dots showing the tune going up and down was what made the game click for new players. Using one recorded pluck pitched to exact notes on a five-note scale also sounded far better than the generated tones I started with.

### What's next

The first thing I'd add is a leaderboard for each level, since the server already ranks every finish by mark and tries. Showing the day's fastest players would give regulars a reason to try Hard, and it fits the daily format because everyone is working on the exact same tune.

After that I'd like more birds and weekly themes chosen by the subreddit, such as a week of only high tunes or only tunes that start low. Letting the community vote on the theme would give the daily thread something people help shape, and since a theme is just another filter on the seeded generator, each week would still pass the par check before it goes out.
```

**Built with**

devvit, reddit, typescript, hono, redis, vite, web-audio, playwright, vitest

**"Try it out" links**

- Demo post (day #1): https://www.reddit.com/r/birdsong_daily_dev/comments/1yfq6n5
- App page: https://developers.reddit.com/apps/birdsong-daily
- Source: https://github.com/ArvindVivek/birdsong-reddit (public)

**Video demo link:** your YouTube link for `docs/media/demo.mp4` (title and description in `docs/media/YOUTUBE.md`).

## Additional info

- Reddit username: u/Individual-Job-9355
- developers.reddit.com app page: https://developers.reddit.com/apps/birdsong-daily
- Link to test post: https://www.reddit.com/r/birdsong_daily_dev/comments/1yfq6n5 (test subreddit: https://www.reddit.com/r/birdsong_daily_dev)
- Is this submission a ported game? No
- Link to the original game: N/A

## Media

`docs/media/thumbnail.png`, `docs/media/gallery-1.png`, `docs/media/gallery-2.png`, `docs/media/gallery-3.png` (1500x1000, regenerate with `npm run media`).
