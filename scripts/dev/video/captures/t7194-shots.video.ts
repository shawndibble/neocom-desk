import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7194-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;

const EVENING_UTC = [
  14, 18, 22, 20, 12, 6, 3, 2, 1, 1, 0, 1, 2, 3, 3, 4, 5, 6, 7, 8, 9, 12, 14, 15,
];
const QUIET_UTC = Array.from({ length: 24 }, () => 0);

function stats(hours: number[]) {
  const activity: Record<string, number[]> = {};
  for (let day = 0; day < 7; day += 1)
    activity[day] = hours.map((n) => Math.round(n / 7) + (n > 0 ? 1 : 0));
  return {
    type: 'solarSystemID',
    activepvp: {
      kills: { count: 312 },
      characters: { count: 87 },
      corporations: { count: 31 },
      alliances: { count: 12 },
      ships: { count: 64 },
    },
    soloRatio: 38,
    avgGangSize: 4.2,
    activity,
    months: {},
  };
}

async function open(page: Page, hours: number[], settings: { key: string; value: unknown }[]) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './travel/map?system=30001376&info=place-30001376', {
    settings,
    warm: false,
    before: async (p: Page) => {
      await p.route('https://zkillboard.com/api/stats/solarSystemID/**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify(stats(hours)),
        })
      );
    },
  });
  await page.getByText("When it's active").first().waitFor({ timeout: 60_000 });
  await page.getByText("When it's active").first().scrollIntoViewIfNeeded();
}

async function setHours(page: Page, start: number, end: number) {
  await page.setViewportSize(SIZES.desktop);
  await page.getByRole('button', { name: 'Edit play hours' }).click();
  await page
    .getByRole('dialog', { name: 'Edit play hours' })
    .locator('select')
    .nth(0)
    .selectOption(String(start));
  await page
    .getByRole('dialog', { name: 'Edit play hours' })
    .locator('select')
    .nth(1)
    .selectOption(String(end));
  await page.keyboard.press('Escape');
  await page.getByText('not set').waitFor({ state: 'detached' });
  await page.waitForTimeout(400);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
}

async function shot(page: Page, state: string, before?: (p: Page) => Promise<void>) {
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(900);
    await before?.(page);
    await page.getByText("When it's active").first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/${state}-${name}.png`, scale: 'css' });
  }
}

const eve = { key: 'timeFormat', value: 'eve' };

test('local, no play hours', async ({ page }) => {
  await open(page, EVENING_UTC, []);
  await shot(page, '01-local-no-hours');
});

test('editor open', async ({ page }) => {
  await open(page, EVENING_UTC, []);
  await shot(page, '02-editor', async (p) => {
    if (!(await p.getByRole('dialog', { name: 'Edit play hours' }).isVisible()))
      await p.getByRole('button', { name: 'Edit play hours' }).click();
    await p.waitForTimeout(400);
  });
});

test('play hours set', async ({ page }) => {
  await open(page, EVENING_UTC, []);
  await setHours(page, 19, 23);
  await shot(page, '03-hours-set');
});

test('eve time', async ({ page }) => {
  await open(page, EVENING_UTC, [eve]);
  await setHours(page, 19, 23);
  await shot(page, '04-eve-time');
});

test('midnight wrap', async ({ page }) => {
  await open(page, EVENING_UTC, []);
  await setHours(page, 22, 2);
  await shot(page, '05-midnight-wrap');
});

test('no activity', async ({ page }) => {
  await open(page, QUIET_UTC, []);
  await setHours(page, 19, 23);
  await shot(page, '06-no-activity');
});
