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

/** The three levels: notes in the tune, the name on the card and the variant sent to /api/done. */
const LEVELS = [
  { notes: 4, name: 'Easy', variant: 'easy' },
  { notes: 5, name: 'Medium', variant: '' },
  { notes: 6, name: 'Hard', variant: 'hard' },
] as const;

const tuneOf = (page: Page, day: number, notes: number) =>
  page.evaluate(
    ([d, n]) => (window as unknown as { BirdsongLogic: { tuneFor(d: number, n: number): number[] } }).BirdsongLogic.tuneFor(d, n),
    [day, notes] as const,
  );

/** On the first screen: chooses a level (Medium is chosen already) and taps Play. */
async function openLevel(page: Page, notes = 5): Promise<void> {
  await expect(page.locator('body')).not.toHaveClass(/booting/);
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'start');
  if (notes !== 5) await page.locator(`#levels .lvl[data-n="${notes}"]`).click();
  await expect(page.locator(`#levels .lvl[data-n="${notes}"]`)).toHaveClass(/\bon\b/);
  await page.locator('#main').click();
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'play');
}

/** Plays a day's tune with real taps: perches a bird on the right wire in each column, then Sing,
 *  and opens the end screen, whose main button goes back to the levels. */
async function playDay(page: Page, day = 1, notes = 5): Promise<void> {
  await expect(page.locator('#board button')).toHaveCount(6 * notes);
  const tune = await tuneOf(page, day, notes);
  for (const [c, wire] of tune.entries()) await page.locator(`#board button[data-c="${c}"][data-w="${wire}"]`).click();
  await page.locator('#main').click();
  await expect(page.locator('#main')).toHaveText(/Hear the flock/, { timeout: 20_000 });
  await page.locator('#main').click();
  // #shared holds only absolutely placed pieces, so it has no box of its own: check the view instead.
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'community');
  await expect(page.locator('#main')).toHaveText('Levels');
}

for (const day of [1, 3]) {
  test(`the prototype self-test passes on day ${day}, every screen and level by real taps`, async ({ page }) => {
    const m: Mock = { username: null, posted: {}, day };
    await mockApi(page, m);
    await page.goto('/index.html#demo=selftest&tut=0');
    await expect(page).toHaveTitle(/^SELFTEST (PASS|FAIL)/, { timeout: 50_000 });
    expect(await page.title()).toBe('SELFTEST PASS');
  });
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
  await openLevel(page);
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
  await openLevel(page);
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
  await openLevel(page);
  await playDay(page);

  await expect(page.locator('#rd-stats')).toBeHidden();
  await expect(page.locator('#rd-share')).toBeHidden();
  await expect(page.locator('#thread')).toHaveText('Did you play by ear or by the dots?');
  expect(await overflowing(page)).toEqual([]);
  await page.screenshot({ path: `${SHOTS}/end-offline-${info.project.name}.png` });
  expect(errors).toEqual([]);
});

/** The end screen as a finished player sees it on reopening the post: no board, the stats, Share. */
async function expectFinishedDay(page: Page, shareLabel: string, notes = 5): Promise<void> {
  await expect(page.locator('body')).not.toHaveClass(/booting/);
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'community');
  await expect(page.locator('#main')).toHaveText('Levels');
  await expect(page.locator('#flock .bird')).toHaveCount(3 * notes);
  await expect(page.locator('#rd-stats')).toHaveText('1,234 played today · you did better than 87% · streak 4');
  await expect(page.locator('#rd-share')).toHaveText(shareLabel);
}

