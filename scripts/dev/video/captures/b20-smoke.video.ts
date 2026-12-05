import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { pasteText } from '../kit/paste';
import { dscanText, localText } from '../scenes/b20-pilot-lookup/data';
import { openB20 } from '../scenes/b20-pilot-lookup/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/b20-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 2500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};
const watch = (page: Page) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && !/images.evetech/.test(r.url()))
      console.log('HTTP', r.status(), r.url().slice(0, 160));
  });
};

test('B20 smoke profile', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openB20(page, './travel/pilot', { warm: true });
  await shot(page, 'b20-01-empty', 2000);
  await page.getByRole('combobox').click();
  await page.keyboard.type('Vex Hal', { delay: 80 });
  await shot(page, 'b20-02-suggest', 1500);
  await page.getByRole('option', { name: /Vex Halloran/ }).click();
  await shot(page, 'b20-03-profile', 3500);
  await page.mouse.wheel(0, 500);
  await shot(page, 'b20-04-scroll1', 1200);
  await page.mouse.wheel(0, 500);
  await shot(page, 'b20-05-scroll2', 1200);
  await page.mouse.wheel(0, 500);
  await shot(page, 'b20-06-scroll3', 1200);
});

test('B20 smoke paste', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openB20(page, './overview', { warm: true });
  await shot(page, 'b20-10-overview', 5000);
  await pasteText(page, localText());
  await shot(page, 'b20-11-local', 5000);
  await page.mouse.wheel(0, 600);
  await shot(page, 'b20-12-local-scroll', 1000);
  await page.goto('./assets');
  await shot(page, 'b20-13-assets', 3000);
  await pasteText(page, dscanText());
  await shot(page, 'b20-14-dscan', 5000);
});
