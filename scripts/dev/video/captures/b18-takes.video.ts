import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { openB18 } from '../scenes/b18-stock/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/b18';
mkdirSync(ROOT, { recursive: true });

const PASTED = 'Ballistic Control System II 25\nVoid M 30000\nMedium Shield Extender II 24';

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

test('B18 take', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openB18(page, './market/stock', { alerts: true });
  await page.getByText('Home market').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(6000);
  await page.getByRole('button', { name: /^Alerts/ }).click();
  await page.getByRole('button', { name: 'Not now' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.waitForTimeout(2500);
  await record(page, 'take1', async (t) => {
    t.mark('l1', 'Home market table');
    await t.hold(1200, 'start');
    await t.glide(page.getByRole('button', { name: /^Low \d/ }), 'to-low', 1100);
    await t.hold(1500, 'low-hold');
    t.mark('l2', 'New market');
    await t.click(page.getByRole('button', { name: 'Actions for Home market' }), 'menu-open', 900);
    await t.click(page.getByRole('menuitem', { name: 'New market' }), 'new-market', 700);
    await t.hold(500, 'dialog');
    await t.click(page.getByLabel('Name'), 'name-click', 700);
    await t.type('Jita shelf', 'type-name');
    await t.click(page.getByLabel('Where is the market?'), 'place-click', 800);
    await t.hold(1100, 'places');
    await t.click(page.getByRole('option', { name: /Jita 4/ }), 'place-pick', 800);
    await t.hold(700, 'seed-hold');
    await t.glide(page.getByText(/Start with the 8 items/), 'to-seed', 800);
    await t.click(page.getByRole('button', { name: 'Create' }), 'create', 800);
    await t.hold(1500, 'created');
    await t.click(page.getByRole('link', { name: /All markets/ }), 'all-markets', 900);
    await t.hold(800, 'markets-list');
    await t.click(page.getByRole('link', { name: 'Home market' }), 'home-market', 900);
    t.mark('l3', 'target listed hangar');
    await t.hold(800, 'home-back');
    await t.glide(page.getByRole('columnheader', { name: /^Target/ }), 'to-target', 900);
    await t.hold(500, 'target-hold');
    await t.glide(page.getByRole('columnheader', { name: /^Listed/ }), 'to-listed', 700);
    await t.hold(500, 'listed-hold');
    await t.glide(page.getByRole('columnheader', { name: /^From hangar/ }), 'to-hangar', 700);
    await t.hold(900, 'hangar-hold');
    await t.glide(page.getByRole('button', { name: /^Out \d/ }), 'to-out', 900);
    await t.hold(1000, 'out-hold');
    t.mark('l4', 'ready to list');
    await t.click(page.getByRole('button', { name: /^Ready to list \d/ }), 'ready-chip', 900);
    await t.hold(1800, 'ready-hold');
    await t.click(page.getByRole('button', { name: /^All \d/ }), 'all-chip', 800);
    await t.glide(page.getByRole('columnheader', { name: /^Buy or build/ }), 'to-buy-col', 900);
    await t.hold(900, 'buy-col-hold');
    await t.glide(page.getByText('To buy or build').first(), 'to-to-buy', 900);
    await t.hold(1800, 'to-buy-hold');
    t.mark('l5', 'edit target');
    await t.click(
      page.getByRole('button', { name: /Edit stock target for Drake/ }),
      'edit-drake',
      1000
    );
    await page.keyboard.press('Control+a');
    await t.type('30', 'type-target');
    await t.key('Enter', 'target-enter');
    await t.hold(1000, 'target-set');
    await t.click(page.getByRole('button', { name: 'Add items' }), 'add-items', 900);
    await t.click(page.getByPlaceholder('Search items…'), 'search-click', 700);
    await t.type('Catalyst', 'type-item');
    await t.hold(600, 'search-results');
    await t.click(page.getByRole('option', { name: /^Catalyst/ }).first(), 'item-pick', 700);
    await t.click(page.getByLabel('Keep listed'), 'qty-click', 700);
    await t.type('40', 'type-qty');
    await t.click(page.getByRole('button', { name: 'Add', exact: true }), 'add-one', 800);
    await t.hold(800, 'added-one');
    await t.click(page.getByRole('button', { name: 'Done' }), 'add-done', 800);
    await t.click(page.getByRole('button', { name: 'Actions for Home market' }), 'menu-2', 900);
    await t.click(page.getByRole('menuitem', { name: 'Paste a list' }), 'paste-open', 700);
    await t.click(
      page.getByLabel('One item per line, with how many to keep listed'),
      'paste-focus',
      700
    );
    await page.keyboard.insertText(PASTED);
    t.mark('pasted', 'three lines pasted');
    await t.hold(1300, 'pasted-hold');
    await t.click(page.getByRole('button', { name: 'Add', exact: true }), 'paste-add', 800);
    await t.hold(1200, 'paste-added');
    t.mark('l6', 'Builder');
    await t.click(page.getByRole('button', { name: 'Builder' }), 'builder', 1000);
    await t.hold(1800, 'builder-hold');
    await t.glide(page.getByRole('button', { name: /^Add \d+ to a Build Group/ }), 'to-group', 900);
    t.mark('group', 'Add to Build Group');
    await t.hold(2000, 'group-hold');
    t.mark('l7', 'alerts');
    await t.click(page.getByRole('button', { name: /^Alerts/ }), 'bell', 1100);
    await t.hold(3000, 'alerts-hold');
  });
});
