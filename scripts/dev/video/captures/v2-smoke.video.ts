import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { pasteText } from '../kit/paste';
import { DEFAULT_OVERVIEW } from '../world/world';
import { DODIXIE, DRAKE_FIT } from '../scenes/v2-fit-to-undock/data';
import { openV2 } from '../scenes/v2-fit-to-undock/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/v2-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 2500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};
const text = async (page: Page, name: string) =>
  writeFileSync(`${OUT}/${name}.txt`, await page.locator('body').innerText());
const watch = (page: Page) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && !/images.evetech/.test(r.url()))
      console.log('HTTP', r.status(), r.url().slice(0, 160));
  });
};

test('V2 smoke', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV2(page, './overview', {
    overview: DEFAULT_OVERVIEW.filter((w) => w.kind !== 'netWorth'),
  });
  await page.getByText('Arden Kessil').first().waitFor();
  await shot(page, '01-overview', 5000);
  await pasteText(page, DRAKE_FIT);
  await shot(page, '02-fit', 12000);
  await text(page, '02-fit');
  const failed: string[] = [];
  const step = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      console.log('STEP FAIL', name, String(e).slice(0, 300));
      await shot(page, `fail-${name}`, 200);
      failed.push(name);
    }
  };
  await step('pilot', async () => {
    await page
      .getByRole('button', { name: /^pilot/i })
      .first()
      .click();
    await shot(page, '03-pilot', 8000);
    await text(page, '03-pilot');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1000);
  });
  await step('fixcpu', async () => {
    await page.getByText('Fix CPU', { exact: true }).first().click();
    await shot(page, '04-fixcpu', 10000);
    await text(page, '04-fixcpu');
  });
  await step('swap', async () => {
    await page.getByText('Caldari Navy Multispectrum Shield Hardener').first().click();
    await shot(page, '05-swapped', 6000);
  });
  await step('price', async () => {
    const priceBtn = page
      .locator('button[aria-expanded]')
      .filter({ hasText: /^Price/ })
      .first();
    await priceBtn.scrollIntoViewIfNeeded();
    if ((await priceBtn.getAttribute('aria-expanded')) !== 'true') await priceBtn.click();
    await shot(page, '05b-price', 3000);
    await page
      .getByRole('button', { name: /^appraise$/i })
      .first()
      .click();
    await shot(page, '05c-breakdown', 6000);
    await text(page, '05c-breakdown');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1000);
  });
  await step('fixfit', async () => {
    await page
      .getByRole('button', { name: /^(fix fit|improve)/i })
      .first()
      .click();
    await shot(page, '06-fixfit', 15000);
    await text(page, '06-fixfit');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1000);
  });
  await step('export', async () => {
    await page.getByRole('button', { name: /^export/i }).click();
    await shot(page, '07-export', 1500);
    await page.getByRole('menuitem', { name: /appraise in market/i }).click();
    await page.waitForURL(/appraisal/i);
    await shot(page, '08-appraisal', 10000);
    await text(page, '08-appraisal');
  });
  await step('minusowned', async () => {
    await page
      .getByText(/minus what i own/i)
      .first()
      .click();
    await shot(page, '08b-minus-owned', 6000);
    await text(page, '08b-minus-owned');
  });
  await step('hubs', async () => {
    await page
      .getByRole('button', { name: /compare hubs/i })
      .first()
      .click();
    await shot(page, '09-hubs', 6000);
    await text(page, '09-hubs');
  });
  await step('compare', async () => {
    for (const i of [0, 1]) {
      const row = page.locator('tbody tr').nth(i).getByRole('link').first();
      await row.click({ button: 'right' });
      await page
        .getByText(/^add to compare$/i)
        .first()
        .click();
      await page.waitForTimeout(1500);
    }
    await page
      .getByRole('button', { name: /^compare \(\d+\)/i })
      .first()
      .click();
    await shot(page, '09b-compare', 3000);
    await page
      .getByText(/^trade hubs$/i)
      .first()
      .click();
    await shot(page, '09c-tradehubs', 5000);
    await text(page, '09c-tradehubs');
    await page.getByRole('link', { name: 'Drake', exact: true }).first().click();
    await shot(page, '09d-drake', 6000);
    await text(page, '09d-drake');
  });
  await step('route', async () => {
    await page.goto(`./travel?to=${DODIXIE}`);
    await shot(page, '10-route', 10000);
    await text(page, '10-route');
  });
  expect(failed).toEqual([]);
});
