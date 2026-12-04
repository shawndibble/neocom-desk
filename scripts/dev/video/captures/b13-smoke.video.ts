import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openB13 } from '../scenes/b13-star-map-clip/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/b13-smoke';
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
const pick = async (page: Page, label: string, option: string | RegExp) => {
  await page.getByLabel(label).click();
  await page.getByRole('option', { name: option }).click();
};

test('B13 smoke', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openB13(page, './travel/map', { warm: true, warmAssets: true });
  await shot(page, '01-open', 6000);
  await page.mouse.move(800, 450);
  for (let i = 0; i < 9; i += 1) {
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(220);
  }
  await shot(page, '02-new-eden');
  await page.getByLabel('Color by').click();
  await shot(page, '03-colorby-menu', 800);
  await page.getByRole('option', { name: 'Ship and pod kills' }).click();
  await shot(page, '04-kills', 3000);
  await pick(page, 'Color by', 'Incursions');
  await shot(page, '05-incursions', 3000);
  await pick(page, 'Color by', 'Sov holder');
  await shot(page, '05b-sov', 3000);
  await pick(page, 'Color by', 'Security');
  await page.getByPlaceholder(/find a system/i).click();
  await page.keyboard.type('Domain', { delay: 80 });
  await shot(page, '06-search-domain', 1200);
  await page
    .getByRole('option', { name: /^Domain/ })
    .first()
    .click();
  await shot(page, '07-region', 3000);
  await page.getByRole('link', { name: 'New Eden' }).click();
  await shot(page, '08-back', 2500);
  await page.getByPlaceholder(/find a system/i).click();
  await page.keyboard.type('Amarr', { delay: 80 });
  await shot(page, '09-search-amarr', 1200);
  await page
    .getByRole('option', { name: /^Amarr/ })
    .first()
    .click();
  await shot(page, '10-amarr-panel', 4000);
  await page
    .getByRole('button', { name: /^stations/i })
    .click()
    .catch(() => console.log('no stations btn'));
  await shot(page, '11-amarr-stations', 2000);
  await page.mouse.wheel(0, 0);
  await page.getByPlaceholder(/find a system/i).click();
  await page.keyboard.type('Hostni', { delay: 80 });
  await page
    .getByRole('option', { name: /^Hostni/ })
    .first()
    .click();
  await shot(page, '12-hostni', 3500);
  await page
    .getByRole('button', { name: /^close/i })
    .first()
    .click()
    .catch(() => console.log('no close'));
  await shot(page, '13-hostni-closed', 2500);
  await page.mouse.click(720, 480, { button: 'right' });
  await shot(page, '14-rightclick-center', 1200);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Find nearest' }).click();
  await shot(page, '15-nearest', 1500);
  await pick(page, 'What to find', 'NPC station with a service');
  await shot(page, '16-nearest-station', 2500);
  await pick(page, 'Service', 'Clone bay');
  await shot(page, '17-nearest-clone', 3000);
});
