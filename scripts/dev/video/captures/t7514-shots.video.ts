import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { T } from '../world/catalog';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7514-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 960 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

const PAGES: { name: string; path: string; ready: RegExp; signedReady?: RegExp }[] = [
  { name: 'browser', path: `./market/browser?type=${T.tritanium}`, ready: /Tritanium/ },
  { name: 'appraisal', path: './market/appraisal', ready: /Appraisal/ },
  { name: 'hauling', path: './market/hauling', ready: /new pilot/, signedReady: /Hauling/ },
  { name: 'orders', path: './market/orders', ready: /open orders/ },
];

async function shoot(page: Page, name: string) {
  await page.waitForTimeout(4_000);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });
    for (const entry of PAGES) {
      test(`visitor ${entry.name} ${size}`, async ({ page }) => {
        await hideSandboxNoise(page);
        await openWorld(page, entry.path, { visitor: true });
        await page.waitForTimeout(8_000);
        await page.locator('main').waitFor({ timeout: 90_000 });
        await shoot(page, `${entry.name}-visitor-${size}`);
      });
      if (entry.name !== 'orders') {
        test(`signed-in ${entry.name} ${size}`, async ({ page }) => {
          await hideSandboxNoise(page);
          await openWorld(page, entry.path);
          await page.locator('main').waitFor({ timeout: 90_000 });
          await page.waitForTimeout(8_000);
          await shoot(page, `${entry.name}-signed-in-${size}`);
        });
      }
    }
  });
}

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(`${size} by jumps`, () => {
    test.use({ viewport, hasTouch });
    test(`visitor browser by jumps ${size}`, async ({ page }) => {
      await hideSandboxNoise(page);
      await openWorld(page, './market/browser', { visitor: true });
      await page.locator('main').waitFor({ timeout: 90_000 });
      await page.waitForTimeout(8_000);
      const distance = page.getByRole('combobox', { name: 'Distance' });
      if (!(await distance.isVisible())) {
        await page
          .getByRole('button', { name: /filter/i })
          .first()
          .click();
      }
      await distance.click();
      await page.getByRole('option', { name: 'Within 5 jumps' }).click();
      await page.waitForTimeout(4_000);
      await page.screenshot({ path: `${OUT}/browser-jumps-visitor-${size}.png`, scale: 'css' });
    });
  });
}
