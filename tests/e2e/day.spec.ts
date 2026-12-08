import { expect, test, type Page, type Route } from '@playwright/test';
import type { DoneResponse, InitResponse, Stats } from '../../src/shared/api';

const SHOTS = 'test-results/shots';

/** A fake server that remembers like the real one: the stored record, today's finish, the comment. */
type Mock = {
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
  beatPct,
  streak,
});

async function mockApi(page: Page, m: Mock): Promise<void> {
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
function watchErrors(page: Page, allowApiFailures: boolean): string[] {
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

/** Plays a day's tune with real taps: perches a bird on the right wire in each column, then Sing.
 *  next is what the end screen's main button offers then: an earlier day to practice, or nothing on day 1. */
async function playDay(page: Page, day = 1, next = 'Back tomorrow'): Promise<void> {
  await expect(page.locator('body')).not.toHaveClass(/booting/);
  await expect(page.locator('#main')).toBeVisible();
  const tune = await page.evaluate((d) => {
    const w = window as unknown as { BirdsongLogic: { tuneFor(d: number): number[] } };
    return w.BirdsongLogic.tuneFor(d);
  }, day);
  for (const [c, wire] of tune.entries()) await page.locator(`#board button[data-c="${c}"][data-w="${wire}"]`).click();
  await page.locator('#main').click();
  await expect(page.locator('#main')).toHaveText(/Hear the flock/, { timeout: 20_000 });
  await page.locator('#main').click();
  // #shared holds only absolutely placed pieces, so it has no box of its own: check the view instead.
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'community');
  await expect(page.locator('#main')).toHaveText(next);
}

/** Every element with text inside #frame fits its own box, the panel it sits in, and the frame. */
async function overflowing(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const frameEl = document.getElementById('frame')!;
    const frame = frameEl.getBoundingClientRect();
    const bad: string[] = [];
    const out = (r: DOMRect, box: DOMRect) => r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1;
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('#frame *'))) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || el.closest('[hidden]') || !el.textContent?.trim()) continue;
      const name = `${el.id || el.tagName}: ${el.textContent.trim().slice(0, 40)}`;
      const clipped = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
      if (clipped && getComputedStyle(el).overflow !== 'visible') bad.push(`clipped ${name}`);
      if (out(r, frame)) bad.push(`outside the frame ${name}`);
      const panel = el.offsetParent;
      if (panel instanceof HTMLElement && panel !== frameEl && panel.closest('#frame') && out(r, panel.getBoundingClientRect()))
        bad.push(`outside its panel ${name}`);
    }
    return bad;
  });
}

test('logged in: a full day ends on the stats line and shares as a comment', async ({ page }, info) => {
  const m: Mock = { username: 'tester', posted: {} };
  const errors = watchErrors(page, false);
  await mockApi(page, m);
  await page.goto('/index.html#tut=0');
  await playDay(page);

  const statsEl = page.locator('#rd-stats');
  await expect(statsEl).toBeVisible();
  await expect(statsEl).toHaveText('1,234 played today · you did better than 87% · streak 4');
  expect(m.posted['done']).toEqual([{ day: 1, score: 1, mark: 3 }]);

  const share = page.locator('#rd-share');
  await expect(share).toHaveText('Share as a comment');
  await expect(page.locator('#rd-stats b')).toBeInViewport();
  expect(await overflowing(page)).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/end-logged-in-${info.project.name}.png` });

  await share.click();
  await expect(share).toHaveText('Shared as a comment');
  await expect(share).toBeDisabled();
  const sent = m.posted['comment']?.[0] as { text: string };
  expect(sent.text).toMatch(/^Birdsong #1: 1\/6( [♪×]{5})+$/);
  expect(errors).toEqual([]);
});

test('logged out: the day still counts locally and asks to log in to keep the streak', async ({ page }, info) => {
  const m: Mock = { username: null, posted: {} };
  const errors = watchErrors(page, false);
  await mockApi(page, m);
  await page.goto('/index.html#tut=0');
  await playDay(page);

  await expect(page.locator('#rd-stats')).toContainText('1,234 played today · you did better than 87%');
  await expect(page.locator('#rd-stats')).not.toContainText('streak 0');
  await expect(page.locator('#rd-login')).toHaveText('Log in to keep your streak');
  await expect(page.locator('#rd-share')).toHaveText('Share as a comment');
  expect(await overflowing(page)).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/end-logged-out-${info.project.name}.png` });
  expect(errors).toEqual([]);
});

