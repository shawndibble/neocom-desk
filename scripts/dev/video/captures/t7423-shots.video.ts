import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { FORGE, JITA, RHEA, itemNamed } from '../scenes/v12-trader-run/data';
import { openV12 } from '../scenes/v12-trader-run/world';

test.setTimeout(600_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7423-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;

const LISTED = [
  { name: 'Imperial Navy Multifrequency S', units: 140 },
  { name: 'Imperial Navy Xray M', units: 36 },
  { name: 'Imperial Navy Heat Sink', units: 8 },
];

const ownOrders = () =>
  LISTED.map(({ name, units }, i) => {
    const item = itemNamed(name);
    return {
      order_id: 7_423_000_000 + i,
      type_id: item.id,
      region_id: FORGE,
      location_id: JITA,
      is_buy_order: false,
      is_corporation: false,
      price: item.jita[0]!.price - 200,
      volume_total: units * 2,
      volume_remain: units,
      min_volume: 1,
      issued: '2026-12-01T12:00:00Z',
      duration: 90,
      range: 'region',
    };
  });

async function open(page: Page, path: string) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openV12(page, path, {
    state: 'haul',
    before: async (p) => {
      await p.route('https://esi.evetech.net/**', (route) => {
        const path = new URL(route.request().url()).pathname.replace(/^\/(latest|v\d+)/, '');
        if (path.replace(/\/$/, '') !== `/characters/${RHEA.id}/orders`) return route.fallback();
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
          body: JSON.stringify(ownOrders()),
        });
      });
    },
  });
  await page
    .getByText(/You list/)
    .first()
    .waitFor({ timeout: 120_000 });
  await page.waitForTimeout(2500);
}

const save = (page: Page, state: string, name: string) =>
  page.screenshot({ path: `${OUT}/${state}-${name}.png`, scale: 'css' });

for (const [name, size] of Object.entries(SIZES)) {
  test(`one way and row detail, ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, './market/hauling');
    await save(page, '01-one-way', name);
    await page
      .getByText(/You list/)
      .first()
      .click();
    await page
      .getByText(/You list .* (at|from) /)
      .first()
      .waitFor();
    await page.waitForTimeout(1200);
    await save(page, '02-row-detail', name);
    await page.getByRole('button', { name: 'Show the math' }).first().click();
    await page
      .getByText(/Sell order price .*:/)
      .first()
      .scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await save(page, '03-row-detail-price', name);
  });

  test(`loop leg, ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, './market/hauling?shape=loop&hubs=jita,amarr,dodixie');
    await page
      .getByText(/You list/)
      .first()
      .scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await save(page, '04-loop-leg', name);
  });
}
