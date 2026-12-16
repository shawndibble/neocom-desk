import { test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { DAY_MS, HOUR_MS } from '../../../../src/lib/age';
import { hideSandboxNoise } from '../kit/recorder';
import { openV20, setPhase } from '../scenes/v20-invention/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/v20-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 2500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};
const dump = async (page: Page, name: string) => {
  writeFileSync(`${OUT}/${name}.txt`, await page.locator('body').ariaSnapshot());
};
const watch = (page: Page) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
};

test('V20 smoke flow', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  setPhase('plan');
  await openV20(page, './industry');
  const search = page.getByRole('searchbox', { name: 'Add Build Plan' });
  await search.fill('Ishtar');
  await page.getByText('Ishtar', { exact: true }).first().click();
  await shot(page, '01-list', 4000);
  await search.fill('Ishtar');
  await page.waitForTimeout(1200);
  await page.getByText('Ishtar Blueprint copy', { exact: true }).first().click();
  await page.waitForTimeout(5000);
  const planUrl = page.url();
  await page.getByRole('radio', { name: 'Selling' }).click().catch(() => page.getByRole('button', { name: 'Selling', exact: true }).click());
  const copies = page.getByLabel('Copies wanted');
  await copies.fill('4');
  await copies.press('Enter');
  await page.waitForTimeout(2500);
  await page.getByText('Who invents', { exact: true }).scrollIntoViewIfNeeded();
  await shot(page, '02-who', 1500);
  await page.mouse.wheel(0, -4000);
  await page.getByRole('button', { name: /copy shopping list/i }).click();
  await shot(page, '03-copied', 800);

  setPhase('running');
  await page.clock.fastForward(HOUR_MS);
  await page.goto('./industry');
  await page.waitForTimeout(4000);
  await page.getByRole('button', { name: /^jobs/i }).first().click().catch(() => console.log('no jobs toggle'));
  await shot(page, '04-jobs', 3000);
  await dump(page, '04-jobs');

  setPhase('delivered');
  await page.clock.fastForward(2 * DAY_MS);
  await page.goto('./industry');
  await page.waitForTimeout(4000);
  await page.getByRole('button', { name: /^jobs/i }).first().click().catch(() => console.log('no jobs toggle'));
  await page.getByRole('tab', { name: /^history/i }).first().click().catch(() => page.getByRole('button', { name: /^history/i }).first().click());
  await shot(page, '05-history', 3000);
  await page.goto(planUrl);
  await shot(page, '06-plan-after', 5000);
  await page.getByRole('button', { name: /log invention/i }).click();
  await shot(page, '07-log', 3000);
  await dump(page, '07-log');
  await page.getByRole('radio', { name: 'Sold' }).click().catch(() => page.getByRole('button', { name: 'Sold', exact: true }).click());
  await shot(page, '08-sold', 1500);
  await dump(page, '08-sold');
});
