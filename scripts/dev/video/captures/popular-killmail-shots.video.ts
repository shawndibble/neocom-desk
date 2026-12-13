import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/popular-killmail-shots';
mkdirSync(OUT, { recursive: true });

const DESKTOP = { width: 1440, height: 960 };
const PHONE = { width: 390, height: 844 };
const DRAKE = 24698;

const item = (item_type_id: number, flag: number, quantity = 1) => ({
  item_type_id,
  flag,
  quantity_destroyed: quantity,
  singleton: 0,
});
const rack = (typeId: number, first: number, count: number) =>
  Array.from({ length: count }, (_, i) => item(typeId, first + i));

const shield = [item(3841, 19), item(3841, 20), item(2281, 21)];
const FITS = [
  [...rack(2410, 27, 6), ...shield, ...rack(22291, 11, 3), item(2456, 87, 5)],
  [...rack(2410, 27, 6), ...shield, item(2048, 11), ...rack(22291, 12, 2), item(2456, 87, 5)],
];

const LOSSES = [0, 0, 0, 1].map((fit, index) => ({
  killmail_id: 1000 - index,
  killmail_time: new Date(Date.now() - (index * 26 + 6) * 3_600_000).toISOString(),
  solar_system_id: 30000142,
  victim: { ship_type_id: DRAKE, character_id: 95000001, items: FITS[fit] },
  attackers: [{ final_blow: true, damage_done: 12000, ship_type_id: 587 }],
  zkb: { hash: `hash${index}` },
}));

async function installLosses(page: Page) {
  await page.route('https://zkillboard.com/api/losses/**', (route) =>
    route.fulfill({ json: LOSSES })
  );
  await page.route(/\/killmails\/(\d+)\/hash\d+/, (route) => {
    const id = Number(/killmails\/(\d+)/.exec(route.request().url())![1]);
    return route.fulfill({ json: LOSSES.find((loss) => loss.killmail_id === id) });
  });
}

for (const [label, viewport] of [
  ['desktop', DESKTOP],
  ['mobile', PHONE],
] as const) {
  test(`popular fit killmail, ${label}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await hideSandboxNoise(page);
    await openWorld(page, './ships/fittings', { warm: false, before: installLosses });
    await page.getByPlaceholder('Search by name or hull…').first().fill('Drake');
    const hull = page.getByRole('button', { name: /^Drake\b/ }).first();
    if (label === 'desktop') await hull.hover();
    else await hull.click();
    const link = page.getByRole('button', { name: 'Killmail' }).first();
    await link.waitFor({ timeout: 60_000 });
    await link.scrollIntoViewIfNeeded();
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${OUT}/rows-${label}.png`, scale: 'css' });
    await link.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Open in Fittings' }).waitFor({
      timeout: 60_000,
    });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${OUT}/killmail-${label}.png`, scale: 'css' });
  });
}
