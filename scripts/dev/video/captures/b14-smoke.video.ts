import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openB14 } from '../scenes/b14-my-contracts/world';

const OUT = process.env.VIDEO_OUT ?? 'test-results/b14-smoke';
mkdirSync(OUT, { recursive: true });

test('B14 smoke', async ({ page }) => {
  await hideSandboxNoise(page);
  await openB14(page, './contracts/history', { warm: false });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${OUT}/B14-list.png` });
  await page.getByText('Moon goo buyback').first().click();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${OUT}/B14-detail.png` });
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/B14-detail-scrolled.png` });
});
