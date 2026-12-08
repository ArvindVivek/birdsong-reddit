// Birdsong's adapter to the daily shell: the scripts to load after Core, and the small Reddit
// touches drawn into the game's own end screen. Swap this file (and game.css) to port another game.
//
// Birdsong's end screen is the shared view (#shared): the flock on the wires, a cream panel with
// a line about the flock, the gold Hear again and Next day, and a cream thread line at the foot.
// Once today's finish arrives with community stats, two pieces are laid over that view, in the same
// slots and the same paper and ink:
//   #rd-stats  over the flock line: "{players} played today · you did better than {beatPct}% · streak {n}"
//   #rd-share  over the thread line:  "Share as a comment" (posts the game's own share line)
// With no stats (the server could not be reached) nothing is laid over and the prototype's screen stands.
import type { Stats } from '../../shared/api';
import type { CommentOutcome, CoreApi, Finish, Shell } from '../shell/types';
import './game.css';

/** Loaded in this order after /core/core.js. */
export const GAME_SCRIPTS = ['/game/sounds.js', '/game/logic.js', '/game/art.js', '/game/ui.js'];

const SHARE_LABEL = 'Share as a comment';
const OUTCOME_LABEL: Record<CommentOutcome, string> = {
  ok: 'Shared as a comment',
  already: 'Already shared today',
  login: SHARE_LABEL,
  error: 'Could not share. Tap to try again',
};

const count = (n: number) => n.toLocaleString('en-US');

/** Fewer players than this and a head count, a percent or bars would only show how few there are. */
export const FIRST_PLAYERS = 3;
const FIRST_LINE = "You're one of the first to play today";

/** What ui.js reads from window.BirdsongHost: the real stats of today's finish at a level (variant), or null
 *  when there are none (not finished, an earlier day, or the server could not be reached). */
export type BirdsongHost = { stats(variant: string): Stats | null; first: number };
export type BirdsongUI = { stats(): void };
declare global {
  interface Window {
    BirdsongHost?: BirdsongHost;
    BirdsongUI?: BirdsongUI;
  }
}

/** The stats line split so its leading number can be drawn large: lead + ' ' + rest is the line. */
export function statsLine(stats: Stats, loggedIn: boolean): { lead: string; rest: string } {
  const parts: string[] = [];
  if (stats.players < FIRST_PLAYERS) parts.push(FIRST_LINE);
  else {
    parts.push(`${count(stats.players)} played today`, `you did better than ${stats.beatPct}%`);
  }
  if (loggedIn) parts.push(`streak ${count(stats.streak)}`);
  const text = parts.join(' · ');
  const m = /^(\d[\d,]*) (.*)$/.exec(text);
  return m ? { lead: m[1] ?? '', rest: m[2] ?? '' } : { lead: '', rest: text };
}

export function mountGame(shell: Shell, core: CoreApi): void {
  const shared = document.getElementById('shared');
  if (!shared) return;
  const loggedIn = shell.username !== null;
  // The logged-out panel carries a third line (the login note); on the 320 layout the large number
  // leaves too little room for it, so there the number stays in the sentence.
  const bigLead = loggedIn || core.opts.w > 320;

  const panel = document.createElement('div');
  panel.id = 'rd-stats';
  panel.hidden = true;
  const lead = document.createElement('b');
  const rest = document.createElement('span');
  const words = document.createElement('p');
  words.append(rest);
  panel.append(lead, ' ', words);
  if (!loggedIn) {
    const login = document.createElement('button');
    login.type = 'button';
    login.id = 'rd-login';
    login.textContent = 'Log in to keep your streak';
    login.addEventListener('click', () => shell.promptLogin());
    words.append(login);
  }

  const share = document.createElement('button');
  share.type = 'button';
  share.id = 'rd-share';
  share.hidden = true;
  share.textContent = SHARE_LABEL;

  shared.append(panel, share);

  const settle = (outcome: CommentOutcome) => {
    share.textContent = OUTCOME_LABEL[outcome];
    share.disabled = outcome === 'ok' || outcome === 'already';
  };
  // A reopened post: today's result was already shared, so the key says so instead of offering it again.
  if (shell.init?.commented) settle('already');

  // Each level (variant) is its own finish with its own stats and share line; the end screen shows
  // the level that is open.
  type Shown = { lead: string; rest: string; split: boolean; share: string | null };
  const finishes = new Map<string, Shown>();
  let variant = '';
  const current = () => finishes.get(variant);

  share.addEventListener('click', () => {
    const text = current()?.share;
    if (!text || share.disabled) return;
    if (!loggedIn) {
      shell.promptLogin();
      return;
    }
    share.disabled = true;
    share.textContent = 'Sharing...';
    void shell.shareAsComment(text).then((outcome) => {
      if (outcome === 'login') shell.promptLogin();
      settle(outcome);
    });
  });

  // The pieces belong to today's end screen only: an earlier day played as practice keeps the
  // prototype's own screen.
  let onToday = true;
  const sync = () => {
    const f = current();
    if (f) {
      lead.textContent = f.split ? f.lead : '';
      lead.hidden = !f.split;
      rest.textContent = f.split || !f.lead ? f.rest : `${f.lead} ${f.rest}`;
    }
    panel.hidden = !f || !onToday;
    share.hidden = !f || !f.share || !onToday;
  };
  shell.onDay((_day, isToday, v) => {
    onToday = isToday;
    variant = v;
    sync();
  });

  // The page's own result bars read the same stats, per level, for today only.
  const stats = new Map<string, Stats>();
  window.BirdsongHost = { stats: (v) => (onToday ? stats.get(v) ?? null : null), first: FIRST_PLAYERS };
  shell.onDay(() => window.BirdsongUI?.stats());

  shell.onFinish((f: Finish) => {
    if (!f.stats) return;
    stats.set(f.variant, f.stats);
    window.BirdsongUI?.stats();
    const line = statsLine(f.stats, loggedIn);
    finishes.set(f.variant, { ...line, split: bigLead && line.lead !== '', share: f.share ?? finishes.get(f.variant)?.share ?? null });
    sync();
  });
}