test('logged in: reopening a finished day lands on its end screen, from this browser or the server', async ({ page }, info) => {
  const m: Mock = { username: 'tester', posted: {} };
  const errors = watchErrors(page, false);
  await mockApi(page, m);
  await page.goto('/index.html#tut=0');
  await openLevel(page);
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

for (const lv of LEVELS) {
  test(`logged in: reopening ${lv.name} part played keeps its tries`, async ({ page }) => {
    const m: Mock = { username: 'tester', posted: {} };
    const errors = watchErrors(page, false);
    await mockApi(page, m);
    await page.goto('/index.html#tut=0');
    await openLevel(page, lv.notes);
    const tune = await tuneOf(page, 1, lv.notes);
    // One try with the first note wrong: the others lock, the first is struck out.
    for (const [c, wire] of tune.entries()) {
      const w = c === 0 ? (wire + 1) % 6 : wire;
      await page.locator(`#board button[data-c="${c}"][data-w="${w}"]`).click();
    }
    await page.locator('#main').click();
    await expect(page.locator('#tries')).toHaveText('2/6', { timeout: 20_000 });
    await expect(page.locator('#board .tick')).toHaveCount(lv.notes - 1);

    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator('body')).not.toHaveClass(/booting/);
    await expect(page.locator('#frame')).toHaveAttribute('data-view', 'play');
    await expect(page.locator('#board button')).toHaveCount(6 * lv.notes);
    await expect(page.locator('#tries')).toHaveText('2/6');
    await expect(page.locator('#board .tick')).toHaveCount(lv.notes - 1);
    await expect(page.locator('#board .cross')).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}

for (const lv of LEVELS.filter((l) => l.variant)) {
  test(`logged in: ${lv.name} is its own variant, with its own stats, share line and reopened end screen`, async ({ page }, info) => {
    const m: Mock = { username: 'tester', posted: {} };
    const errors = watchErrors(page, false);
    await mockApi(page, m);
    await page.goto('/index.html#tut=0');
    await openLevel(page, lv.notes);
    await page.screenshot({ path: `${SHOTS}/level-${lv.variant}-play-${info.project.name}.png` });
    await playDay(page, 1, lv.notes);

    expect(m.posted['done']).toEqual([{ day: 1, score: 1, mark: 3, variant: lv.variant }]);
    await expect(page.locator('#rd-stats')).toHaveText('1,234 played today · you did better than 87% · streak 4');
    await expect(page.locator('#flock .bird')).toHaveCount(3 * lv.notes);
    expect(await overflowing(page)).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/level-${lv.variant}-end-${info.project.name}.png` });
    await page.locator('#rd-share').click();
    const sent = m.posted['comment']?.[0] as { text: string };
    expect(sent.text).toMatch(new RegExp(`^Birdsong #1 ${lv.name}: 1/6( [♪×]{${lv.notes}})+$`));

    // Back on the first screen the level says it is done; Medium is still open to play, as its own variant.
    await page.locator('#main').click();
    await expect(page.locator('#frame')).toHaveAttribute('data-view', 'start');
    await expect(page.locator(`#levels .lvl[data-n="${lv.notes}"] .lvl-st`)).toHaveText('Done · 1/6');
    await expect(page.locator('#levels .lvl[data-n="5"] .lvl-st')).toHaveText('');
    await expect(page.locator('#levels .lvl.on')).toHaveAttribute('data-n', String(lv.notes));
    await expect(page.locator('#main')).toHaveText('See result');
    expect(await overflowing(page)).toEqual([]);
    await page.screenshot({ path: `${SHOTS}/level-${lv.variant}-start-${info.project.name}.png` });
    await page.locator('#levels .lvl[data-n="5"]').click();
    await expect(page.locator('#main')).toHaveText('Play');
    await page.locator('#main').click();
    await playDay(page, 1, 5);
    expect(m.posted['done']).toEqual([
      { day: 1, score: 1, mark: 3, variant: lv.variant },
      { day: 1, score: 1, mark: 3 },
    ]);

    // Reopened (from the server's record): the last level played, Medium, on its end screen; then this level's own.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expectFinishedDay(page, 'Already shared today', 5);
    await page.locator('#main').click();
    await page.locator(`#levels .lvl[data-n="${lv.notes}"]`).click();
    await page.locator('#main').click();
    await expectFinishedDay(page, 'Already shared today', lv.notes);
    expect(m.posted['done']).toHaveLength(2);
    expect(errors).toEqual([]);
  });
}

test('no later day is ever reachable: day 1 offers nothing after the end screen', async ({ page }) => {
  const m: Mock = { username: 'tester', posted: {} };
  const errors = watchErrors(page, false);
  await mockApi(page, m);
  await page.goto('/index.html#tut=0');
  await expect(page.locator('body')).not.toHaveClass(/booting/);
  await expect(page.locator('#practice')).toHaveCount(0);
  await openLevel(page);
  await playDay(page, 1);
  await page.locator('#main').click();
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'start');
  await expect(page.locator('#practice')).toHaveCount(0);
  await expect(page.locator('#dayno')).toHaveText('#1');
  expect(errors).toEqual([]);
});

for (const lv of LEVELS) {
  test(`${lv.name}: earlier days play as Practice at that level, never sent to /api/done, never kept over today`, async ({ page }, info) => {
    const m: Mock = { username: 'tester', posted: {}, day: 3 };
    const errors = watchErrors(page, false);
    await mockApi(page, m);
    await page.goto('/index.html#tut=0');
    await openLevel(page, lv.notes);
    await playDay(page, 3, lv.notes);
    const toPractice = async (day: number) => {
      await page.locator('#main').click();
      await expect(page.locator('#frame')).toHaveAttribute('data-view', 'start');
      await expect(page.locator('#dayno')).toHaveText('#3');
      await expect(page.locator('#practice')).toHaveText(`Practice day #${day}`);
      await page.locator('#practice').click();
      await expect(page.locator('#dayno')).toHaveText(`#${day} · Practice`);
      await expect(page.locator('#board button')).toHaveCount(6 * lv.notes);
    };

    await toPractice(2);
    await page.screenshot({ path: `${SHOTS}/practice-${lv.variant || 'medium'}-${info.project.name}.png` });
    await playDay(page, 2, lv.notes);
    // A practice end screen is the prototype's own: today's stats and Share are not laid over it.
    await expect(page.locator('#rd-stats')).toBeHidden();
    await expect(page.locator('#rd-share')).toBeHidden();
    await toPractice(1);
    await playDay(page, 1, lv.notes);
    // Round again from the newest earlier day: never today+1.
    await toPractice(2);

    expect(m.posted['done']).toEqual([{ day: 3, score: 1, mark: 3, ...(lv.variant ? { variant: lv.variant } : {}) }]);
    const kept = await page.evaluate(
      () => (JSON.parse(localStorage.getItem('gotd-prototypes') ?? '{}') as Record<string, { day: number; last: string }>)['today:birdsong'],
    );
    expect(kept).toMatchObject({ day: 3, last: lv.variant });
    await page.reload();
    await expectFinishedDay(page, 'Share as a comment', lv.notes);
    await expect(page.locator('#dayno')).toHaveText('#3');
    expect(errors).toEqual([]);
  });
}
