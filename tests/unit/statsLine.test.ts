import { describe, expect, it } from 'vitest';
import { statsLine } from '../../src/client/game/game';
import type { Stats } from '../../src/shared/api';

const s = (players: number, beatPct: number, streak: number): Stats => ({
  players,
  markCounts: { 1: 0, 2: 0, 3: players },
  beatPct,
  streak,
});
const joined = (l: { lead: string; rest: string }) => (l.lead ? `${l.lead} ${l.rest}` : l.rest);

describe('the end-screen stats line', () => {
  it('reads players, the share beaten and the streak, with the count split out to draw large', () => {
    const l = statsLine(s(1234, 87, 4), true);
    expect(l).toEqual({ lead: '1,234', rest: 'played today · you did better than 87% · streak 4' });
  });
  it('leaves the streak out when logged out (the login note stands in for it)', () => {
    expect(joined(statsLine(s(12, 50, 0), false))).toBe('12 played today · you did better than 50%');
  });
  it('says so when the player is the first to finish', () => {
    expect(joined(statsLine(s(1, 100, 1), true))).toBe('You are the first to finish today · streak 1');
  });
  it('a logged-out first finisher (not counted, so 0 players) still reads as the first', () => {
    expect(joined(statsLine(s(0, 100, 0), false))).toBe('You are the first to finish today');
  });
});
