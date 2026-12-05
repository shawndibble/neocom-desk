import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openB21 } from '../scenes/b21-ship-tree/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/b21-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 2500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};

test('B21 smoke', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && !/images.evetech/.test(r.url()))
      console.log('HTTP', r.status(), r.url().slice(0, 160));
  });
  await hideSandboxNoise(page);
  await openB21(page, './ships/tree', { warm: true });
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: /^fit/i }).click();
  await page.waitForTimeout(800);
  await page.mouse.move(820, 520);
  for (let i = 0; i < 4; i += 1) {
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(200);
  }
  await shot(page, 'b21-02-zoom', 1500);
  await page
    .getByRole('button', { name: 'Gallente State' })
    .click()
    .catch(() => undefined);
  await page
    .getByRole('button', { name: /Gallente/ })
    .first()
    .click();
  await shot(page, 'b21-03-gallente', 2000);
  await page
    .getByRole('button', { name: /Caldari/ })
    .first()
    .click();
  await shot(page, 'b21-04-caldari', 2000);
  await page.keyboard.press('/');
  await page.keyboard.type('Drake', { delay: 80 });
  await shot(page, 'b21-05-search', 800);
  await page.keyboard.press('Enter');
  await shot(page, 'b21-06-drake', 2000);
  await page.mouse.move(400, 700);
  await page.mouse.down();
  await page.mouse.move(400, 450, { steps: 20 });
  await page.mouse.up();
  await shot(page, 'b21-06b-pan', 800);
  await page.getByRole('button', { name: /^Bustard/ }).click();
  await shot(page, 'b21-07-falcon', 2500);
  await page.getByRole('tab', { name: 'Fitting', exact: true }).click();
  await shot(page, 'b21-08-fitting', 1500);
  await page.getByRole('tab', { name: 'Skills & Mastery', exact: true }).click();
  await shot(page, 'b21-09-skills', 1500);
  await page.getByRole('button', { name: /create skill plan and add/i }).click();
  await shot(page, 'b21-09b-added', 800);
  await page.keyboard.press('/');
  await page.keyboard.type('Drake', { delay: 80 });
  await page.keyboard.press('Enter');
  await shot(page, 'b21-10-drake2', 1500);
  await page.getByRole('tab', { name: 'Skills & Mastery', exact: true }).click();
  await shot(page, 'b21-11-drake-skills', 1500);
  await page.getByRole('tab', { name: 'Blueprint', exact: true }).click();
  await shot(page, 'b21-12-drake-bp', 1500);
  await page.getByRole('button', { name: 'Ladder' }).click();
  await shot(page, 'b21-13-ladder', 2000);
});
