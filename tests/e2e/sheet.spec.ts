import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from '@playwright/test';
import { FIT_DIR, SIZES } from './helpers';

// The contact sheet: the start, result and end screens the fit matrix saved, at every size, laid side by side at one
// height so a person can judge them at a glance. Two sheets (phones, then wider windows) keep each one readable.
const SCREENS = ['start', 'result', 'end'];
const ROW = 230;

test('contact sheet of the fit matrix', async ({ page }) => {
  const dir = resolve(FIT_DIR);
  const groups = [SIZES.slice(0, 7), SIZES.slice(7)];
  for (const [i, sizes] of groups.entries()) {
    const rows = sizes.map(([width, height]) => {
      const size = `${width}x${height}`;
      const cells = SCREENS.map((s) => `<img src="${size}-${s}.png" alt="">`).join('');
      return `<div class="row"><b>${size}</b>${cells}</div>`;
    });
    const html = `<!doctype html><meta charset="utf-8"><style>
      body { margin: 0; padding: 12px; background: #fff; font: 600 16px system-ui, sans-serif; color: #222; }
      .row { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
      b { width: 92px; flex: none; }
      img { height: ${ROW}px; outline: 1px solid #999; }
    </style>${rows.join('')}`;
    const file = resolve(dir, `sheet-${i + 1}.html`);
    writeFileSync(file, html);
    await page.setViewportSize({ width: 1500, height: 600 });
    await page.goto(`file://${file}`);
    await page.waitForFunction(() => [...document.images].every((im) => im.complete && im.naturalWidth > 0));
    await page.screenshot({ path: resolve(dir, `sheet-${i + 1}.png`), fullPage: true });
  }
});
