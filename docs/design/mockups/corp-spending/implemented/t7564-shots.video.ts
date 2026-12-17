import { test, type Page, type Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { DAY_MS } from '../../../../src/lib/age';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7564-shots';
mkdirSync(OUT, { recursive: true });

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
    body: JSON.stringify(body),
  });

const when = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();

const BUYS: [number, number, number, number][] = [
  [4247, 6200, 25_000, 3],
  [4247, 5100, 26_000, 12],
  [4246, 4800, 24_000, 21],
  [4051, 3000, 25_500, 27],
  [4247, 4000, 24_500, 36],
  [4246, 3900, 25_000, 48],
  [34, 9_000_000, 5.2, 5],
  [35, 2_500_000, 12, 16],
  [34, 6_000_000, 5, 40],
  [24702, 1, 410_000_000, 9],
  [24702, 1, 405_000_000, 44],
  [2048, 12, 1_900_000, 7],
  [12076, 8, 750_000, 19],
  [2048, 10, 1_850_000, 38],
  [4247, 3000, 24_000, 55],
  [34, 4_000_000, 5, 58],
  [24702, 1, 400_000_000, 61],
];

const TRANSACTIONS = BUYS.map(([typeId, quantity, unitPrice, days], i) => ({
  transaction_id: 7_564_000 + i,
  date: when(days),
  type_id: typeId,
  unit_price: unitPrice,
  quantity,
  is_buy: true,
  client_id: 90000001,
  location_id: 60003760,
  journal_ref_id: 7_564_100 + i,
}));

const FEES: [string, number, number][] = [
  ['industry_job_tax', -64_000_000, 4],
  ['industry_job_tax', -52_000_000, 14],
  ['industry_job_tax', -30_000_000, 39],
  ['brokers_fee', -18_000_000, 6],
  ['brokers_fee', -22_000_000, 33],
  ['transaction_tax', -41_000_000, 6],
  ['office_rental_fee', -95_000_000, 10],
  ['office_rental_fee', -95_000_000, 40],
  ['contract_price', -260_000_000, 11],
  ['contract_price', -140_000_000, 45],
  ['player_donation', -300_000_000, 8],
  ['player_donation', -150_000_000, 22],
  ['player_donation', -90_000_000, 50],
  ['industry_job_tax', -20_000_000, 56],
  ['office_rental_fee', -90_000_000, 62],
];

const JOURNAL = [
  ...FEES.map(([ref, amount, days], i) => ({
    id: 7_564_300 + i,
    date: when(days),
    ref_type: ref,
    amount,
    balance: 12_400_000_000,
    description: 'x',
    first_party_id: 90000001,
    second_party_id: 98000001,
  })),
  ...TRANSACTIONS.map((t) => ({
    id: t.journal_ref_id,
    date: t.date,
    ref_type: 'market_transaction',
    amount: -t.unit_price * t.quantity,
    balance: 12_400_000_000,
    description: 'x',
  })),
].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

async function open(page: Page, path: string, settings: { key: string; value: unknown }[] = []) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, path, {
    overview: false,
    settings,
    before: async (p) => {
      await p.route(/esi\.evetech\.net\/characters\/\d+\/roles/, (r) =>
        json(r, { roles: ['Director', 'Accountant'] })
      );
      await p.route(/esi\.evetech\.net\/.*corporations\/\d+\/wallets\/1\/journal/, (r) =>
        json(r, JOURNAL)
      );
      await p.route(/esi\.evetech\.net\/.*corporations\/\d+\/wallets\/1\/transactions/, (r) =>
        json(r, TRANSACTIONS)
      );
    },
  });
}

const layout = (view: string, size: 'S' | 'M' | 'L' | 'F') => ({
  key: 'sync.corpOverviewLayout',
  value: {
    version: 1,
    widgets: [
      { id: 'w0', kind: 'corpWallet', size, view, scope: 'header', show: 'spending' },
      ...Array.from({ length: { S: 3, M: 2, L: 1, F: 0 }[size] ?? 0 }, (_, i) => ({
        id: `f${i}`,
        kind: 'corpWallet',
        size,
        view: 'number',
        scope: 'header',
      })),
    ],
  },
});

async function openSource(page: Page, path: string) {
  await open(page, path);
  const open_ = page.getByRole('button', { name: 'Where the ISK went' });
  await open_.waitFor({ timeout: 90_000 });
  await open_.click();
  await page.getByRole('button', { name: 'By source' }).click();
  await page.getByRole('region', { name: 'Spending by source' }).waitFor();
  await page.getByText('Fuel blocks').first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
}

for (const [name, viewport, path] of [
  ['source-1440', DESKTOP, './corp/wallet'],
  ['source-390', PHONE, './corp/wallet'],
  ['source-all-1440', DESKTOP, './corp/wallet?division=all'],
] as const) {
  test(`slide-over ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openSource(page, path);
    await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
  });
}

for (const [name, viewport] of [
  ['type-1440', DESKTOP],
  ['type-390', PHONE],
] as const) {
  test(`slide-over ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, './corp/wallet');
    const trigger = page.getByRole('button', { name: 'Where the ISK went' });
    await trigger.waitFor({ timeout: 90_000 });
    await trigger.click();
    await page.getByRole('table', { name: 'Where the ISK went' }).waitFor();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
  });
}

for (const view of ['number', 'chart', 'table']) {
  for (const size of ['S', 'M', 'L', 'F'] as const) {
    test(`widget ${view} ${size}`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await open(page, './corp', [layout(view, size)]);
      await page.waitForTimeout(8000);
      await page.screenshot({ path: `${OUT}/widget-${view}-${size}-1440.png`, scale: 'css' });
    });
  }
  test(`widget ${view} phone`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await open(page, './corp', [layout(view, 'M')]);
    await page.waitForTimeout(8000);
    await page.screenshot({ path: `${OUT}/widget-${view}-390.png`, scale: 'css' });
  });
}
