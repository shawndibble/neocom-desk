import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { MONEY_BOARD, openKiln, takeResearchOffline } from '../scenes/v23-corp-books/world';

test.setTimeout(600_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/v23-smoke2';
mkdirSync(OUT, { recursive: true });

test('money board', async ({ page }) => {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openKiln(page, './corp', { settings: [MONEY_BOARD] });
  await page.waitForTimeout(12_000);
  await page.screenshot({ path: `${OUT}/10-money-board.png`, scale: 'css' });
});

test('structures detail and offline', async ({ page }) => {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openKiln(page, './corp/structures?structure=1040000000202');
  await page.waitForTimeout(12_000);
  await page.screenshot({ path: `${OUT}/11-detail-before.png`, scale: 'css' });
});

test('structures after offline', async ({ page }) => {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  takeResearchOffline();
  await openKiln(page, './corp/structures');
  await page.waitForTimeout(12_000);
  await page.screenshot({ path: `${OUT}/12-structures-after.png`, scale: 'css' });
});

test('wallet by source', async ({ page }) => {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openKiln(page, './corp/wallet');
  const trigger = page.getByRole('button', { name: 'Where the ISK went' });
  await trigger.waitFor({ timeout: 90_000 });
  await trigger.click();
  await page.getByRole('button', { name: 'By source' }).click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${OUT}/13-by-source.png`, scale: 'css' });
});
