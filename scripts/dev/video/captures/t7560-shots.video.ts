import { test, type Page, type Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { DAY_MS } from '../../../../src/lib/age';
import { CORPORATION } from '../world/cast';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7560-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;

const RAITARU = 35825;
const ATHANOR = 35835;
const FORGE_SYSTEM = 30001376;
const RAITARU_ID = 1_040_000_000_101;
const ATHANOR_ID = 1_040_000_000_102;
const BUSY_RAITARU_ID = 1_040_000_000_103;

const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();
const ago = (days: number) => iso(-days * DAY_MS);

const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
    body: JSON.stringify(body),
  });

const structure = (id: number, typeId: number, name: string, services: [string, string][]) => ({
  structure_id: id,
  corporation_id: CORPORATION.id,
  system_id: FORGE_SYSTEM,
  type_id: typeId,
  profile_id: 1,
  name,
  fuel_expires: iso(18 * DAY_MS),
  reinforce_hour: 18,
  state: 'shield_vulnerable',
  services: services.map(([n, state]) => ({ name: n, state })),
});

const STRUCTURES = [
  structure(RAITARU_ID, RAITARU, 'Nourvukaiken - Halcyon Works', [
    ['Manufacturing (Standard)', 'online'],
    ['Research', 'online'],
    ['Invention', 'online'],
  ]),
  structure(BUSY_RAITARU_ID, RAITARU, 'Nourvukaiken - Forge Annex', [
    ['Manufacturing (Standard)', 'online'],
    ['Research', 'online'],
  ]),
  structure(ATHANOR_ID, ATHANOR, 'Nourvukaiken - Moon Pot', [
    ['Moon Drilling', 'online'],
    ['Reprocessing', 'online'],
  ]),
];

const job = (n: number, facility: number, activity: number, daysAgo: number) => ({
  job_id: 7_560_000 + n,
  installer_id: 90000001,
  activity_id: activity,
  blueprint_id: n,
  blueprint_type_id: 1000 + n,
  blueprint_location_id: facility,
  output_location_id: facility,
  facility_id: facility,
  location_id: facility,
  runs: 2,
  start_date: ago(daysAgo),
  end_date: ago(daysAgo - 0.2),
  status: 'delivered',
});

const JOBS = [
  job(1, RAITARU_ID, 1, 2),
  job(2, RAITARU_ID, 1, 9),
  job(3, RAITARU_ID, 8, 5),
  job(4, BUSY_RAITARU_ID, 3, 4),
  job(5, BUSY_RAITARU_ID, 1, 3),
];

async function open(page: Page, path: string) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, path, {
    before: async (p) => {
      await p.route(/esi\.evetech\.net\/.*corporations\/\d+\/structures\/?(\?.*)?$/, (route) =>
        json(route, STRUCTURES)
      );
      await p.route(/esi\.evetech\.net\/.*corporations\/\d+\/industry\/jobs\/?(\?.*)?$/, (route) =>
        json(route, JOBS)
      );
    },
  });
}

async function shot(page: Page, state: string) {
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/${state}-${name}.png`, scale: 'css' });
  }
}

test('list with problems filter', async ({ page }) => {
  await open(page, './corp/structures?problems=1');
  await page.getByText('Halcyon Works').first().waitFor({ timeout: 90_000 });
  await shot(page, '01-problems-only');
});

test('detail with unused research lab', async ({ page }) => {
  await open(page, `./corp/structures?structure=${RAITARU_ID}`);
  await page.getByText('No jobs in 30 days').first().waitFor({ timeout: 90_000 });
  await shot(page, '02-detail-unused');
});
