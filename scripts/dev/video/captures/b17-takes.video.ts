import { test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { openB17 } from '../scenes/b17-wallet-journal/world';

test.setTimeout(3_000_000);
const HOLD_SCALE = Number(process.env.HOLD_SCALE ?? 0.6);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/b17';
mkdirSync(ROOT, { recursive: true });

const record = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  await placePointer(page, 1100, 560);
  const t = new Take(page, id, `${ROOT}/${id}`);
  const hold = t.hold.bind(t);
  t.hold = (ms: number, name?: string) => hold(Math.max(500, ms * HOLD_SCALE), name);
  await t.begin();
  try {
    await body(t);
  } catch (e) {
    await page.screenshot({ path: `${ROOT}/fail-${id}.png`, scale: 'css' }).catch(() => undefined);
    throw e;
  }
  const r = await t.finish();
  console.log('TAKE', id, r ? `${r.seconds.toFixed(1)}s ${r.frames} frames` : 'none');
};

const rightClick = async (t: Take, target: Locator, name: string, x: number) => {
  const box = (await target.boundingBox())!;
  const py = box.y + box.height / 2;
  await t.glidePoint(x, py, `${name}-glide`, 900);
  await t.page.waitForTimeout(350);
  await t.page.mouse.click(x, py, { button: 'right' });
};

test('B17 take', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openB17(page, './wallet/journal', { warm: false });
  await page.waitForTimeout(9000);
  await page.getByRole('button', { name: 'Where the ISK went' }).click();
  await page.waitForTimeout(6000);
  await page.getByRole('button', { name: 'Close' }).first().click();
  await page.waitForTimeout(2000);
  await record(page, 'take1', async (t) => {
    t.mark('l1', 'journal');
    await t.hold(1000, 'start');
    await t.glide(
      page.getByText('Agent mission reward', { exact: true }).first(),
      'to-reason',
      1000
    );
    await t.hold(1500, 'reason-hold');
    t.mark('l2', 'summary strip');
    await t.glide(page.getByText(/^In /).first(), 'to-in', 1000);
    await t.hold(1500, 'in-hold');
    await t.glide(page.getByText(/^Net /).first(), 'to-net', 800);
    await t.hold(1200, 'net-hold');
    await t.glide(
      page
        .getByText(/left out/)
        .locator('visible=true')
        .first(),
      'to-left-out',
      900
    );
    await t.hold(2200, 'left-out-hold');
    t.mark('l3', 'item, bounty, contract');
    await t.glide(
      page.getByRole('link', { name: 'Scourge Fury Heavy Missile' }).first(),
      'to-item',
      1000
    );
    t.mark('item-tip', 'item tooltip');
    await t.hold(2000, 'item-hold');
    await t.glide(
      page.getByText('Guristas ×14 · Serpentis ×6').locator('visible=true').first(),
      'to-bounty',
      900
    );
    await t.hold(2000, 'bounty-hold');
    await t.glide(
      page.getByRole('link', { name: 'Contract', exact: true }).first(),
      'to-contract',
      900
    );
    await t.hold(2000, 'contract-hold');
    t.mark('l4', 'search, type, dates');
    await t.glide(page.getByPlaceholder(/search description/i), 'to-search', 900);
    await t.hold(700, 'search-hold');
    await t.glide(page.getByRole('combobox').first(), 'to-type', 700);
    await t.hold(700, 'type-hold');
    await t.glide(page.getByRole('button', { name: 'Filters' }), 'to-filters', 700);
    await t.hold(800, 'filters-hold');
    t.mark('right-click', 'row menu');
    await rightClick(
      t,
      page.getByText('Bounty prizes: 20 kills').locator('visible=true').first(),
      'bounty-row',
      1300
    );
    await t.hold(1200, 'menu-open');
    await t.glide(page.getByText('Filter to this type', { exact: true }), 'to-filter-type', 700);
    await t.hold(700, 'filter-type-hold');
    await t.click(page.getByText('Filter to this type', { exact: true }), 'filter-type', 500);
    t.mark('filtered', 'filtered to bounty prizes');
    await t.hold(3000, 'filtered-hold');
    await t.click(page.getByRole('combobox').first(), 'clear-open', 900);
    await t.click(page.getByRole('option', { name: 'All types' }), 'clear-filter', 700);
    await t.hold(1500, 'cleared');
    t.mark('l5', 'breakdown');
    await t.click(page.getByRole('button', { name: 'Where the ISK went' }), 'open-breakdown', 900);
    await t.hold(2500, 'breakdown-hold');
    await t.click(page.getByText('By party', { exact: true }), 'by-party', 900);
    await t.hold(2000, 'party-hold');
    await t.click(page.getByText('By type', { exact: true }), 'by-type', 800);
    await t.hold(1500, 'type-back-hold');
    await t.glidePoint(1152, 252, 'to-day', 1000);
    await t.hold(1500, 'day-tip');
    t.mark('day-click', 'day clicked');
    await page.mouse.click(1152, 252);
    await t.hold(3000, 'day-hold');
    t.mark('l6', 'export');
    await t.click(page.getByRole('button', { name: 'Close' }).first(), 'close-panel', 900);
    await t.hold(800, 'closed');
    await t.click(page.getByRole('button', { name: /^export/i }).first(), 'export-open', 900);
    t.mark('export-menu', 'export menu');
    await t.hold(2500, 'export-hold');
  });
});
