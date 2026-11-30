import { test } from '@playwright/test';
import { hideSandboxNoise, placePointer } from '../../recorder';
import { DEFAULT_OVERVIEW, openWorld } from '../world';
import { pasteText } from '../mocks/D4-kit';
import { C5_HEAVY, C5_MISSIONS } from '../mocks/CL-fits';

const OUT = '/mnt/project-files/deep-dive-video/captures/clips/smoke';

test('CL smoke C5a', async ({ page }) => {
  test.setTimeout(0);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openWorld(page, './overview', {
    warm: true,
    overview: DEFAULT_OVERVIEW.filter((w) => w.kind !== 'netWorth'),
  });
  await page.getByText('Arden Kessil').first().waitFor();
  await page.waitForTimeout(3_000);
  await placePointer(page, 1000, 560);
  const shot = (n: string) => page.screenshot({ path: `${OUT}/C5a-${n}.png` });
  for (const fit of [C5_HEAVY, C5_MISSIONS]) {
    await page.goto('./overview');
    await page.getByText('Arden Kessil').first().waitFor();
    await page.waitForTimeout(2_000);
    await pasteText(page, fit);
    await page.getByText('Calibration', { exact: false }).first().waitFor();
    await page.waitForTimeout(3_000);
    await page.getByRole('button', { name: /^save to my fittings$/i }).first().click();
    await page.waitForTimeout(2_000);
  }
  await shot('01-saved');
  await page.getByRole('button', { name: 'Fitting actions' }).click();
  await page.getByRole('menuitem', { name: /^compare$/i }).click();
  await page.waitForTimeout(3_000);
  await shot('02-compare');
  await page.getByRole('button', { name: /compare with/i }).first().click();
  await page.waitForTimeout(2_000);
  await shot('03-picker');
});
