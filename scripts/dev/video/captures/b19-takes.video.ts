import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { openV12 } from '../scenes/v12-trader-run/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/b19';
mkdirSync(ROOT, { recursive: true });
const BAIT = 'Include Imperial Navy Radio M in the multibuy list';

const record = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  await placePointer(page, 1100, 560);
  const t = new Take(page, id, `${ROOT}/${id}`);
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

test('B19 take', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openV12(page, './market/hauling', { state: 'haul' });
  await page.getByRole('checkbox', { name: BAIT }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2500);
  await page.getByRole('checkbox', { name: BAIT }).uncheck();
  await page.waitForTimeout(3000);
  await record(page, 'take1', async (t) => {
    t.mark('l1', 'hauling table sorted by Profit');
    await t.hold(1200, 'start');
    await t.glide(
      page.getByRole('button', { name: 'Profit', exact: true }).first(),
      'to-profit',
      1000
    );
    await t.hold(1500, 'profit-hold');
    t.mark('l2', 'pickers');
    await t.click(page.getByLabel('To', { exact: true }), 'to-open', 900);
    await t.hold(1500, 'to-menu');
    await page.keyboard.press('Escape');
    await t.hold(500, 'to-closed');
    await t.click(page.getByLabel('How to sell'), 'sell-open', 800);
    await t.hold(1800, 'sell-menu');
    await page.keyboard.press('Escape');
    await t.hold(800, 'sell-closed');
    t.mark('l3', 'Sell and Days tips');
    await t.glide(page.getByRole('button', { name: 'About Sell order' }), 'to-sell-tip', 900);
    await t.hold(3000, 'sell-tip');
    await t.glide(page.getByRole('button', { name: 'About Days' }), 'to-days-tip', 800);
    await t.hold(2500, 'days-tip');
    t.mark('l4', 'ship and max spend');
    await t.click(page.getByRole('button', { name: 'Cargo space' }).first(), 'ship-open', 1000);
    await t.hold(1000, 'ship-menu');
    await t.click(page.getByPlaceholder('Search all ships…'), 'ship-search', 700);
    await t.type('Mastodon', 'type-mastodon');
    await t.hold(900, 'typed');
    await t.click(page.getByRole('button', { name: /Mastodon/ }).first(), 'ship-pick', 800);
    await t.hold(1500, 'ship-picked');
    await t.click(page.getByRole('button', { name: /filters/i }).first(), 'filters-open', 900);
    await t.hold(700, 'filters-menu');
    await t.click(page.getByLabel('Max spend'), 'spend-click', 700);
    await t.type('1000000000', 'type-spend');
    await page.keyboard.press('Enter');
    t.mark('spend', 'max spend set');
    await t.hold(2000, 'spend-hold');
    await t.click(page.getByRole('button', { name: /filters/i }).first(), 'filters-close', 900);
    await t.hold(1200, 'filters-closed');
    await t.glide(page.getByText(/^Profit per jump/).first(), 'to-per-jump', 1000);
    t.mark('rail', 'rail trip');
    await t.hold(2200, 'rail-hold');
    t.mark('l5', 'fill');
    await t.click(page.getByRole('button', { name: 'Find items to fill it' }), 'fill-click', 900);
    await t.hold(1500, 'fill-running');
    await page.getByRole('button', { name: /^Add \d/ }).waitFor({ timeout: 90_000 });
    t.mark('fill-found', 'fill results');
    await t.hold(3000, 'fill-hold');
    await t.click(page.getByRole('button', { name: /^Add \d/ }), 'fill-add', 900);
    await t.hold(2500, 'fill-added');
    t.mark('l6', 'item detail');
    await t.click(page.getByText('Imperial Navy Multifrequency M').first(), 'row-click', 1000);
    await t.hold(2500, 'detail');
    await t.glide(page.getByText(/^Pay at most$/i).first(), 'to-pay', 900);
    await t.hold(2500, 'pay-hold');
    await t.click(page.getByText(/^Show the math$/i).first(), 'math-click', 900);
    t.mark('math', 'the math');
    await t.hold(3500, 'math-hold');
    t.mark('l7', 'copy multibuy');
    await t.click(page.getByRole('button', { name: 'Copy multibuy list' }).first(), 'copy', 1000);
    t.mark('copied', 'Copied');
    await t.hold(2500, 'end');
  });
});
