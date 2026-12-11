import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { HOUR_MS } from '../../../../src/lib/age';
import { hideSandboxNoise } from '../kit/recorder';
import { ALLIANCE, CORPORATION } from '../world/cast';
import { worldNow } from '../world/clock';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7304-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;

function war(id: number, enemy: number, startsInHours: number, ours: 'defender' | 'aggressor') {
  const now = worldNow();
  const us = { corporationId: CORPORATION.id, iskDestroyed: 0, shipsKilled: 0 };
  const them = { corporationId: enemy, iskDestroyed: 0, shipsKilled: 0 };
  return {
    id,
    declared: now - 30 * HOUR_MS,
    started: now + startsInHours * HOUR_MS,
    mutual: false,
    openForAllies: false,
    aggressor: ours === 'aggressor' ? us : them,
    defender: ours === 'aggressor' ? them : us,
    allies: [],
  };
}

const allianceWar = () => ({
  ...war(900, 92_000_003, -6, 'defender'),
  defender: { allianceId: ALLIANCE.id, iskDestroyed: 0, shipsKilled: 0 },
});

async function open(page: Page, info: string, wars: unknown[]) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, `./overview?info=${info}`, {
    warm: false,
    before: async (p: Page) => {
      await p.route('https://data.neocomdesk.com/active-wars/**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ updatedAt: worldNow() - 2 * HOUR_MS, wars }),
        })
      );
    },
  });
  await page.getByText('Founder').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
}

async function shot(page: Page, state: string, before?: (p: Page) => Promise<void>) {
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(900);
    await before?.(page);
    await page.getByText('Founder').first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/${state}-${name}.png`, scale: 'css' });
  }
}

const corp = `corporation-${CORPORATION.id}`;
const five = () => [1, 2, 3, 4, 5].map((n) => war(n, 92_000_000 + n, -6, 'aggressor'));

test('corporation, one active and one pending', async ({ page }) => {
  await open(page, corp, [war(1, 92_000_001, -6, 'aggressor'), war(2, 92_000_002, 5, 'defender')]);
  await shot(page, '01-corp-active-pending');
});

test('corporation, five wars', async ({ page }) => {
  await open(page, corp, five());
  await shot(page, '02-corp-five-wars');
});

test('corporation, five wars opened', async ({ page }) => {
  await open(page, corp, five());
  await shot(page, '03-corp-five-wars-opened', async (p) => {
    const more = p.getByRole('button', { name: '+2 more' });
    if (await more.isVisible()) await more.click();
  });
});

test('alliance at war', async ({ page }) => {
  await open(page, `alliance-${ALLIANCE.id}`, [allianceWar()]);
  await shot(page, '04-alliance');
});

test('corporation, no open wars', async ({ page }) => {
  await open(page, corp, []);
  await shot(page, '05-corp-no-wars');
});
