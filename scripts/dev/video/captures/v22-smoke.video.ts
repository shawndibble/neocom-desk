import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openV22 } from '../scenes/v22-fleets/world';
import { SEEDED_OP } from '../../sandbox/fleetSeed';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/v22-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 2000) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};

test('V22 smoke', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openV22(page, './fleets');
  await shot(page, 'v22-01-list', 3000);
  await page.goto(`./fleets/${SEEDED_OP.live}`);
  await shot(page, 'v22-02-live', 3000);
  await page
    .getByRole('tab', { name: /Sign-ups/ })
    .click({ timeout: 4000 })
    .catch(() => undefined);
  await shot(page, 'v22-03-signups');
  await page
    .getByRole('tab', { name: /Attendance/ })
    .click({ timeout: 4000 })
    .catch(() => undefined);
  await shot(page, 'v22-04-attendance');
});
