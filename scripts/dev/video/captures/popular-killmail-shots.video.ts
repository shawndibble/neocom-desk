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
const ammo = Array.from({ length: 6 }, (_, i) => ({
  item_type_id: 209,
  flag: 27 + i,
  [i === 0 ? 'quantity_dropped' : 'quantity_destroyed']: 30,
  singleton: 0,
}));
const dropped = (items: ReturnType<typeof rack>, ...flags: number[]) =>
  items.map(({ quantity_destroyed, ...rest }) => ({
    ...rest,
    [flags.includes(rest.flag) ? 'quantity_dropped' : 'quantity_destroyed']: quantity_destroyed,
  }));

const FITS = [
  [...rack(2410, 27, 6), ...shield, ...rack(22291, 11, 3), item(2456, 87, 5)],
  [...rack(2410, 27, 6), ...shield, item(2048, 11), ...rack(22291, 12, 2), item(2456, 87, 5)],
];

const attacker = (
  character_id: number,
  ship_type_id: number,
  weapon_type_id: number,
  damage_done: number,
  final_blow = false
) => ({
  character_id,
  corporation_id: 98000002,
  alliance_id: 99000002,
  ship_type_id,
  weapon_type_id,
  damage_done,
  final_blow,
});

const ATTACKERS = [
  attacker(95000002, 621, 2410, 21400),
  attacker(95000003, 587, 2456, 17950, true),
  attacker(95000004, 626, 2456, 8860),
];

const NAMES: Record<number, string> = {
  95000009: 'Ilsa Morrow',
  95000002: 'Mira Talvos',
  95000003: 'Koro Vance',
  95000004: 'Sel Harrane',
  98000001: 'Brave Little Miners',
  98000002: 'Outer Ring Wardens',
  99000001: 'Forge Cooperative',
  99000002: 'Night Watch Coalition',
  30000142: 'Jita',
};

const LOSSES = [0, 0, 0, 1].map((fit, index) => ({
  killmail_id: 1000 - index,
  killmail_time: new Date(Date.now() - (index * 26 + 6) * 3_600_000).toISOString(),
  solar_system_id: 30000142,
  victim: {
    ship_type_id: DRAKE,
    character_id: 95000009,
    corporation_id: 98000001,
    alliance_id: 99000001,
    damage_taken: 48210,
    items: [
      ...dropped(FITS[fit], 29, 31, 20),
      ...ammo,
      { item_type_id: 209, flag: 5, quantity_dropped: 400, singleton: 0 },
      { item_type_id: 209, flag: 5, quantity_destroyed: 600, singleton: 0 },
      { item_type_id: 2410, flag: 5, quantity_dropped: 2, singleton: 0 },
    ],
  },
  attackers: ATTACKERS,
  zkb: { hash: `hash${index}` },
}));

async function installLosses(page: Page) {
  await page.route(/\/universe\/names/, (route) =>
    route.fulfill({
      json: (route.request().postDataJSON() as number[]).map((id) => ({
        id,
        name: NAMES[id] ?? `Entity ${id}`,
        category: id === 30000142 ? 'solar_system' : 'character',
      })),
    })
  );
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

test('back walks the killmail chain one dialog at a time', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await hideSandboxNoise(page);
  await openWorld(page, './ships/fittings', { warm: false, before: installLosses });
  await page.getByPlaceholder('Search by name or hull…').first().fill('Drake');
  await page
    .getByRole('button', { name: /^Drake\b/ })
    .first()
    .hover();
  await page.getByRole('button', { name: 'Killmail' }).first().click();
  const dialog = page.getByRole('dialog').last();
  const back = dialog.getByRole('button', { name: 'Back', exact: true });
  const state = async (step: string) => {
    await page.waitForTimeout(2500);
    const titles = await page.getByRole('dialog').locator('header h2').allInnerTexts();
    const arrow = await back.count();
    const url = new URL(page.url());
    console.log(step, JSON.stringify({ titles, arrow, path: url.pathname + url.search }));
    await page.screenshot({ path: `${OUT}/back-${step}.png`, scale: 'css' });
  };
  await dialog.getByRole('button', { name: 'Open in Fittings' }).waitFor({ timeout: 60_000 });
  await state('1-popular-killmail');
  await dialog.locator('a[href*="info=character-"]').first().click();
  await state('2-pilot');
  const list = page.getByRole('list', { name: 'Recent kills and losses' });
  await list.getByRole('button').first().click({ timeout: 60_000 });
  await state('3-their-killmail');
  for (const step of ['4-back-to-pilot', '5-back-to-popular']) {
    await back.click();
    await state(step);
  }
  await dialog.locator('a[href*="info=character-"]').first().click();
  await state('6-pilot-again');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await state('7-closed-pilot');
  await page.goBack();
  await state('8-one-back-closes-popular');
});
