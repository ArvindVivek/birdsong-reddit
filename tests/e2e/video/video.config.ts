// Everything about Birdsong's promo video: the words, the sounds, the music and the scripted play.
// capture.ts and tools/make-video.mjs are generic (copied from Stud Swap, plus the game-sound log and the airy music);
// another game copies them and rewrites only this file.
//
// The sound is the game's own: every pluck of the bird's tune and every note the player perches is logged as the game
// plays it (gameSound) and placed at that moment, and the music goes silent under them (duck), so the copying is heard.
import type { Helpers, VideoConfig } from './capture.ts';

const DAY = 1;

export const config: VideoConfig = {
  slug: 'birdsong',
  name: 'Birdsong',
  pitch: 'Hear a bird sing. Copy its tune.',
  sub: 'r/birdsong_daily_dev',
  user: 'u/Individual-Job-9355',
  postTitle: "Birdsong #1: copy the bird's tune",
  postUrl: 'https://www.reddit.com/r/birdsong_daily_dev/comments/1yfq6n5',
  gameUrl: '/index.html#tut=0',
  // the game's own demo states: a try scored and the next one half placed; the flock on the end screen
  shotUrl: '/index.html#tut=0&demo=play',
  outroUrl: '/index.html#tut=0&demo=community',
  accent: '#FFB627',
  glow: '255, 182, 39',
  outroLine: 'New puzzle every day on Reddit',
  outroBy: 'Built on Devvit',
  // The first player of the day, as the server really answers: no one else has finished, so no invented numbers.
  // Two tries is mark 3 (L.mark: won in three tries or fewer).
  api: { username: 'Individual-Job-9355', day: DAY, stats: { players: 1, markCounts: { 1: 0, 2: 0, 3: 1 }, scores: { '3:2': 1 }, beatPct: 0, streak: 1 } },
  readySelector: '#levels .lvl',
  soundsFile: 'public/game/sounds.js',
  sfx: {},
  // lag: the tune strip's dots first show 30 to 75 ms after their logged note (the first frame showing each dot, on a 33 ms grid), so the clips wait 40 ms
  gameSound: { gain: 1.6, lag: 0.04 },
  // 'note' is the bird's tune, 'tap' a perched bird, 'wrong' a struck-out note
  duck: { names: ['note', 'tap', 'wrong'], before: 0.35, after: 0.9 },
  sfxCredit:
    "Every sound is the game's own, logged as it played: a pluck from Kenney's Interface Sounds (CC0) moved to each wire's pitch, a wood footstep for a struck note and a dawn chorus for the win. Full table in docs/ASSET-CREDITS.md.",
  music: { bpm: 80, root: 2, seed: 11, mood: 'calm', style: 'airy', level: 0.22 },
  youtube: {
    title: 'Birdsong: a daily listening puzzle on Reddit (Devvit)',
    description:
      "A bird sings a short tune. Copy it by perching a bird on the right wire for each note, in six tries or fewer: wrong notes are struck out after each try. A new bird and tune every day, in three levels.\nPlay it in the post: https://www.reddit.com/r/birdsong_daily_dev/comments/1yfq6n5\nBuilt on Devvit for the Reddit Game of the Day hackathon.",
    tags: ['Birdsong', 'Devvit', 'Reddit', 'music game', 'daily puzzle', 'ear training', 'web game', 'hackathon'],
  },

  async beats(h: Helpers) {
    const tuneOf = (n: number) =>
      h.game.evaluate(
        ([d, k]) => (window as unknown as { BirdsongLogic: { tuneFor(d: number, n: number): number[] } }).BirdsongLogic.tuneFor(d, k),
        [DAY, n] as const,
      );
    const perch = (c: number, w: number) => h.tap(h.inGame(`#board button[data-c="${c}"][data-w="${w}"]`));
    // A wire that is not the note: two wires up, wrapping round the six.
    const miss = (w: number) => (w + 2) % 6;
    const view = (v: string) => h.inGame(`#frame[data-view="${v}"]`).waitFor({ timeout: 20000 });
    const headline = async () => ((await h.inGame('#headline').textContent()) ?? '').trim();
    const medium = await tuneOf(5);
    const hard = await tuneOf(6);
    const BEAT = 300; // ms between the tune's notes (L.BEAT)

    // 1. the title card: the name, the pitch and a large live view of the game
    h.beat('title', 2);
    await h.wait(2900);
    await h.stage('intro', false);
    await h.wait(800);

    // 2. the post slides into the feed and is tapped open
    h.beat('feed', 2.8);
    await h.stage('slideIn');
    await h.wait(1000);
    await h.caption('A new bird sings every day');
    await h.wait(1900);
    await h.tap(h.page.locator('#go'));
    await h.stage('openApp');
    await h.wait(1000);

    // 3. how to play: listen, perch, sing; a real first try with two notes wrong
    h.beat('how', 2.2);
    await h.caption('Pick Medium: five notes');
    await h.wait(600);
    await h.tap(h.inGame('#levels .lvl[data-n="5"]'));
    await h.wait(900);
    await h.tap(h.inGame('#main'));
    await view('play');
    await h.caption('Listen to the bird sing');
    await h.wait(5 * BEAT + 900);
    await h.caption('Perch a bird on each note');
    for (const [c, w] of medium.entries()) {
      await perch(c, c < 3 ? w : miss(w));
      await h.wait(60);
    }
    await h.wait(400);
    await h.caption('Sing to check your copy');
    await h.wait(300);
    await h.tap(h.inGame('#main'));
    await h.wait(5 * BEAT + 1500);
    await h.caption('Crossed notes were wrong');
    await h.wait(2000);

    // 4. the rest of the day: fix the two notes and sing again, to the win
    h.beat('play', 1.6);
    await h.caption('Fix them and sing again');
    for (const c of [3, 4]) {
      await perch(c, medium[c]!);
      await h.wait(250);
    }
    await h.wait(300);
    await h.tap(h.inGame('#main'));
    await view('result');

    // 5. the result, the flock singing it back, and the share as the player's own comment
    h.beat('result', 2);
    await h.caption(`${await headline()}: caught in two tries`);
    await h.wait(3000);
    await h.caption('Then the whole flock sings it');
    await h.tap(h.inGame('#main'));
    await view('community');
    await h.wait(5 * BEAT + 1000);
    h.beat('share', 4.2);
    await h.caption('Share it as a comment');
    await h.wait(600);
    await h.tap(h.inGame('#rd-share'));
    await h.wait(700);
    await h.stage('comments', false);
    await h.wait(3200);
    await h.stage('comments', true);
    await h.wait(1000);

    // 6. a Hard round: the six-note tune and a first try, then a jump cut over the fix to the win
    h.beat('hard', 2.4);
    await h.caption('Want more? Try Hard');
    await h.tap(h.inGame('#main'));
    await view('start');
    await h.wait(400);
    await h.tap(h.inGame('#levels .lvl[data-n="6"]'));
    await h.wait(600);
    await h.tap(h.inGame('#main'));
    await view('play');
    await h.caption('Six notes, same six tries');
    await h.wait(6 * BEAT + 900);
    for (const c of [0, 1, 2]) {
      await perch(c, hard[c]!);
      await h.wait(80);
    }
    // the cut: the rest of a first try (two notes wrong), sung and scored, and the two fixes; the crosses it leaves
    // on the board show the second try for what it is
    const wrong = [3, 5];
    const tryCut = h.cut();
    const place = (c: number, w: number) => h.inGame(`#board button[data-c="${c}"][data-w="${w}"]`).click();
    for (const c of [3, 4, 5]) await place(c, wrong.includes(c) ? miss(hard[c]!) : hard[c]!);
    await h.inGame('#main').click();
    await h.wait(6 * BEAT + 1700);
    for (const c of wrong) await place(c, hard[c]!);
    await h.wait(400);
    tryCut();
    await h.tap(h.inGame('#main'));
    await view('result');
    await h.caption(`${await headline()}, in two tries`);
    await h.wait(2600);

    // 7. the closing card
    h.beat('outro', 2.8);
    await h.caption(null);
    await h.stage('outro', true);
    await h.wait(4400);
  },
};
