import { expect, type Page, type Route } from '@playwright/test';
import type { DoneResponse, InitResponse, Stats } from '../../src/shared/api';

export const SHOTS = 'test-results/shots';

/** Every window the post can be seen in: phones upright and on their side, Reddit's inline post on
 *  desktop (552x512), its popup (717x640), a tablet and desktop browsers. The fit matrix (fit.spec.ts)
 *  cycles DPR 1, 2, 3 across them, so each pixel density meets small, tall and wide windows. */
export const SIZES: Array<[number, number]> = [
  [320, 480], [360, 640], [375, 667], [390, 512], [390, 844], [414, 896], [430, 932],
  [844, 390], [552, 512], [717, 640], [768, 1024], [1280, 800], [1920, 1080],
];
/** Where the fit matrix saves its screens, and the contact sheet (sheet.spec.ts) is made from them. */
export const FIT_DIR = 'test-results/fit';

/** A fake server that remembers like the real one: the stored record, today's finish, the comment. */
export type Mock = {
  username: string | null;
  failApi?: boolean;
  posted: Record<string, unknown[]>;
  record?: Record<string, unknown>;
  finished?: boolean;
  commented?: boolean;
  /** Today's puzzle number (default 1). */
  day?: number;
};

const stats = (players: number, beatPct: number, streak: number): Stats => ({
  players,
  markCounts: { 1: 0, 2: players - 1, 3: 1 },
  scores: players > 1 ? { '3:2': 1, '2:4': players - 1 } : { '3:2': 1 },
  beatPct,
  streak,
});

export async function mockApi(page: Page, m: Mock): Promise<void> {
  await page.route('**/api/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/', '');
    const body: unknown = route.request().postDataJSON() as unknown;
    (m.posted[path] ??= []).push(body);
    if (m.failApi) return route.fulfill({ status: 503, body: '' });
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    const dayStats = stats(1234, 87, m.username ? 4 : 0);
    if (path === 'init') {
      const loggedIn = !!m.username;
      const init: InitResponse = {
        day: m.day ?? 1,
        username: m.username,
        record: loggedIn ? (m.record ?? {}) : {},
        stats: loggedIn && m.finished ? dayStats : null,
        commented: loggedIn && !!m.commented,
      };
      return json(init);
    }
    if (path === 'stats') return json({ stats: dayStats });
    if (path === 'done') {
      if (m.username) m.finished = true;
      const done: DoneResponse = { stats: dayStats };
      return json(done);
    }
    if (path === 'store') {
      if (m.username) m.record = (body as { record: Record<string, unknown> }).record;
      return json({ ok: true });
    }
    if (path === 'comment') {
      m.commented = true;
      return json({ ok: true });
    }
    return json({}, 404);
  });
}

/** Watches for console errors and failed page errors; the mock's own 503s are expected when failApi. */
export function watchErrors(page: Page, allowApiFailures: boolean): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const t = msg.text();
    if (allowApiFailures && (/status of 503/.test(t) || /^shell:/.test(t))) return;
    errors.push(t);
  });
  return errors;
}

/** The three levels: notes in the tune, the name on the card and the variant sent to /api/done. */
export const LEVELS = [
  { notes: 4, name: 'Easy', variant: 'easy' },
  { notes: 5, name: 'Medium', variant: '' },
  { notes: 6, name: 'Hard', variant: 'hard' },
] as const;

export const tuneOf = (page: Page, day: number, notes: number) =>
  page.evaluate(
    ([d, n]) => (window as unknown as { BirdsongLogic: { tuneFor(d: number, n: number): number[] } }).BirdsongLogic.tuneFor(d, n),
    [day, notes] as const,
  );

/** On the first screen: chooses a level (unless it is chosen already: Medium at first, then the last one played) and taps Play. */
export async function openLevel(page: Page, notes = 5): Promise<void> {
  await expect(page.locator('body')).not.toHaveClass(/booting/);
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'start');
  const card = page.locator(`#levels .lvl[data-n="${notes}"]`);
  if (!/\bon\b/.test((await card.getAttribute('class')) ?? '')) await card.click();
  await expect(card).toHaveClass(/\bon\b/);
  await page.locator('#main').click();
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'play');
}

/** Perches a bird on the right wire in each column and sings; leaves the page on the result screen. */
export async function singDay(page: Page, day = 1, notes = 5): Promise<void> {
  await expect(page.locator('#board button')).toHaveCount(6 * notes);
  const tune = await tuneOf(page, day, notes);
  for (const [c, wire] of tune.entries()) await page.locator(`#board button[data-c="${c}"][data-w="${wire}"]`).click();
  await page.locator('#main').click();
  await expect(page.locator('#main')).toHaveText(/Hear the flock/, { timeout: 20_000 });
}

/** Plays a day's tune with real taps, then opens the end screen, whose main button goes back to the levels. */
export async function playDay(page: Page, day = 1, notes = 5): Promise<void> {
  await singDay(page, day, notes);
  await page.locator('#main').click();
  // #shared holds only absolutely placed pieces, so it has no box of its own: check the view instead.
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'community');
  await expect(page.locator('#main')).toHaveText('Levels');
}
