import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/killmail-everywhere-shots';
mkdirSync(OUT, { recursive: true });

const PILOT = 95000009;
const NAMES: Record<number, string> = {
  95000009: 'Ilsa Morrow',
  95000002: 'Mira Talvos',
  98000001: 'Brave Little Miners',
  98000002: 'Outer Ring Wardens',
  30000142: 'Jita',
};

const kill = (id: number, minutesAgo: number, ship: number, value: number) => ({
  killmail_id: id,
  killmail_time: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  solar_system_id: 30000142,
  victim: {
    ship_type_id: ship,
    character_id: PILOT,
    corporation_id: 98000001,
    damage_taken: 4200,
    items:
      ship === 670 ? [] : [{ item_type_id: 2410, flag: 27, quantity_destroyed: 1, singleton: 0 }],
  },
  attackers: [
    {
      character_id: 95000002,
      corporation_id: 98000002,
      ship_type_id: 621,
      weapon_type_id: 2410,
      damage_done: 4200,
      final_blow: true,
    },
  ],
  zkb: { hash: `hash${id}`, totalValue: value, npc: false, locationID: 50001248 },
});

const KILLS = [
  kill(902, 7, 670, 10_000),
  kill(901, 13, 24698, 56_500_000),
  kill(900, 41, 626, 27_100_000),
];

async function install(page: Page) {
  await page.route(/\/universe\/names/, (route) =>
    route.fulfill({
      json: (route.request().postDataJSON() as number[]).map((id) => ({
        id,
        name: NAMES[id] ?? `Entity ${id}`,
        category: id === 30000142 ? 'solar_system' : 'character',
      })),
    })
  );
  await page.route('https://zkillboard.com/api/**', (route) => {
    const url = route.request().url();
    if (/\/stats\//.test(url)) return route.fulfill({ json: {} });
    const one = /killID\/(\d+)/.exec(url);
    if (one) return route.fulfill({ json: KILLS.filter((k) => k.killmail_id === Number(one[1])) });
    if (/\/kills\/characterID/.test(url)) return route.fulfill({ json: [] });
    return route.fulfill({ json: KILLS });
  });
  await page.route(/\/killmails\/(\d+)\//, (route) => {
    const id = Number(/killmails\/(\d+)/.exec(route.request().url())![1]);
    return route.fulfill({ json: KILLS.find((k) => k.killmail_id === id) });
  });
}

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 960 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`pilot killmails, ${label}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await hideSandboxNoise(page);
    await openWorld(page, `./travel/pilot?pilot=${PILOT}`, { warm: false, before: install });
    const list = page.getByRole('list', { name: 'Recent kills and losses' });
    await list.waitFor({ timeout: 90_000 });
    await list.scrollIntoViewIfNeeded();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${OUT}/pilot-list-${label}.png`, scale: 'css' });
    await list.getByRole('button').nth(0).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Open in Fittings' }).waitFor({
      timeout: 60_000,
    });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${OUT}/pilot-killmail-${label}.png`, scale: 'css' });
  });

  test(`route safety kills, ${label}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await hideSandboxNoise(page);
    await openWorld(page, './travel/route?from=30000142&to=30000144', {
      warm: false,
      before: install,
    });
    const count = page.getByRole('button', { name: /kill/i }).filter({ hasText: /kill/i }).first();
    await count.waitFor({ timeout: 90_000 });
    await count.click();
    await page.getByRole('dialog').waitFor();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${OUT}/route-kills-${label}.png`, scale: 'css' });
  });
}
