import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

// Captures Birdsong in Reddit's inline frame (390x512) with /api mocked, then lays each shot on the
// game's own sky as a 1500x1000 Devpost image. Run with `npm run media`; look at the results.
// Paths from this file, never the working directory (which may be another repo).
const OUT = fileURLToPath(new URL('../../docs/media', import.meta.url));
// Playwright empties test-results at the start of a run, so the raw frames live under dist/ (ignored).
const RAW = fileURLToPath(new URL('../../dist/media-raw', import.meta.url));

async function mock(page: Page): Promise<void> {
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/', '');
    const json = (d: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
    if (path === 'init') return json({ day: 1, username: 'birdwatcher', record: {}, stats: null, commented: false });
    if (path === 'done')
      // The first player of the day, as the server really answers: no invented crowd.
      return json({ stats: { players: 1, markCounts: { 1: 0, 2: 0, 3: 1 }, scores: { '3:2': 1 }, beatPct: 0, streak: 1 } });
    return json({ ok: true });
  });
}

async function open(page: Page, hash: string): Promise<number[]> {
  await page.setViewportSize({ width: 390, height: 512 });
  await mock(page);
  await page.goto(`/index.html${hash}`);
  await expect(page.locator('body')).not.toHaveClass(/booting/);
  return page.evaluate(() => (window as unknown as { BirdsongLogic: { tuneFor(d: number): number[] } }).BirdsongLogic.tuneFor(1));
}

const perch = (page: Page, c: number, w: number) => page.locator(`#board button[data-c="${c}"][data-w="${w}"]`).click();

async function compose(page: Page, shot: string, out: string, title: string, line: string): Promise<void> {
  await page.setViewportSize({ width: 1500, height: 1000 });
  await page.goto('/assets/fonts/fredoka/ofl.txt'); // a script-free page on the same origin, so the face loads
  await page.setContent(`<!doctype html><html><head>
<link rel="stylesheet" href="/assets/fonts/fredoka/fredoka-wdth-wght.css">
<style>
  html, body { margin: 0; width: 1500px; height: 1000px; overflow: hidden; }
  body { background: linear-gradient(160deg, #D9CCF2 0%, #C6B4E4 45%, #FFD9BF 100%); font-family: Fredoka, sans-serif;
         color: #2A1840; display: flex; align-items: center; justify-content: center; gap: 96px; }
  .words { width: 600px; }
  h1 { font-size: 92px; font-weight: 600; margin: 0 0 20px; line-height: 1; }
  p { font-size: 42px; font-weight: 500; margin: 0; line-height: 1.25; text-wrap: pretty; }
  .tag { display: inline-block; margin-top: 36px; padding: 12px 26px; border-radius: 999px; background: #FFB627;
         font-size: 30px; font-weight: 600; }
  .phone { width: 585px; height: 768px; border-radius: 36px; overflow: hidden; background: #2A1840; padding: 14px;
           box-shadow: 0 30px 70px rgba(42, 24, 64, 0.35); }
  .phone img { width: 585px; height: 768px; border-radius: 24px; display: block; }
</style></head><body>
  <div class="words"><h1>${title}</h1><p>${line}</p><span class="tag">A new tune every day on Reddit</span></div>
  <div class="phone"><img src="data:image/png;base64,${readFileSync(`${RAW}/${shot}`).toString('base64')}"></div>
</body></html>`);
  await page.waitForFunction(() => {
    const img = document.querySelector('img');
    return !!img && img.complete && img.naturalWidth > 0 && document.fonts.status === 'loaded';
  });
  await page.screenshot({ path: `${OUT}/${out}` });
}

test.use({ deviceScaleFactor: 3 });

test('capture and compose', async ({ page: framePage, browser }) => {
  let page = framePage;
  mkdirSync(OUT, { recursive: true });

  // 1. The first screen a new player sees, before any tap.
  await open(page, '');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${RAW}/first.png` });

  // 2. A returning player's first screen: today's three levels, Medium picked, before any tap.
  const tune = await open(page, '#tut=0');
  await expect(page.locator('#levels .lvl')).toHaveCount(3);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${RAW}/start.png` });

  // 3. Mid-game at Medium: one try sung (two notes wrong), then the next try placed.
  await page.locator('#main').click();
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'play');
  for (const [c, w] of tune.entries()) await perch(page, c, c < 3 ? w : (w + 1) % 3);
  await page.locator('#main').click();
  await page.waitForTimeout(7000);
  for (const [c, w] of tune.slice(0, 3).entries()) await perch(page, c, w);
  // The second try fully placed, the sun lit to sing it: the thumbnail's moment of play.
  await perch(page, 3, tune[3]!);
  await perch(page, 4, [0, 1, 2, 3, 4, 5].find((w) => w !== tune[4] && w !== (tune[4]! + 1) % 3)!);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${RAW}/play.png` });

  // 4. The end screen with today's community numbers and the share button.
  await open(page, '#tut=0');
  await page.locator('#main').click();
  await expect(page.locator('#frame')).toHaveAttribute('data-view', 'play');
  for (const [c, w] of tune.entries()) await perch(page, c, w);
  await page.locator('#main').click();
  await expect(page.locator('#main')).toHaveText(/Hear the flock/, { timeout: 20_000 });
  await page.locator('#main').click();
  await expect(page.locator('#rd-stats')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${RAW}/end.png` });

  // The frames are taken at 3x for crispness; the layouts are exactly 1500x1000 at 1x.
  const flat = await (await browser.newContext({ deviceScaleFactor: 1, baseURL: test.info().project.use.baseURL })).newPage();
  page = flat;
  await compose(page, 'play.png', 'thumbnail.png', 'Birdsong', 'Hear a bird sing, then copy its tune. Perch a bird for each note; six tries.');
  await compose(page, 'first.png', 'gallery-1.png', 'Learn by playing', 'A three-step guide plays the tune and shows where the birds go. Nothing to read first.');
  await compose(page, 'start.png', 'gallery-2.png', 'Three levels', 'Easy has 4 notes, Medium has 5 and Hard has 6. A new bird sings every day.');
  await compose(page, 'end.png', 'gallery-3.png', 'Play together', 'See how everyone did today, keep your streak, and share your result as a comment.');
});
