import { test, type Page, type Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { DAY_MS, HOUR_MS } from '../../../../src/lib/age';
import { utcDay } from '../../../../src/engine/localDay';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, MIRA, STATION_PLACE, STATIONS, SYSTEMS } from '../world/cast';
import { T } from '../world/catalog';
import { worldNow } from '../world/clock';
import { OWN_ORDERS, ownPrice } from '../world/market';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7366-shots';
mkdirSync(OUT, { recursive: true });

const WIDTHS = { w1920: 1920, w1440: 1440, w768: 768, w390: 390 } as const;
const ROWS = 200;

const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
    body: JSON.stringify(body),
  });

const iso = (offsetMs: number) => new Date(worldNow() + offsetMs).toISOString();

const JOB_KINDS: [number, number, number][] = [
  [24703, T.hurricane, 1],
  [691, T.rifter, 1],
  [17479, T.retriever, 1],
  [3842, T.largeShieldExtenderII, 3],
  [2739, T.nanitePaste, 5],
  [11288, T.capBooster400, 8],
];

function deliveredJobs() {
  return Array.from({ length: ROWS }, (_, i) => {
    const [bp, product, activity] = JOB_KINDS[i % JOB_KINDS.length];
    return {
      job_id: 900_000 + i,
      activity_id: activity,
      blueprint_id: 2_200_000_000 + i,
      blueprint_type_id: bp,
      facility_id: STATIONS.tunttaras,
      station_id: STATIONS.tunttaras,
      output_location_id: STATIONS.tunttaras,
      runs: 1 + (i % 20),
      ...(activity === 8 ? { successful_runs: i % 3 } : {}),
      start_date: iso(-(i + 2) * 6 * HOUR_MS),
      end_date: iso(-(i + 1) * 6 * HOUR_MS),
      status: 'delivered',
      cost: 220_000 + i * 1_000,
      licensed_runs: 10,
      product_type_id: product,
    };
  });
}

function manyOrders() {
  const arden = OWN_ORDERS.filter((spec) => spec.owner === ARDEN.id);
  return Array.from({ length: ROWS }, (_, i) => {
    const spec = arden[i % arden.length];
    return {
      order_id: 6_300_000_000 + i,
      type_id: spec.typeId,
      region_id: STATION_PLACE[spec.station]?.regionId ?? 10000002,
      location_id: spec.station,
      is_buy_order: spec.buy ?? false,
      is_corporation: false,
      price: ownPrice(spec),
      volume_total: spec.total,
      volume_remain: spec.remain,
      min_volume: 1,
      issued: iso(-(spec.ageHours + i) * HOUR_MS),
      duration: 90,
      range: spec.buy ? 'station' : 'region',
    };
  });
}

function manyContacts() {
  return Array.from({ length: ROWS }, (_, i) => ({
    contact_id: 91_000_000 + i,
    contact_type: 'character',
    standing: [-10, -5, 0, 5, 10][i % 5],
    ...(i % 7 === 0 ? { is_watched: true } : {}),
  }));
}

function longLedger() {
  const systems = [SYSTEMS.nourvukaiken, SYSTEMS.tunttaras, SYSTEMS.sarekuwa];
  const rows: unknown[] = [];
  for (let back = 0; back < 70; back += 1) {
    systems.forEach((system, index) => {
      rows.push({
        date: utcDay(worldNow() - back * DAY_MS),
        quantity: 9_000 + back * 37 + index * 410,
        solar_system_id: system,
        type_id: [T.veldspar, T.scordite, T.pyroxeres][index],
      });
    });
  }
  return rows;
}

async function open(page: Page, path: string, active: 'arden' | 'mira') {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, path, {
    active,
    warm: false,
    before: async (p: Page) => {
      const esi = (endpoint: string) =>
        new RegExp(`^https://esi\\.evetech\\.net/${endpoint}/?(\\?|$)`);
      await p.route(esi(`characters/${MIRA.id}/industry/jobs`), (r) => json(r, deliveredJobs()));
      await p.route(esi(`characters/${MIRA.id}/mining`), (r) => json(r, longLedger()));
      await p.route(esi(`characters/${ARDEN.id}/orders`), (r) => json(r, manyOrders()));
      await p.route(esi(`characters/${ARDEN.id}/contacts`), (r) => json(r, manyContacts()));
    },
  });
}

async function shots(page: Page, state: string, ready: (p: Page) => Promise<void>) {
  for (const [name, width] of Object.entries(WIDTHS)) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1200);
    await ready(page);
    await page.screenshot({ path: `${OUT}/${state}-${name}.png`, scale: 'css' });
    if (width === 1440 || width === 390) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${OUT}/${state}-${name}-bottom.png`, scale: 'css' });
    }
  }
}

const tableReady = (p: Page) => p.waitForTimeout(500);

test('job history', async ({ page }) => {
  await open(page, './industry?jobs.view=history', 'mira');
  await page.waitForTimeout(6000);
  await shots(page, '01-job-history', tableReady);
});

test('open orders', async ({ page }) => {
  await open(page, './market/orders?orders.view=all', 'arden');
  await page.waitForTimeout(8000);
  await shots(page, '02-open-orders', tableReady);
});

test('contacts', async ({ page }) => {
  await open(page, './contacts', 'arden');
  await page.waitForTimeout(6000);
  await shots(page, '03-contacts', tableReady);
});

test('mining overview', async ({ page }) => {
  await open(page, './mining', 'mira');
  await page.waitForTimeout(8000);
  await page
    .getByRole('radio', { name: '90d' })
    .or(page.getByRole('button', { name: '90d' }))
    .first()
    .click();
  await page.waitForTimeout(3000);
  await shots(page, '04-mining-overview', tableReady);
});
