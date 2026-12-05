import type { Page } from '@playwright/test';
import { test, expect, PHONE, DESKTOP } from './support/testBase';
import { signInAndGoto } from './support/authSeed';
import { expectNoPageOverflow } from './support/overflow';

const COLD_LOAD = { timeout: 15_000 };

async function mockPublicFeeds(page: Page) {
  await page.route(/esi\.evetech\.net\/(.*\/)?universe\/system_(jumps|kills)/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );
  await page.route('https://zkillboard.com/api/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: '[]',
    })
  );
  await page.route('https://api.eve-scout.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: '[]',
    })
  );
}

test.describe('Travel Star Map', () => {
  test.beforeEach(async ({ page }) => {
    await mockPublicFeeds(page);
    await page.setViewportSize(DESKTOP);
  });

  test('Map is a Travel tab and draws the canvas with its controls', async ({ page }) => {
    await signInAndGoto(page, './travel/route');
    const tab = page.getByRole('main').getByRole('tab', { name: 'Map', exact: true });
    await expect(tab).toBeVisible(COLD_LOAD);
    await tab.click();
    await expect(page).toHaveURL(/\/travel\/map/);

    const map = page.getByRole('application', { name: /^Star Map/ });
    await expect(map.locator('canvas')).toBeVisible(COLD_LOAD);
    for (const name of ['Go to my location', 'Zoom in', 'Zoom out', 'Fit']) {
      await expect(map.getByRole('button', { name })).toBeVisible();
    }
  });

  test('the empty space beside the zoom stack hits the map canvas on a phone', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await signInAndGoto(page, './travel/map');
    const map = page.getByRole('application', { name: /^Star Map/ });
    const twoD = map.getByRole('button', { name: '2D', exact: true });
    await expect(twoD).toBeVisible(COLD_LOAD);
    const toggle = (await twoD.boundingBox())!;
    const zoomIn = (await map.getByRole('button', { name: 'Zoom in' }).boundingBox())!;
    expect(zoomIn.y).toBeLessThan(toggle.y);
    const hit = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.tagName,
      [toggle.x + toggle.width / 2, (zoomIn.y + toggle.y) / 2]
    );
    expect(hit).toBe('CANVAS');
  });

  test('Color by writes colorBy to the URL', async ({ page }) => {
    await signInAndGoto(page, './travel/map');
    await expect(page.getByRole('application', { name: /^Star Map/ })).toBeVisible(COLD_LOAD);
    await page.getByRole('combobox', { name: 'Color by' }).click();
    await page.getByRole('option', { name: 'Jumps' }).click();
    await expect(page).toHaveURL(/colorBy=jumps/);
  });

  test('Find nearest opens', async ({ page }) => {
    await signInAndGoto(page, './travel/map');
    await page.getByRole('button', { name: 'Find nearest' }).click(COLD_LOAD);
    await expect(page.getByRole('combobox', { name: 'What to find' })).toBeVisible();
  });

  test('search picks a system, then opens a region view', async ({ page }) => {
    await signInAndGoto(page, './travel/map');
    const search = page.getByRole('combobox', { name: 'Find a system or region' });
    await search.fill('Jita', COLD_LOAD);
    await page.getByRole('option', { name: /^Jita/ }).click();
    await expect(page).toHaveURL(/system=30000142/);
    await search.fill('The Forge');
    await page.getByRole('option', { name: /^The Forge/ }).click();
    await expect(page).toHaveURL(/region=10000002/);
    await expect(page).not.toHaveURL(/system=/);
    await page.getByRole('link', { name: 'New Eden' }).click();
    await expect(page).not.toHaveURL(/region=/);
  });

  for (const [name, size] of [
    ['390', PHONE],
    ['1280', { width: 1280, height: 800 }],
  ] as const) {
    test(`fits at ${name}px without page overflow`, async ({ page }) => {
      await page.setViewportSize(size);
      await signInAndGoto(page, './travel/map');
      await expect(page.getByRole('application', { name: /^Star Map/ })).toBeVisible(COLD_LOAD);
      await expectNoPageOverflow(page);
    });
  }
});
