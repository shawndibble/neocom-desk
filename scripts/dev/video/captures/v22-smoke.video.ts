import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openV22 } from '../scenes/v22-fleets/world';
import { SEEDED_OP, seededOpId } from '../../sandbox/fleetSeed';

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
  const soft = (name: string | RegExp) => ({ name, timeout: 4000 });
  await page
    .getByRole('button', { name: /More actions|Op menu/i })
    .first()
    .click(soft('x'))
    .catch(() => undefined);
  await shot(page, 'v22-05-menu', 800);
  await page.keyboard.press('Escape');
  await page.goto('./fleets');
  await page
    .getByRole('button', { name: 'New fleet op' })
    .click({ timeout: 5000 })
    .catch(() => undefined);
  await shot(page, 'v22-06-new', 1500);
  await page.keyboard.press('Escape');
  await page.goto(`./fleets/${SEEDED_OP.memberView}`);
  await shot(page, 'v22-07-member', 2500);
  await page.goto(`./fleets/${seededOpId(13)}`);
  await shot(page, 'v22-08-claims', 3000);
  await page
    .getByRole('tab', { name: /Summary/ })
    .click({ timeout: 4000 })
    .catch(() => undefined);
  await shot(page, 'v22-09-summary', 1500);
  await page.goto('./fleets/stats');
  await shot(page, 'v22-10-stats', 3000);
  await page.goto('./fleets');
  await page
    .getByRole('link', { name: /Payouts?/ })
    .first()
    .click({ timeout: 4000 })
    .catch(() => undefined);
  await shot(page, 'v22-11-payouts', 2000);
});
