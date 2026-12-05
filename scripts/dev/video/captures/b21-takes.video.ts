import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { openB21 } from '../scenes/b21-ship-tree/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/b21';
mkdirSync(ROOT, { recursive: true });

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

test('B21 take', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openB21(page, './ships/tree', { warm: true });
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: /^fit/i }).click();
  await page.waitForTimeout(800);
  await page.mouse.move(820, 520);
  for (let i = 0; i < 4; i += 1) {
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(2500);
  await record(page, 'take1', async (t) => {
    t.mark('l1', 'Caldari tree for Mira');
    await t.hold(1100, 'start');
    await t.glidePoint(800, 480, 'drift-1', 1000);
    await t.hold(300, 'tree-hold');
    t.mark('l2', 'legend');
    await t.glide(page.getByText('Mastery V'), 'to-legend', 1000);
    await t.hold(800, 'legend-hold');
    await t.glide(page.getByText("can't fly yet"), 'to-cantfly', 600);
    await t.hold(300, 'cantfly-hold');
    t.mark('grid', 'faction grid');
    await t.click(page.getByRole('button', { name: 'Gallente Federation' }), 'gallente', 1000);
    await t.hold(1500, 'gallente-hold');
    await t.click(page.getByRole('button', { name: 'Caldari State' }), 'caldari', 900);
    await t.hold(1000, 'caldari-hold');
    t.mark('l3', 'hover a hull');
    await t.glide(page.getByRole('button', { name: /^Caracal Navy Issue/ }), 'to-hull', 1000);
    await t.hold(1700, 'hover-card');
    t.mark('slash', 'press slash');
    await t.key('/', 'slash');
    await t.hold(300, 'slash-focus');
    await t.type('Bustard', 'type-bustard');
    await t.hold(500, 'typed');
    await t.key('Enter', 'enter');
    t.mark('l4', 'hull info');
    await t.hold(1200, 'bustard-open');
    await t.click(page.getByRole('button', { name: /^Crane/ }), 'crane', 1000);
    await t.hold(1800, 'crane-info');
    await t.click(page.getByRole('tab', { name: 'Fitting', exact: true }), 'fitting-tab', 900);
    await t.hold(1600, 'fitting-hold');
    t.mark('l5', 'skills and mastery');
    await t.key('/', 'slash-2');
    await t.hold(400, 'slash-2-focus');
    await t.type('Drake', 'type-drake');
    await t.hold(500, 'typed-drake');
    await t.key('Enter', 'enter-2');
    await t.hold(800, 'drake-open');
    await t.click(
      page.getByRole('tab', { name: 'Skills & Mastery', exact: true }),
      'skills-tab',
      900
    );
    await t.hold(1000, 'skills-hold');
    await t.click(page.getByRole('button', { name: /add tier I to plan/i }), 'add-tier', 1000);
    t.mark('toast', 'added to plan');
    await t.hold(1700, 'toast-hold');
    t.mark('l6', 'blueprint');
    await t.click(page.getByRole('tab', { name: 'Blueprint', exact: true }), 'bp-tab', 900);
    await t.hold(2200, 'bp-hold');
    t.mark('l7', 'ladder');
    await t.click(page.getByRole('button', { name: /^close/i }).first(), 'close-info', 900);
    await t.hold(600, 'closed');
    await t.click(page.getByRole('button', { name: 'Ladder' }), 'ladder', 900);
    await t.hold(1300, 'ladder-hold');
    t.mark('filter', 'filters');
    await t.click(page.getByRole('button', { name: /^Filters/ }), 'filters', 900);
    await t.hold(600, 'filters-open');
    await t.click(page.getByText(/^Can fly \d+/), 'can-fly', 800);
    t.mark('filtered', 'can fly only');
    await t.hold(2600, 'filtered-hold');
  });
});
