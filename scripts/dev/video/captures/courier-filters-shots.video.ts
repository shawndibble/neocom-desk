import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';
import { putRows } from '../world/seed';
import { DAY_MS } from '../../../../src/lib/age';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/courier-filters-shots';
mkdirSync(OUT, { recursive: true });

const JITA = 60003760;
const AMARR = 60008494;
const LOWSEC = 60000028;
const NULLSEC = 60000355;

const haul = (contractId: number, destinationLocationId: number, reward: number) => ({
  contractId,
  regionId: 10000002,
  originLocationId: JITA,
  destinationLocationId,
  reward,
  volume: 10_000,
  collateral: 100_000_000,
  daysToComplete: 5,
  dateExpired: Date.now() + 7 * DAY_MS,
});

const HAULS = [
  haul(5_000_001, AMARR, 30_000_000),
  haul(5_000_002, AMARR, 7_300_000),
  haul(5_000_003, AMARR, 6_800_000),
  haul(5_000_004, LOWSEC, 12_500_000),
  haul(5_000_005, NULLSEC, 45_000_000),
];

async function openCourier(page: Page): Promise<void> {
  await openWorld(page, './contracts', { systemId: 30000142, warm: false });
  await hideSandboxNoise(page);
  await putRows(page, 'esiCache', [
    {
      characterId: 0,
      key: 'publicCourierContracts',
      value: { rows: HAULS, lastSyncedAt: Date.now() },
      fetchedAt: Date.now(),
    },
  ]);
  await page.reload();
  await page.getByRole('main').getByRole('tab', { name: 'Courier' }).click();
  await page.getByRole('table', { name: 'Courier Contract Search' }).waitFor();
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.getByRole('button', { name: /^From system/ }).waitFor();
}

async function pickRange(page: Page, label: string, option: string): Promise<void> {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).click();
}

async function pickToSystem(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^To system/ }).click();
  await page.getByRole('dialog', { name: 'To system' }).locator('input').fill('Amarr');
  await page.getByRole('option', { name: 'Amarr', exact: true }).click();
  await pickRange(page, 'Delivery Range', 'Within 3 jumps');
  await pickRange(page, 'Pickup Range', 'Within 5 jumps');
}

for (const [suffix, width, height] of [
  ['desktop', 1440, 900],
  ['mobile', 390, 844],
] as const) {
  test(`courier filters ${suffix}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openCourier(page);
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${OUT}/all-systems-${suffix}.png` });
    await pickToSystem(page);
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${OUT}/to-system-${suffix}.png` });
  });
}
