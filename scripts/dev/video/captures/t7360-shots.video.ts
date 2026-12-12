import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { ORDER_SLOT_SKILLS, BASE_ORDER_SLOTS } from '../../../../src/engine/market/orderSlots';
import { hideSandboxNoise } from '../kit/recorder';
import { FORGE, JITA, RHEA, rheaSkills } from '../scenes/v12-trader-run/data';
import { openV12 } from '../scenes/v12-trader-run/world';

test.setTimeout(600_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7360-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;

function slotsTotal(): number {
  const levels = new Map(rheaSkills().skills.map((s) => [s.skill_id, s.trained_skill_level]));
  return ORDER_SLOT_SKILLS.reduce(
    (sum, { typeID, perLevel }) => sum + perLevel * (levels.get(typeID) ?? 0),
    BASE_ORDER_SLOTS
  );
}

const fullOrders = () =>
  Array.from({ length: slotsTotal() }, (_, i) => ({
    order_id: 7_360_000_000 + i,
    type_id: 34,
    region_id: FORGE,
    location_id: JITA,
    is_buy_order: false,
    is_corporation: false,
    price: 5,
    volume_total: 1000,
    volume_remain: 1000,
    min_volume: 1,
    issued: '2026-12-01T12:00:00Z',
    duration: 90,
    range: 'region',
  }));

async function open(page: Page) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openV12(page, './market/hauling?shape=loop&hubs=jita,amarr,dodixie', {
    state: 'haul',
    before: async (p) => {
      await p.route('https://esi.evetech.net/**', (route) => {
        const path = new URL(route.request().url()).pathname.replace(/^\/(latest|v\d+)/, '');
        if (path.replace(/\/$/, '') !== `/characters/${RHEA.id}/orders`) return route.fallback();
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
          body: JSON.stringify(fullOrders()),
        });
      });
    },
  });
  await page.getByText('empty · no free order slot').first().waitFor({ timeout: 90_000 });
  await page.waitForTimeout(1500);
}

async function shot(page: Page, state: string) {
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(1200);
    const desktop = name === 'desktop';
    await page.screenshot({ path: `${OUT}/${state}-${name}.png`, scale: 'css', fullPage: desktop });
  }
}

test('loop with no free order slots', async ({ page }) => {
  await open(page);
  await shot(page, '01-no-free-slots');
});

test('loop with no free order slots, Sell now fill on', async ({ page }) => {
  await open(page);
  await page.getByLabel('Fill the rest with Sell now items').check();
  await page.waitForTimeout(6000);
  await shot(page, '02-sell-now-fill-on');
});
