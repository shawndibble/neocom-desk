import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openB17 } from '../scenes/b17-wallet-journal/world';

const OUT = process.env.VIDEO_OUT ?? 'test-results/b17-smoke';
mkdirSync(OUT, { recursive: true });

test('B17 smoke', async ({ page }) => {
  await hideSandboxNoise(page);
  await openB17(page, './wallet/journal', { warm: false });
  await page.waitForTimeout(8000);
  await page.screenshot({ path: `${OUT}/B17-journal.png` });
  await page.getByRole('button', { name: 'Where the ISK went' }).click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${OUT}/B17-breakdown.png` });
});
