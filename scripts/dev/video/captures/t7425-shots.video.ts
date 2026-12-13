import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, REGIONS, STATIONS } from '../world/cast';
import { T, typeName } from '../world/catalog';
import { OWN_ORDERS, bookAt, tick4 } from '../world/market';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7425-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 960 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

const TYPE = T.ballisticControlII;
const MINE = OWN_ORDERS.find((o) => o.typeId === TYPE && o.owner === ARDEN.id)!;

const STATES = { 'room-to-raise': 1.08, 'gap-too-small': 1.002 };

async function installBook(page: Page, nextAskRatio: number) {
  const book = bookAt(STATIONS.jita, TYPE);
  const mine = book.find((o) => o.order_id === MINE.id)!;
  const orders = book.map((o) =>
    o.is_buy_order || o.order_id === MINE.id ? o : { ...o, price: tick4(mine.price * nextAskRatio) }
  );
  await page.route(`https://esi.evetech.net/**/markets/${REGIONS.forge}/orders**`, (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('type_id') !== String(TYPE)) return route.fallback();
    return route.fulfill({
      json: orders,
      headers: { 'X-Pages': '1', 'Access-Control-Allow-Origin': '*' },
    });
  });
}

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });

    for (const [state, ratio] of Object.entries(STATES)) {
      test(`${state} ${size}`, async ({ page }) => {
        await hideSandboxNoise(page);
        await openWorld(page, './market/orders?orders.view=all', {
          before: (p: Page) => installBook(p, ratio),
        });
        const item = page.locator('main').getByText(typeName(TYPE), { exact: true }).first();
        await item.waitFor({ timeout: 90_000 });
        await item.click();
        const dialog = page.getByRole('dialog');
        const toggle = dialog.getByRole('button', { name: /Who is cheaper/ });
        await toggle.click();
        await dialog.getByRole('table').waitFor();
        await page.waitForTimeout(2500);
        await dialog
          .getByText(/You are the cheapest seller here|Clear/)
          .last()
          .scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${OUT}/${state}-${size}.png`, scale: 'css' });
      });
    }
  });
}
