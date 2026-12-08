import { describe, expect, it } from 'vitest';
import { FIRST_PLAYERS, statsLine } from '../../src/client/game/game';
import type { Stats } from '../../src/shared/api';

const s = (players: number, beatPct: number, streak: number): Stats => ({
  players,
  markCounts: { 1: 0, 2: 0, 3: players },
  scores: { '3:2': players },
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
  it('gives no head count or percent while too few have played to mean anything', () => {
    for (let n = 0; n < FIRST_PLAYERS; n++) {
      expect(joined(statsLine(s(n, 100, 1), true))).toBe("You're one of the first to play today · streak 1");
      expect(joined(statsLine(s(n, 100, 0), false))).toBe("You're one of the first to play today");
    }
    expect(joined(statsLine(s(FIRST_PLAYERS, 50, 1), true))).toBe(`${FIRST_PLAYERS} played today · you did better than 50% · streak 1`);
  });
});
