import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../../recorder';
import { DEFAULT_OVERVIEW, openWorld } from '../world';
import { installLoweredSkills } from '../mocks/D4-skills';
import { pasteText } from '../mocks/D4-kit';
import { D4_SETTINGS, installLpStores } from '../mocks/D4-lp';
import { C1_FIT } from '../mocks/CL-fits';

const OUT = '/mnt/project-files/deep-dive-video/captures/clips/smoke';
mkdirSync(OUT, { recursive: true });

test('CL smoke C1', async ({ page }) => {
  test.setTimeout(0);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openWorld(page, './overview', {
    warm: false,
    overview: DEFAULT_OVERVIEW.filter((w) => w.kind !== 'netWorth'),
    settings: D4_SETTINGS,
    before: async (p) => { await installLpStores(p); },
  });
  await page.getByText('Arden Kessil').first().waitFor();
  await page.waitForTimeout(5_000);
  await placePointer(page, 1000, 520);
  const shot = (n: string) => page.screenshot({ path: `${OUT}/C1-${n}.png` });
  await pasteText(page, C1_FIT);
  await page.getByText('Calibration', { exact: false }).first().waitFor();
  await page.waitForTimeout(4_000);
  await shot('01-fit');
  await page.getByRole('button', { name: /^(improve|fix fit)/i }).first().click();
  await page.waitForTimeout(8_000);
  await shot('02-improve');
  await page.getByRole('button', { name: /more damage/i }).click();
  await page.getByText(/Checked \d+ swaps/i).waitFor({ timeout: 90_000 });
  await page.waitForTimeout(2000);
  await page.getByText('Search settings', { exact: false }).first().click();
  await page.waitForTimeout(1500);
  await shot('03-settings');
  await page.getByRole('button', { name: new RegExp('^' + (process.env.JOB ?? 'pvp') + '$', 'i') }).click();
  await page.waitForTimeout(1500);
  await shot('03b-job');
  const budget = page.getByLabel(/Total budget/i);
  await budget.click();
  await page.keyboard.type('80m', { delay: 60 });
  await shot('04-typed');
  await page.keyboard.press('Tab');
  await page.getByText(/Checked \d+ swaps/i).waitFor({ timeout: 90_000 });
  await page.waitForTimeout(2000);
  await shot('05-budget');
  await page.getByRole('button', { name: /^rework$/i }).click();
  const t0 = Date.now();
  await page.waitForTimeout(3000);
  await shot('06-searching');
  await page.getByText(/Whole Makeover/i).first().waitFor({ timeout: 120_000 });
  console.log('rework s', (Date.now() - t0) / 1000);
  await page.waitForTimeout(2000);
  await shot('07-makeover');
  await page.getByText('Search settings', { exact: false }).first().click();
  await page.waitForTimeout(1500);
  await shot('08-collapsed');
  console.log('PANEL', (await page.locator('main').innerText()).slice(0, 3500));
  await shot('09-makeover-final');
});
