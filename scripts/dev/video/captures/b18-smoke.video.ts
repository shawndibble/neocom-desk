import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openB18 } from '../scenes/b18-stock/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/b18-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 2500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};

test('B18 smoke', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openB18(page, './market/stock', { alerts: true });
  await shot(page, 'b18-01-open', 8000);
  await page.getByRole('button', { name: 'Actions for Home market' }).click();
  await shot(page, 'b18-02-menu', 800);
  await page.getByRole('menuitem', { name: 'New market' }).click();
  await shot(page, 'b18-03-dialog', 1500);
  await page.getByLabel('Name').fill('Jita shelf');
  await page.getByLabel('Where is the market?').click();
  await shot(page, 'b18-04-places', 1500);
  console.log('DIALOG', (await page.getByRole('dialog').innerText()).replace(/\n+/g, ' / '));
  await page.getByRole('option', { name: /Jita 4/ }).click();
  await shot(page, 'b18-05-picked', 1500);
  console.log('DIALOG2', (await page.getByRole('dialog').innerText()).replace(/\n+/g, ' / '));
  await page.getByRole('button', { name: 'Create' }).click();
  await shot(page, 'b18-06-created', 4000);
  await page.getByRole('link', { name: /All markets/ }).click();
  await shot(page, 'b18-07-markets', 3000);
  await page.getByText('Home market').first().click();
  await shot(page, 'b18-08-home', 3500);
  await page.getByRole('button', { name: 'Add items' }).click();
  await shot(page, 'b18-09-add', 1500);
  await page.getByPlaceholder('Search items…').fill('Cata');
  await shot(page, 'b18-09b-search', 1500);
  await page
    .getByRole('option', { name: /^Catalyst/ })
    .first()
    .click();
  await page.getByLabel('Keep listed').fill('40');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await shot(page, 'b18-09c-added', 1500);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Actions for Home market' }).click();
  await page.getByRole('menuitem', { name: 'Paste a list' }).click();
  await shot(page, 'b18-10-paste', 1500);
  await page
    .getByLabel('One item per line, with how many to keep listed')
    .fill('Catalyst 40\nHobgoblin II 300\nScourge Fury Heavy Missile x 50000');
  await shot(page, 'b18-11-pasted', 800);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await shot(page, 'b18-12-added', 2500);
  await page.getByRole('button', { name: 'Builder' }).click();
  await shot(page, 'b18-13-builder', 4000);
  console.log(
    'BUILDER',
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 1500)
  );
  await page.getByRole('button', { name: /^Alerts/ }).click();
  await shot(page, 'b18-14-alerts', 1500);
});