test('server down: the game plays from local state and keeps its own end screen', async ({ page }, info) => {
  const m: Mock = { username: null, failApi: true, posted: {} };
  const errors = watchErrors(page, true);
  await mockApi(page, m);
  await page.goto('/index.html#tut=0');
  await playDay(page);

  await expect(page.locator('#rd-stats')).toBeHidden();
  await expect(page.locator('#rd-share')).toBeHidden();
  await expect(page.locator('#thread')).toHaveText('Did you play by ear or by the dots?');
  expect(await overflowing(page)).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/end-offline-${info.project.name}.png` });
  expect(errors).toEqual([]);
});

/** The end screen as a finished player sees it on reopening the post: no board, the stats, Share. */
async function expectFinishedDay(page: Page, shareLabel: string, next = 'Back tomorrow'): Promise<void> {
  await expect(page.locator('body')).not.toHaveClass(/booting/);
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'community');
  await expect(page.locator('#main')).toHaveText(next);
  await expect(page.locator('#rd-stats')).toHaveText('1,234 played today · you did better than 87% · streak 4');
  await expect(page.locator('#rd-share')).toHaveText(shareLabel);
}

test('logged in: reopening a finished day lands on its end screen, from this browser or the server', async ({ page }, info) => {
  const m: Mock = { username: 'tester', posted: {} };
  const errors = watchErrors(page, false);
  await mockApi(page, m);
  await page.goto('/index.html#tut=0');
  await playDay(page);
  await page.locator('#rd-share').click();
  await expect(page.locator('#rd-share')).toHaveText('Shared as a comment');

  await page.reload();
  await expectFinishedDay(page, 'Already shared today');
  expect(await overflowing(page)).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/reopen-finished-${info.project.name}.png` });

  // Another device: nothing in this browser, so the end screen comes from the record on the server.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expectFinishedDay(page, 'Already shared today');
  expect(m.posted['done']).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('logged in: reopening a day part played keeps the tries already sung', async ({ page }) => {
  const m: Mock = { username: 'tester', posted: {} };
  const errors = watchErrors(page, false);
  await mockApi(page, m);
  await page.goto('/index.html#tut=0');
  await expect(page.locator('body')).not.toHaveClass(/booting/);
  const tune = await page.evaluate(() => {
    const w = window as unknown as { BirdsongLogic: { tuneFor(d: number): number[] } };
    return w.BirdsongLogic.tuneFor(1);
  });
  // One try with the first note wrong: four notes lock, the first is struck out.
  for (const [c, wire] of tune.entries()) {
    const w = c === 0 ? (wire + 1) % 6 : wire;
    await page.locator(`#board button[data-c="${c}"][data-w="${w}"]`).click();
  }
  await page.locator('#main').click();
  await expect(page.locator('#tries')).toHaveText('2/6', { timeout: 20_000 });
  await expect(page.locator('#board .tick')).toHaveCount(4);

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('body')).not.toHaveClass(/booting/);
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'play');
  await expect(page.locator('#tries')).toHaveText('2/6');
  await expect(page.locator('#board .tick')).toHaveCount(4);
  await expect(page.locator('#board .cross')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('no later day is ever reachable: day 1 offers nothing after the end screen', async ({ page }) => {
  const m: Mock = { username: 'tester', posted: {} };
  const errors = watchErrors(page, false);
  await mockApi(page, m);
  await page.goto('/index.html#tut=0');
  await playDay(page, 1, 'Back tomorrow');
  await page.locator('#main').click();
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'community');
  await expect(page.locator('#dayno')).toHaveText('#1');
  expect(errors).toEqual([]);
});

test('earlier days play as Practice: never sent to /api/done, never kept over today', async ({ page }, info) => {
  const m: Mock = { username: 'tester', posted: {}, day: 3 };
  const errors = watchErrors(page, false);
  await mockApi(page, m);
  await page.goto('/index.html#tut=0');
  await playDay(page, 3, 'Practice');

  await page.locator('#main').click();
  await expect(page.locator('#dayno')).toHaveText('#2 · Practice');
  await page.screenshot({ path: `${SHOTS}/practice-${info.project.name}.png` });
  await playDay(page, 2, 'Practice');
  // A practice end screen is the prototype's own: today's stats and Share are not laid over it.
  await expect(page.locator('#rd-stats')).toBeHidden();
  await expect(page.locator('#rd-share')).toBeHidden();
  await page.screenshot({ path: `${SHOTS}/practice-end-${info.project.name}.png` });
  await page.locator('#main').click();
  await expect(page.locator('#dayno')).toHaveText('#1 · Practice');
  await playDay(page, 1, 'Practice');
  // Round again from the newest earlier day: never today+1.
  await page.locator('#main').click();
  await expect(page.locator('#dayno')).toHaveText('#2 · Practice');

  expect(m.posted['done']).toEqual([{ day: 3, score: 1, mark: 3 }]);
  const kept = await page.evaluate(() => (JSON.parse(localStorage.getItem('gotd-prototypes') ?? '{}') as Record<string, { day: number }>)['today:birdsong']);
  expect(kept?.day).toBe(3);
  await page.reload();
  await expectFinishedDay(page, 'Share as a comment', 'Practice');
  await expect(page.locator('#dayno')).toHaveText('#3');
  expect(errors).toEqual([]);
});
