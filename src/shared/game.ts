// The one game-specific file the server reads. Porting another prototype swaps this file
// (and src/client/game/*, public/game/*, src/client/index.html). See docs/DAILY-SHELL.md.

export type GameConfig = {
  /** Short id, used in Redis keys and the localStorage-free record. */
  slug: string;
  /** The name players see. */
  name: string;
  /** True when a smaller score is the better day (Birdsong's score is the tries it took). */
  lowerScoreIsBetter: boolean;
  /** The largest score a day can report. Scores outside 0..maxScore are refused. */
  maxScore: number;
  /** The daily post's title. */
  postTitle(day: number): string;
  /** The text Reddit shows where the app cannot run. */
  textFallback(day: number): string;
};

export const GAME: GameConfig = {
  slug: 'birdsong',
  name: 'Birdsong',
  lowerScoreIsBetter: true,
  maxScore: 6,
  postTitle: (day) => `Birdsong #${day}: copy today's tune`,
  textFallback: (day) =>
    `Birdsong #${day}. A bird sings five notes; put birds on the wires to sing it back in six tries or fewer. Open this post in the Reddit app or on reddit.com to play.`,
};
