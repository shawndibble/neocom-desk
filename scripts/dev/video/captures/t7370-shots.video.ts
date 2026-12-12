import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { HOUR_MS, MINUTE_MS } from '../../../../src/lib/age';
import { hideSandboxNoise } from '../kit/recorder';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7370-shots';
mkdirSync(OUT, { recursive: true });

const DESKTOP = { width: 1440, height: 960 };
const PHONE = { width: 390, height: 844 };
const SYSTEM = 30001376;
const URL = `./travel/map?system=${SYSTEM}&info=place-${SYSTEM}`;

const ROWS = {
  'universe-system-kills': [{ system_id: SYSTEM, ship_kills: 4, pod_kills: 1, npc_kills: 120 }],
  'universe-system-jumps': [{ system_id: SYSTEM, ship_jumps: 412 }],
};

async function seedActivity(page: Page, age: number) {
  const fetchedAt = (await page.evaluate(() => Date.now())) - age;
  await putRows(
    page,
    'esiCache',
    Object.entries(ROWS).map(([key, value]) => ({
      characterId: 0,
      key,
      value,
      fetchedAt,
      expiresAt: fetchedAt + HOUR_MS,
    }))
  );
  await putRows(
    page,
    'esiCacheMeta',
    Object.keys(ROWS).map((key) => ({
      characterId: 0,
      key,
      fetchedAt,
      expiresAt: fetchedAt + HOUR_MS,
    }))
  );
}

async function capture(page: Page, state: string) {
  for (const [name, size] of [
    ['desktop', DESKTOP],
    ['mobile', PHONE],
  ] as const) {
    await page.setViewportSize(size);
    const heading = page.getByRole('dialog').getByRole('heading', { name: 'Activity' });
    await heading.waitFor({ timeout: 90_000 });
    await heading.evaluate((node) => node.scrollIntoView({ block: 'start' }));
    await page.getByRole('dialog').getByText('412', { exact: true }).waitFor();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${OUT}/${state}-${name}.png`, scale: 'css' });
  }
}

for (const [state, age] of [
  ['fresh', 5 * MINUTE_MS],
  ['stale', 3 * HOUR_MS],
] as const) {
  test(`place info activity: ${state}`, async ({ page }) => {
    page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await page.setViewportSize(DESKTOP);
    await hideSandboxNoise(page);
    await openWorld(page, './overview', {
      warm: false,
      before: async (p) => {
        await p.route(/esi\.evetech\.net\/.*universe\/system_(kills|jumps)/, (route) =>
          route.fulfill({
            status: 503,
            contentType: 'application/json',
            headers: { 'access-control-allow-origin': '*' },
            body: '{"error":"down"}',
          })
        );
      },
    });
    await page.getByText('Arden Kessil').first().waitFor();
    await seedActivity(page, age);
    await page.goto(URL);
    await capture(page, state);
  });
}
