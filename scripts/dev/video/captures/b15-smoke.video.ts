import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openB15 } from '../scenes/b15-assets-items/world';

const OUT = process.env.VIDEO_OUT ?? 'test-results/b15-smoke';
mkdirSync(OUT, { recursive: true });

test('B15 smoke', async ({ page }) => {
  await hideSandboxNoise(page);
  await openB15(page, './assets/items');
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${OUT}/B15-list.png` });
  await page.getByRole('link', { name: 'Nourvukaiken 3 - Caldari Navy Assembly Plant' }).click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${OUT}/B15-station.png` });
  await page
    .getByRole('link', { name: /Halcyon Drake 1/ })
    .first()
    .click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${OUT}/B15-drake.png` });
  await page.goto('./assets/ships');
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${OUT}/B15-ships.png` });
});
