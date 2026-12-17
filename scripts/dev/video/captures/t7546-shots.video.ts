import { readFileSync, mkdirSync } from 'node:fs';
import { test, type Page, type Route } from '@playwright/test';
import { hideSandboxNoise } from '../kit/recorder';
import { BASE_PRICE } from '../world/catalog';
import { UNTRADED_TYPES } from '../world/market';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7546-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;

const AMARR = 30002187;
const NEXUS_FREENET = 1000513;
const CRYO = 98990;
const TRUE_CRYO = 98991;
const KATTAR_TD_BPC = 98992;

for (const id of [CRYO, TRUE_CRYO, KATTAR_TD_BPC]) UNTRADED_TYPES.add(id);
Object.assign(BASE_PRICE, {
  98828: 42_000_000,
  98827: 18_000_000,
  98816: 55_000_000,
  98720: 9_000_000,
  98714: 5_000_000,
  98240: 1_200_000,
  98236: 900_000,
});

const SYSTEMS = JSON.parse(
  readFileSync(new URL('../../../../public/data/market/systems.json', import.meta.url), 'utf8')
) as { id: number }[];

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };
const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { ...ACAO, 'x-pages': '1' },
    body: JSON.stringify(body),
  });
const esi = (path: string) =>
  new RegExp(`^https://esi\\.evetech\\.net/(?:[^/]+/)?${path}/?(?:\\?.*)?$`);

const offer = (
  id: number,
  type: number,
  isk: number,
  items: [number, number][],
  lp = 0,
  qty = 1
) => ({
  offer_id: id,
  type_id: type,
  quantity: qty,
  lp_cost: lp,
  isk_cost: isk,
  required_items: items.map(([type_id, quantity]) => ({ type_id, quantity })),
});

const EVENT_OFFERS = [
  offer(97001, 98828, 1_500_000, [[CRYO, 600]]),
  offer(97002, 98827, 900_000, [[CRYO, 350]]),
  offer(97003, 98816, 2_000_000, [[CRYO, 900]]),
  offer(97004, 98720, 500_000, [[TRUE_CRYO, 40]]),
  offer(97005, 98714, 400_000, [[TRUE_CRYO, 25]]),
  offer(97006, 98240, 0, [[CRYO, 60]], 0, 3),
  offer(97007, 98236, 0, [[CRYO, 45]], 0, 3),
  offer(97008, KATTAR_TD_BPC, 0, [[CRYO, 2500]]),
  offer(97009, CRYO, 0, [[TRUE_CRYO, 1]], 0, 3),
];

const NAMES: Record<number, string> = {
  [CRYO]: 'Cryonic Component',
  [TRUE_CRYO]: 'True Cryonic Component',
  [KATTAR_TD_BPC]: "Kattar's Modified Tracking Disruptor Blueprint",
};

async function installEvent(page: Page) {
  await page.route(esi('universe/system_kills'), (route) =>
    json(
      route,
      SYSTEMS.map((s) => ({
        system_id: s.id,
        ship_kills: s.id % 11 === 0 ? 2 : 0,
        pod_kills: s.id % 33 === 0 ? 1 : 0,
        npc_kills: (s.id * 37) % 140,
      }))
    )
  );
  await page.route(esi('universe/system_jumps'), (route) =>
    json(
      route,
      SYSTEMS.map((s) => ({
        system_id: s.id,
        ship_jumps: s.id === AMARR ? 1840 : (s.id * 13) % 320,
      }))
    )
  );
  await page.route(esi(`loyalty/stores/${NEXUS_FREENET}/offers`), (route) =>
    json(route, EVENT_OFFERS)
  );
  await page.route(esi('loyalty/stores/1000035/offers'), (route) =>
    json(route, [
      offer(96001, 13249, 150_000, [], 1_100),
      offer(96002, 3137, 320_000, [], 2_400),
      offer(96003, 3125, 210_000, [], 1_700),
    ])
  );
  await page.route(esi(`corporations/${NEXUS_FREENET}`), (route) =>
    json(route, {
      name: 'Nexus FreeNet',
      ticker: 'NFN',
      member_count: 0,
      ceo_id: 1,
      tax_rate: 0,
    })
  );
  await page.route(esi('universe/names'), async (route) => {
    const ids = (route.request().postDataJSON() as number[]) ?? [];
    const ours = ids.filter((id) => NAMES[id] !== undefined);
    if (ours.length === 0) return route.fallback();
    return json(
      route,
      ours.map((id) => ({ id, name: NAMES[id], category: 'inventory_type' }))
    );
  });
}

async function open(page: Page, path: string, systemId?: number) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, path, { warm: false, systemId, before: installEvent });
}

async function shot(page: Page, name: string, size: keyof typeof SIZES) {
  await page.setViewportSize(SIZES[size]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${name}-${size}.png`, fullPage: false });
}

test('marked area on the Star Map', async ({ page }) => {
  await open(page, `./travel/map?colorBy=npcKills&area=${AMARR}`, 30002053);
  await page
    .getByText(/^Marked area: 2 jumps around Amarr/)
    .first()
    .waitFor({ timeout: 90_000 });
  for (const size of ['desktop', 'mobile'] as const) await shot(page, 'area-radius2', size);
});

test('marked area, 1 jump, colored by jumps', async ({ page }) => {
  await open(page, `./travel/map?colorBy=jumps&area=${AMARR}&areaJumps=1`, 30002053);
  await page
    .getByText(/^Marked area: 1 jump around Amarr/)
    .first()
    .waitFor({ timeout: 90_000 });
  for (const size of ['desktop', 'mobile'] as const) await shot(page, 'area-radius1-jumps', size);
});

test('numbers in every circle when zoomed in', async ({ page }) => {
  await open(page, `./travel/map?colorBy=npcKills&system=30002659`, 30002053);
  await page.getByRole('combobox', { name: 'Color by' }).waitFor({ timeout: 90_000 });
  await page.waitForTimeout(3000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  for (const size of ['desktop', 'mobile'] as const) await shot(page, 'map-numbers', size);
  await page.setViewportSize(SIZES.desktop);
  await page.getByRole('combobox', { name: 'Color by' }).click();
  await page.getByRole('option', { name: 'Security', exact: true }).click();
  await shot(page, 'map-numbers-security', 'desktop');
});

test('system menu offers Mark area', async ({ page }) => {
  await open(page, `./travel/map?system=${AMARR}`);
  await page.setViewportSize(SIZES.desktop);
  await page.waitForTimeout(3000);
  await page
    .getByRole('button', { name: /More actions/ })
    .first()
    .click();
  await page.getByRole('menuitem', { name: 'Mark area' }).hover();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/area-menu-desktop.png` });
});

test('event LP store paid in components', async ({ page }) => {
  await open(page, `./wallet/lp-store/${NEXUS_FREENET}`);
  await page
    .getByRole('button', { name: 'Worth / item', exact: true })
    .first()
    .waitFor({ timeout: 90_000 });
  for (const size of ['desktop', 'mobile'] as const) await shot(page, 'store-currency', size);

  await page.setViewportSize(SIZES.desktop);
  await page
    .getByRole('row', { name: /True Sansha Large Shield Extender/ })
    .first()
    .click();
  await shot(page, 'store-currency-detail', 'desktop');
});

test('ordinary LP store unchanged', async ({ page }) => {
  await open(page, './wallet/lp-store/1000035');
  await page.getByRole('table').first().waitFor({ timeout: 90_000 });
  await shot(page, 'store-ordinary', 'desktop');
});
