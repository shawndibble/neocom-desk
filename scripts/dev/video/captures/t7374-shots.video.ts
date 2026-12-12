import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7374-shots';
mkdirSync(OUT, { recursive: true });

const DESKTOP = { width: 1440, height: 960 };
const PHONE = { width: 390, height: 844 };

const hang = (page: Page, url: string) => page.route(url, () => undefined);

async function both(page: Page, name: string) {
  await page
    .locator('main')
    .getByText('Loading', { exact: true })
    .first()
    .waitFor({ timeout: 60_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${name}-desktop.png`, scale: 'css' });
  await page.setViewportSize(PHONE);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${name}-mobile.png`, scale: 'css' });
}

test('page block: Mining waiting on its tab chunk', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await hideSandboxNoise(page);
  await openWorld(page, './mining', {
    warm: false,
    before: async (p) => {
      await hang(p, '**/src/features/miningTax/OverviewTab.tsx*');
    },
  });
  await both(page, 'page-block');
});

test('panel block: Overview customize bar waiting on its chunk', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await hideSandboxNoise(page);
  await openWorld(page, './overview', { warm: false });
  await page.waitForTimeout(3000);
  await hang(page, '**/CustomizeBar.tsx*');
  await page.getByRole('button', { name: 'Customize', exact: true }).last().click();
  await both(page, 'panel-block');
});

test('part of a view: Popular fits waiting on zKillboard', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await hideSandboxNoise(page);
  await openWorld(page, './ships/fittings', {
    warm: false,
    before: async (p) => {
      await hang(p, 'https://zkillboard.com/**');
    },
  });
  await page.getByPlaceholder('Search by name or hull…').first().fill('Drake');
  const row = page.getByRole('button', { name: /^Drake\b/ }).first();
  await row.hover();
  await page
    .locator('main')
    .getByText(/Loading/)
    .first()
    .waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/part-of-view-desktop.png`, scale: 'css' });
  await page.setViewportSize(PHONE);
  await page.waitForTimeout(1500);
  await page
    .getByRole('button', { name: /^Drake\b/ })
    .first()
    .click()
    .catch(() => undefined);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/part-of-view-mobile.png`, scale: 'css' });
});
