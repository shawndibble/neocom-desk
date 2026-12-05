import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { openB14 } from '../scenes/b14-my-contracts/world';

test.setTimeout(3_000_000);
const HOLD_SCALE = Number(process.env.HOLD_SCALE ?? 0.6);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/b14';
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

test('B14 take', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openB14(page, './contracts/history', { warm: false });
  await page.waitForTimeout(6000);
  const chip = (name: string) => page.getByRole('button', { name, exact: true });
  await record(page, 'take1', async (t) => {
    t.mark('l1', 'table');
    await t.hold(1000, 'start');
    await t.glide(page.getByRole('button', { name: 'Mineral buyback' }).first(), 'to-top', 1200);
    await t.hold(2500, 'top-hold');
    await t.glide(page.getByRole('button', { name: 'Haul 1', exact: true }), 'to-haul', 900);
    await t.hold(1200, 'haul-hold');
    t.mark('l2', 'summary strip');
    await t.glide(page.getByText(/outstanding/).first(), 'to-outstanding', 1000);
    await t.hold(1500, 'outstanding-hold');
    await t.glide(page.getByText('To receive'), 'to-receive', 800);
    await t.hold(1500, 'receive-hold');
    await t.glide(page.getByText('To pay'), 'to-pay', 700);
    await t.hold(1500, 'pay-hold');
    await t.glide(page.getByText('Collateral locked'), 'to-collateral', 700);
    await t.hold(1800, 'collateral-hold');
    t.mark('l3', 'search and filter');
    await t.click(page.getByRole('button', { name: 'Filters' }), 'filters-open', 900);
    await t.hold(700, 'filters-menu');
    await t.click(chip('Outstanding'), 'chip-outstanding', 700);
    await t.hold(600, 'outstanding-set');
    await t.click(chip('Courier'), 'chip-courier', 600);
    await t.hold(1500, 'courier-set');
    await t.click(page.getByPlaceholder(/search issuer/i), 'search-click', 800);
    await t.type('Bram', 'type-bram');
    await t.hold(1500, 'bram-hold');
    await t.key('Control+a', 'select-all');
    await t.key('Backspace', 'clear');
    await t.hold(600, 'cleared');
    t.mark('l4', 'due');
    await t.click(chip('Outstanding'), 'chip-off-outstanding', 800);
    await t.click(chip('In Progress'), 'chip-in-progress', 600);
    await t.hold(800, 'in-progress-set');
    await t.glide(page.getByText(/^Due /).first(), 'to-due', 1000);
    await t.hold(2600, 'due-hold');
    t.mark('overdue');
    await t.glide(page.getByText(/^Overdue/).first(), 'to-overdue', 900);
    await t.hold(2800, 'overdue-hold');
    await t.click(chip('In Progress'), 'chip-off-progress', 800);
    await t.click(chip('Courier'), 'chip-off-courier', 600);
    await t.click(page.getByRole('button', { name: 'Filters' }), 'filters-close', 800);
    await t.hold(800, 'filters-closed');
    t.mark('l5', 'open contract');
    await t.click(
      page.getByRole('button', { name: 'Mineral buyback' }).first(),
      'open-contract',
      1000
    );
    await t.hold(2200, 'panel-open');
    await t.glide(page.getByText('Acceptor pays'), 'to-headline', 900);
    await t.hold(1200, 'headline-hold');
    await t.glide(page.getByText('Megacyte'), 'to-items', 900);
    await t.hold(1500, 'items-hold');
    await t.glide(page.getByText('Waiting', { exact: true }), 'to-timeline', 900);
    await t.hold(1500, 'timeline-hold');
    t.mark('l6', 'is it fair');
    await t.glide(page.getByText('Asking price'), 'to-asking', 900);
    await t.hold(2500, 'asking-hold');
    await t.glide(page.getByText('Difference'), 'to-difference', 700);
    await t.hold(2500, 'difference-hold');
    await t.click(page.getByRole('button', { name: 'Buy orders' }), 'flip-sell', 900);
    t.mark('sell-orders');
    await t.hold(2500, 'sell-hold');
    await t.click(page.getByRole('button', { name: /choose another Trade Hub/ }), 'hub-open', 900);
    await t.hold(1000, 'hub-menu');
    await t.click(page.getByRole('button', { name: 'Amarr VIII' }), 'hub-amarr', 700);
    t.mark('amarr');
    await t.hold(3000, 'amarr-hold');
    t.mark('l7', 'copy id');
    await t.click(page.getByRole('button', { name: 'Copy contract ID' }), 'copy-id', 900);
    t.mark('copied');
    await t.hold(1500, 'copied-hold');
    await t.glide(page.getByRole('button', { name: /open in eve/i }), 'to-open-eve', 900);
    await t.hold(1800, 'open-eve-hold');
    t.mark('l8', 'columns');
    await t.click(page.getByRole('button', { name: /^close/i }).first(), 'close-panel', 900);
    await t.hold(800, 'closed');
    await t.click(page.getByRole('button', { name: 'Columns' }), 'columns-open', 900);
    await t.hold(1000, 'columns-menu');
    await t.click(page.getByRole('menuitemcheckbox', { name: 'Issuer' }), 'untick-issuer', 700);
    await t.hold(1500, 'issuer-gone');
    await t.key('Escape', 'columns-close');
    await t.hold(500, 'columns-closed');
    await t.click(page.getByRole('button', { name: 'Export Contracts' }), 'export-open', 900);
    t.mark('export-menu');
    await t.hold(2500, 'export-hold');
  });
});
