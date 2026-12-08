import { expect, test, type Page } from '@playwright/test';
import { FIT_DIR, type Mock, SIZES, mockApi, openLevel, playDay, singDay, watchErrors } from './helpers';

/** What does not fit, on the screen as it is now. Text is measured, not just boxes: each element's text
 *  must fit inside it (scroll size within client size), each text run's Range must sit inside the nearest
 *  ancestor with a background or a border (the pill, card or button the eye reads it against), the page must
 *  not scroll sideways, and every control must be inside the window. */
async function misfits(page: Page, label: string): Promise<string[]> {
  // Let fly-ins, count-ups and the sun's rise finish: a moving box is measured mid-flight otherwise.
  await page.waitForTimeout(1200);
  return page.evaluate((label) => {
    const bad: string[] = [];
    const de = document.documentElement;
    const vw = de.clientWidth, vh = de.clientHeight;
    if (de.scrollWidth > vw + 1) bad.push(`${label}: the page scrolls sideways (${de.scrollWidth} > ${vw})`);
    const name = (el: Element) => {
      const cls = typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : '';
      return `${el.id ? '#' + el.id : el.tagName.toLowerCase() + cls} "${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 32)}"`;
    };
    const shown = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const painted = (s: CSSStyleDeclaration) =>
      (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') ||
      s.backgroundImage !== 'none' ||
      ['Top', 'Right', 'Bottom', 'Left'].some((k) => parseFloat(s.getPropertyValue(`border-${k.toLowerCase()}-width`)) > 0);
    const frame = document.getElementById('frame')!;
    const boxOf = (el: Element): Element => {
      for (let p: Element | null = el; p && p !== frame; p = p.parentElement) if (painted(getComputedStyle(p))) return p;
      return frame;
    };
    const out = (r: DOMRect, b: DOMRect) => r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1;
    const measured = new Set<Element>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.nodeValue?.trim()) continue;
      const el = n.parentElement;
      if (!el || el.closest('svg, script, style, #boot') || !shown(el)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
      if (!rects.length) continue;
      // The element the text sits in: is its text larger than its box? (Its ancestors are not asked: their
      // scroll size also counts placed decoration, such as the sun's rays.)
      if (!measured.has(el)) {
        measured.add(el);
        const h = el as HTMLElement;
        if (h.clientWidth > 0 && h.scrollWidth > h.clientWidth + 1) bad.push(`${label}: wider than its box ${name(el)} (${h.scrollWidth} > ${h.clientWidth})`);
        if (h.clientHeight > 0 && h.scrollHeight > h.clientHeight + 1) bad.push(`${label}: taller than its box ${name(el)} (${h.scrollHeight} > ${h.clientHeight})`);
      }
      const box = boxOf(el);
      const br = box.getBoundingClientRect();
      if (rects.some((r) => out(r, br))) bad.push(`${label}: text runs out of ${name(box)}: ${name(el)}`);
      if (rects.some((r) => out(r, new DOMRect(0, 0, vw, vh)))) bad.push(`${label}: text outside the window: ${name(el)}`);
    }
    for (const c of Array.from(document.querySelectorAll('button, a, [role="button"]'))) {
      if (!shown(c)) continue;
      const r = c.getBoundingClientRect();
      if (r.width && r.height && out(r, new DOMRect(0, 0, vw, vh))) bad.push(`${label}: control outside the window ${name(c)}`);
    }
    return bad;
  }, label);
}

const shot = (page: Page, size: string, screen: string) =>
  page.screenshot({ path: `${FIT_DIR}/${size}-${screen}.png`, scale: 'css' });

SIZES.forEach(([width, height], i) => {
  const dpr = (i % 3) + 1;
  const size = `${width}x${height}`;
  test.describe(`${size} at DPR ${dpr}`, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: dpr });

    test('every screen and level fits its text', async ({ page }) => {
      test.setTimeout(150_000);
      const m: Mock = { username: 'tester', posted: {}, day: 3 };
      const errors = watchErrors(page, false);
      await mockApi(page, m);
      await page.goto('/index.html#tut=0');
      await expect(page.locator('body')).not.toHaveClass(/booting/);
      await expect(page.locator('#frame')).toHaveAttribute('data-view', 'start');
      const bad = await misfits(page, 'start');
      await shot(page, size, 'start');

      // Help: the guide over the first screen, then back.
      await page.locator('#help').click();
      await expect(page.locator('.tut-bubble')).toBeVisible();
      bad.push(...(await misfits(page, 'help')));
      await page.locator('.tut-skip').click();
      await expect(page.locator('.tut-bubble')).toHaveCount(0);

      // Each level: its board, its result, its end screen; the first screen with the levels done.
      for (const notes of [4, 6, 5]) {
        await openLevel(page, notes);
        bad.push(...(await misfits(page, `play ${notes} notes`)));
        await singDay(page, 3, notes);
        bad.push(...(await misfits(page, `result ${notes} notes`)));
        if (notes === 5) await shot(page, size, 'result');
        await page.locator('#main').click();
        await expect(page.locator('#frame')).toHaveAttribute('data-view', 'community');
        bad.push(...(await misfits(page, `end ${notes} notes`)));
        if (notes === 5) await shot(page, size, 'end');
        await page.locator('#main').click();
        await expect(page.locator('#frame')).toHaveAttribute('data-view', 'start');
        bad.push(...(await misfits(page, `start after ${notes} notes`)));
      }

      // Practice: an earlier day, at Hard, the widest board.
      await page.locator('#levels .lvl[data-n="6"]').click();
      await page.locator('#practice').click();
      await expect(page.locator('#dayno')).toHaveText('#2 · Practice');
      bad.push(...(await misfits(page, 'practice')));
      await playDay(page, 2, 6);
      bad.push(...(await misfits(page, 'practice end')));

      expect(bad).toEqual([]);
      expect(errors).toEqual([]);
    });

    test('day 1 and the first visit fit', async ({ page }) => {
      const m: Mock = { username: null, posted: {}, day: 1 };
      const errors = watchErrors(page, false);
      await mockApi(page, m);
      await page.goto('/index.html');
      await expect(page.locator('body')).not.toHaveClass(/booting/);
      await expect(page.locator('.tut-bubble')).toBeVisible();
      const bad = await misfits(page, 'first visit guide');
      await shot(page, size, 'first');
      await page.locator('.tut-skip').click();
      await expect(page.locator('#frame')).toHaveAttribute('data-view', 'start');
      await expect(page.locator('#practice')).toHaveCount(0);
      bad.push(...(await misfits(page, 'day 1 start')));
      await openLevel(page, 5);
      await playDay(page, 1, 5);
      bad.push(...(await misfits(page, 'day 1 end, logged out')));
      expect(bad).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
});
