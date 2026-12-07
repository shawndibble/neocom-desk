import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { tobinFuel } from '../scenes/v10-moving-house/data';
import { openV10, TOBIN_ROUTE_SETTINGS } from '../scenes/v10-moving-house/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7193-shots';
mkdirSync(OUT, { recursive: true });

interface Case {
  hangar: number;
  bay: number;
  ship?: number;
  stops?: string;
  smallBay?: number;
  noPrice?: boolean;
}

async function open(page: Page, c: Case) {
  tobinFuel.hangar = c.hangar;
  tobinFuel.bay = c.bay;
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  const settings = TOBIN_ROUTE_SETTINGS.map((row) =>
    row.key === 'routeShipTypeId' && c.ship ? { ...row, value: c.ship } : row
  );
  await openV10(page, `./travel/route?from=30005000&stops=${c.stops ?? '30004628,30002659'}`, {
    active: 'tobin',
    warmAssets: true,
    settings,
    before: async (p) => {
      if (c.smallBay) {
        await p.route('**/data/typeInfo/11.json*', async (route) => {
          const shard = (await (await route.fetch()).json()) as Record<
            string,
            { attributes: [number, number][] }
          >;
          const thanatos = shard['23911'];
          thanatos.attributes = thanatos.attributes.map(([id, value]) =>
            id === 1549 ? [id, c.smallBay as number] : [id, value]
          );
          await route.fulfill({ json: shard });
        });
      }
      if (!c.noPrice) return;
      await p.route('https://market.fuzzwork.co.uk/**', (route) => route.fulfill({ json: {} }));
      await p.route('https://data.neocomdesk.com/open-prices/**', (route) => route.abort());
    },
  });
  await page.waitForTimeout(9000);
  const use = page.getByRole('button', { name: /Use Jump drive/i }).first();
  if (await use.isVisible().catch(() => false)) await use.click();
  await page.waitForTimeout(3500);
}

const fuelText = (page: Page) => page.locator('dt:text-is("Fuel") + dd span[tabindex="0"]').first();

async function snap(page: Page, name: string, suffix: string) {
  await page.waitForTimeout(1000);
  await page.screenshot({
    path: `${OUT}/${name}-${suffix}.png`,
    timeout: 90_000,
    animations: 'disabled',
  });
}

async function shots(page: Page, name: string, tip = true) {
  if (tip) {
    await fuelText(page).hover();
    await page.waitForTimeout(1200);
    console.log(name, 'TIP', (await page.getByRole('tooltip').allInnerTexts()).join(' || '));
  }
  await snap(page, name, 'desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1500);
  await fuelText(page).scrollIntoViewIfNeeded();
  if (tip) await fuelText(page).focus();
  await snap(page, name, 'mobile');
  await page.setViewportSize({ width: 1440, height: 960 });
}

test('all on hand', async ({ page }) => {
  await open(page, { hangar: 1_000_000, bay: 0 });
  await shots(page, 'all-on-hand');
});

test('partly short', async ({ page }) => {
  await open(page, { hangar: 9_000, bay: 3_200 });
  await shots(page, 'partly-short');
});

test('overflows the bay', async ({ page }) => {
  await open(page, { hangar: 9_000, bay: 0, smallBay: 400 });
  await shots(page, 'bay-overflow');
});

test('no price', async ({ page }) => {
  await open(page, { hangar: 9_000, bay: 3_200, noPrice: true });
  await shots(page, 'no-price');
});

test('copy toast', async ({ page }) => {
  await open(page, { hangar: 9_000, bay: 3_200 });
  await page.getByRole('button', { name: 'Copy shortfall as multibuy' }).first().click();
  await page.waitForTimeout(400);
  await shots(page, 'copy-toast', false);
});
