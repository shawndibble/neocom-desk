import { test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { openB15 } from '../scenes/b15-assets-items/world';

test.setTimeout(3_000_000);
const HOLD_SCALE = Number(process.env.HOLD_SCALE ?? 0.6);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/b15';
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

const rightClick = async (t: Take, target: Locator, name: string, x?: number) => {
  const box = (await target.boundingBox())!;
  const px = x ?? box.x + box.width / 2;
  const py = box.y + box.height / 2;
  await t.glidePoint(px, py, `${name}-glide`, 900);
  await t.page.waitForTimeout(350);
  await t.page.mouse.click(px, py, { button: 'right' });
};

test('B15 take', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openB15(page, './assets/items');
  await page.waitForTimeout(6000);
  const station = (name: string) => page.getByRole('link', { name });
  const NOUR = 'Nourvukaiken 3 - Caldari Navy Assembly Plant';
  await record(page, 'take1', async (t) => {
    t.mark('l1', 'locations');
    await t.hold(1000, 'start');
    await t.glide(page.getByText(/4 locations/i), 'to-total', 1000);
    await t.hold(1500, 'total-hold');
    await t.glide(page.getByText('3 jumps'), 'to-jumps', 900);
    await t.hold(1500, 'jumps-hold');
    t.mark('l2', 'right-click station');
    await rightClick(t, station('Jita 4 - Moon 4 - Caldari Navy Assembly Plant'), 'jita');
    t.mark('menu', 'station menu');
    await t.hold(1200, 'menu-open');
    await t.glide(page.getByText('Set waypoint in game', { exact: true }), 'to-destination', 700);
    await t.hold(800, 'destination-hold');
    await t.glide(page.getByText('Rename', { exact: true }), 'to-nickname', 600);
    await t.hold(800, 'nickname-hold');
    await t.click(page.getByText('Pin for this character', { exact: true }), 'pin', 700);
    t.mark('pinned', 'row pinned');
    await t.hold(2800, 'pinned-hold');
    t.mark('l3', 'open station');
    await t.click(station(NOUR), 'open-station', 900);
    await t.hold(2200, 'station-hold');
    await t.click(page.getByRole('link', { name: /Halcyon Drake 1/ }).first(), 'open-drake', 900);
    await t.hold(1800, 'drake-hold');
    await t.click(page.getByRole('link', { name: /Cargo Hold/ }), 'open-cargo', 900);
    t.mark('cargo', 'cargo hold');
    await t.hold(2500, 'cargo-hold');
    await t.click(page.getByRole('button', { name: 'Back one level' }), 'back-1', 900);
    await t.hold(1500, 'back-1-hold');
    await t.click(page.getByRole('button', { name: 'Back one level' }), 'back-2', 800);
    t.mark('back-at-station');
    await t.hold(1500, 'back-2-hold');
    t.mark('l4', 'search');
    await t.click(page.getByPlaceholder(/search items/i), 'search-click', 900);
    await t.type('Hobgoblin', 'type-hobgoblin');
    await t.hold(2500, 'results-hold');
    t.mark('picker', 'character picker');
    await t.click(
      page.getByRole('button', { name: /^(This|All) characters?/ }),
      'picker-open',
      900
    );
    await t.hold(900, 'picker-menu');
    await t.click(page.getByText(/^All characters/).first(), 'picker-all', 700);
    t.mark('alts', 'all characters results');
    await t.hold(3500, 'alts-hold');
    t.mark('l5', 'item right-click');
    await t.click(page.getByRole('button', { name: 'Clear search' }), 'clear-search', 900);
    await t.hold(1000, 'cleared');
    await t.click(
      page.getByRole('button', { name: /^(This|All) characters?/ }),
      'picker-open-2',
      900
    );
    await t.click(page.getByText('This character', { exact: true }).first(), 'picker-arden', 700);
    await t.hold(1000, 'arden-back');
    await rightClick(
      t,
      page.getByRole('link', { name: 'Ballistic Control System II' }).first(),
      'item',
      700
    );
    t.mark('item-menu', 'item menu');
    await t.hold(1200, 'item-menu-hold');
    await t.glide(page.getByText('View in Market', { exact: true }), 'to-market', 700);
    await t.hold(700, 'market-hold');
    await t.glide(page.getByRole('menuitem', { name: 'Track' }), 'to-track', 700);
    await t.hold(900, 'track-hold');
    await t.glide(page.getByRole('menuitem', { name: 'Build Plan' }), 'to-build', 600);
    await t.hold(600, 'build-hold');
    await t.glide(page.getByRole('menuitem', { name: 'Track' }), 'to-track-2', 600);
    await page.keyboard.press('ArrowRight');
    await t.hold(900, 'track-open');
    await t.glide(page.getByText('Set price alert', { exact: true }), 'to-alert', 700);
    await t.hold(700, 'alert-hold');
    await t.click(page.getByText('Add to Quickbar', { exact: true }), 'quickbar', 700);
    await t.hold(2000, 'quickbar-hold');
    t.mark('l6', 'category and tools');
    await t.click(page.getByLabel('Category'), 'category-open', 900);
    await t.hold(900, 'category-menu');
    await t.click(page.getByRole('button', { name: 'Select none' }), 'category-none', 700);
    await t.click(page.getByPlaceholder('Search categories'), 'category-search', 700);
    await t.type('Ship Equipment', 'type-category');
    await t.hold(700, 'category-typed');
    await t.click(page.getByText(/ship equipment/i).first(), 'category-pick', 700);
    await t.hold(800, 'category-picked');
    await t.key('Escape', 'category-close');
    await t.hold(2500, 'category-hold');
    await t.click(page.getByRole('button', { name: 'Tools' }), 'tools-open', 900);
    await t.hold(900, 'tools-menu');
    await t.click(page.getByText('All items', { exact: true }).first(), 'all-items', 700);
    await t.hold(1500, 'all-items-hold');
    await t.click(page.getByRole('combobox', { name: /sort/i }), 'sort-value', 900);
    await t.hold(700, 'sort-menu');
    await t.click(page.getByRole('option', { name: 'Value' }), 'sort-pick', 700);
    await t.hold(2200, 'sorted');
    await t.click(page.getByRole('button', { name: 'Tools' }), 'tools-open-2', 900);
    await t.click(page.getByText('Select', { exact: true }).first(), 'select-mode', 700);
    await t.hold(800, 'select-on');
    await t.click(page.getByRole('button', { name: 'Select all in view' }), 'select-all', 900);
    await t.hold(1200, 'ticked');
    await t.glide(page.getByRole('button', { name: 'Appraise' }), 'to-appraise', 900);
    t.mark('appraise');
    await t.hold(2500, 'appraise-hold');
  });
});
