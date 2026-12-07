import { test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { openV10, v10State } from '../scenes/v10-moving-house/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v10';
mkdirSync(ROOT, { recursive: true });
const ONLY = (process.env.V10_ONLY ?? '').split(',').filter(Boolean);
const on = (id: string) => ONLY.length === 0 || ONLY.includes(id);

const BOTANE_HERE = { systemId: 30002661, stationId: null, structureId: 1_040_200_300_401 };

const watch = (page: Page) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
};

const record = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  await placePointer(page, 720, 520);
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

const mainText = async (page: Page) =>
  (await page.locator('main').innerText()).replace(/\n+/g, ' | ').replace(/\t/g, ' ');

const dump = async (page: Page, label: string, from = 0, len = 3000) =>
  console.log(label, (await mainText(page)).slice(from, from + len));

const scrollTo = async (page: Page, target: Locator, block: ScrollLogicalPosition = 'center') => {
  await target.evaluate((el, b) => el.scrollIntoView({ block: b, behavior: 'smooth' }), block);
  await page.waitForTimeout(1300);
};

const hoverHold = async (t: Take, target: Locator, name: string, hold: number, glide = 1000) => {
  await t.glide(target, `${name}:glide`, glide);
  await t.hold(hold, `${name}:hold`);
};

const stagePlan = async (page: Page, untickMastodon: boolean) => {
  await page
    .getByRole('checkbox', { name: /Dodixie 9/ })
    .first()
    .check();
  await page
    .getByRole('checkbox', { name: /Botane/ })
    .first()
    .check();
  if (untickMastodon) await unticktMastodonNow(page);
  await page
    .getByRole('button', { name: /Pick a system/i })
    .first()
    .click();
  await page.keyboard.type('3ZTV', { delay: 40 });
  await page.waitForTimeout(1200);
  await page
    .getByRole('option', { name: /3ZTV-V/ })
    .first()
    .click();
  await page.getByRole('button', { name: /show plan/i }).click();
  await page.getByText('Hauler', { exact: true }).first().waitFor({ timeout: 40_000 });
  await page.waitForTimeout(3000);
  await page
    .getByRole('radio', { name: /Mastodon/ })
    .first()
    .check();
  await page.getByRole('textbox', { name: /cap per haul/i }).click();
  await page.keyboard.type('1500000000', { delay: 30 });
  await page.waitForTimeout(3000);
};

const unticktMastodonNow = async (page: Page) => {
  await page.getByRole('button', { name: /^Arden Kessil, Dodixie 9/ }).click();
  await page.waitForTimeout(800);
  await page
    .getByText('Mastodon', { exact: true })
    .first()
    .evaluate((el) => {
      let node: Element | null = el;
      while (node && node.querySelectorAll('input[type=checkbox]').length !== 1)
        node = node.parentElement;
      node?.querySelector('input[type=checkbox]')?.setAttribute('data-pick', 'mastodon');
    });
  await page.locator('[data-pick=mastodon]').uncheck();
  await page.waitForTimeout(500);
};

if (on('ch02'))
  test('V10 ch02-assets', async ({ page }) => {
    watch(page);
    await hideSandboxNoise(page);
    await openV10(page, './assets?chars=all');
    await page
      .getByText(/Dodixie 9/)
      .first()
      .waitFor({ timeout: 40_000 });
    await page.waitForTimeout(4000);
    await page.getByRole('tab', { name: /^Ships/ }).click();
    await page.waitForTimeout(4000);
    await page.getByRole('tab', { name: /^Items/ }).click();
    await page.waitForTimeout(3000);
    await record(page, 'ch02-assets', async (t) => {
      t.mark('assets', 'Assets Items, all characters: every station with its worth');
      await t.hold(4500, 'assets-hold');
      t.mark('sort', 'sort menu');
      await t.click(page.getByRole('combobox', { name: /sort/i }).first(), 'sort-open');
      await t.hold(1200, 'sort-menu');
      t.mark('by-jumps', 'Jumps away');
      await t.click(page.getByRole('option', { name: /jumps away/i }).first(), 'sort-jumps');
      await t.hold(3000, 'by-jumps-hold');
      t.mark('dodixie', 'Dodixie 0 jumps');
      await hoverHold(t, page.getByText(/^Dodixie 9/).first(), 'dodixie', 2500);
      t.mark('botane', 'Botane 1 jump');
      await hoverHold(t, page.getByText(/^Botane - Corner Store/).first(), 'botane', 3000);
      t.mark('jita', 'Jita 4 12 jumps');
      await hoverHold(t, page.getByText(/^Jita 4/).first(), 'jita', 3500);
      t.mark('ships', 'Ships tab');
      await t.click(page.getByRole('tab', { name: /^Ships/ }), 'ships-tab');
      await t.hold(3500, 'ships-hold');
      t.mark('mastodon', 'Mastodon docked in Dodixie');
      await hoverHold(t, page.getByText(/Mastodon/).first(), 'mastodon', 3500);
      t.mark('thanatos', "Tobin's Thanatos in lowsec");
      await hoverHold(t, page.getByText(/Thanatos/).first(), 'thanatos', 4500);
    });
  });

if (on('ch03'))
  test('V10 ch03-below', async ({ page }) => {
    watch(page);
    await hideSandboxNoise(page);
    await openV10(page, './contracts', { warm: false });
    await page.waitForTimeout(5000);
    await page.getByRole('tab', { name: /item search/i }).click();
    await page.waitForTimeout(4000);
    await page
      .getByRole('button', { name: /below market/i })
      .first()
      .click();
    await page.waitForTimeout(9000);
    await page
      .getByRole('button', { name: /below market/i })
      .first()
      .click();
    await page.waitForTimeout(2000);
    await page.getByRole('tab', { name: /my contracts/i }).click();
    await page.waitForTimeout(3000);
    await record(page, 'ch03-below', async (t) => {
      await t.hold(2000, 'start');
      await t.click(page.getByRole('tab', { name: /item search/i }), 'item-search');
      await t.hold(2500, 'item-search-hold');
      t.mark('below', 'Below market chip');
      await t.click(page.getByRole('button', { name: /below market/i }).first(), 'below-click');
      await page
        .getByText(/Vexor Navy Issue/)
        .first()
        .waitFor({ timeout: 30_000 });
      await t.hold(3500, 'below-hold');
      await t.click(page.getByRole('button', { name: /filter/i }).first(), 'filter-open');
      await t.hold(1000, 'filter-menu');
      await t.click(page.getByText('Any distance', { exact: true }).first(), 'distance');
      await t.hold(900, 'distance-menu');
      t.mark('five-jumps', 'Within 5 jumps');
      await t.click(page.getByRole('option', { name: /within 5 jumps/i }).first(), 'five');
      await page
        .getByText(/Vexor Navy Issue/)
        .first()
        .waitFor({ timeout: 30_000 });
      await t.hold(3500, 'five-hold');
      t.mark('vexor', 'Vexor Navy Issue row, Dodixie');
      await hoverHold(t, page.getByText(/Vexor Navy Issue/).first(), 'vexor', 4500);
      t.mark('vexor-detail', 'contract detail');
      await t.click(page.getByText(/Vexor Navy Issue/).first(), 'vexor-open');
      await t.hold(6000, 'vexor-detail-hold');
    });
  });

if (on('ch04'))
  test('V10 ch04-move', async ({ page }) => {
    watch(page);
    await hideSandboxNoise(page);
    await openV10(page, './assets/move?chars=all', { state: { vexor: true } });
    await page.waitForTimeout(5000);
    await record(page, 'ch04-move', async (t) => {
      t.mark('picker', 'Move picker: every pickup with its security');
      await t.hold(2500, 'picker-hold');
      t.mark('security', 'security badges');
      await hoverHold(
        t,
        page.getByRole('button', { name: /^Arden Kessil, Dodixie 9/ }),
        'dodixie-sec',
        1200
      );
      t.mark('old-man-star', 'Old Man Star 0.3 lowsec, Tobin');
      await hoverHold(
        t,
        page.getByRole('button', { name: /^Tobin Raske, Old Man Star/ }),
        'oms',
        4000
      );
      t.mark('ticked', 'Dodixie and Botane ticked, Mastodon unticked');
      await t.click(
        page.getByRole('checkbox', { name: /Dodixie 9.*Arden/ }).first(),
        'tick-dodixie'
      );
      await t.hold(900, 'tick-dodixie-hold');
      await t.click(page.getByRole('checkbox', { name: /Botane/ }).first(), 'tick-botane');
      await t.hold(1500, 'tick-botane-hold');
      await t.click(
        page.getByRole('button', { name: /^Arden Kessil, Dodixie 9/ }),
        'expand-dodixie'
      );
      await t.hold(1000, 'expanded');
      await page
        .getByText('Mastodon', { exact: true })
        .first()
        .evaluate((el) => {
          let node: Element | null = el;
          while (node && node.querySelectorAll('input[type=checkbox]').length !== 1)
            node = node.parentElement;
          node?.querySelector('input[type=checkbox]')?.setAttribute('data-pick', 'mastodon');
        });
      await t.click(page.locator('[data-pick=mastodon]'), 'untick-mastodon');
      await t.hold(2800, 'untick-hold');
      await t.click(
        page.getByRole('button', { name: /^Arden Kessil, Dodixie 9/ }),
        'collapse-dodixie'
      );
      await t.hold(1000, 'collapsed');
      t.mark('destination', '3ZTV-V - Lattice Hearth');
      await t.click(page.getByRole('button', { name: /Pick a system/i }).first(), 'pick-system');
      await t.hold(500, 'pick-system-open');
      await t.type('3ZTV', 'type-dest');
      await page
        .getByRole('option', { name: /3ZTV-V/ })
        .first()
        .waitFor();
      await t.hold(900, 'dest-options');
      await t.click(page.getByRole('option', { name: /3ZTV-V/ }).first(), 'dest-pick');
      await t.hold(2000, 'dest-hold');
      await t.click(page.getByRole('button', { name: /show plan/i }), 'show-plan');
      await page.getByText('Hauler', { exact: true }).first().waitFor({ timeout: 40_000 });
      await t.hold(1000, 'plan-settle');
      t.mark('haulers', 'every hauler I can fly with its trips');
      await t.hold(3500, 'haulers-hold');
      t.mark('mastodon', 'Mastodon picked');
      await t.click(page.getByRole('radio', { name: /Mastodon/ }).first(), 'pick-mastodon');
      await t.hold(1800, 'mastodon-hold');
      t.mark('cap', 'cap per haul 1500000000');
      await t.click(page.getByRole('textbox', { name: /cap per haul/i }), 'cap-click');
      await t.type('1500000000', 'cap-type');
      await t.hold(3000, 'cap-hold');
      await scrollTo(page, page.getByText(/Flying yourself/i).first(), 'start');
      await t.hold(1500, 'flying-hold');
      t.mark('pack-warning', 'rig warning on Pack it');
      await t.click(page.getByRole('button', { name: /pack it/i }).first(), 'pack-click');
      await t.hold(4500, 'pack-hold');
      await t.click(page.getByRole('button', { name: /cancel/i }), 'cancel');
      t.mark('fly-it', 'Vexor stays Fly it');
      await t.hold(2500, 'fly-it-hold');
      await scrollTo(page, page.getByText(/load into vexor/i).first(), 'center');
      t.mark('vexor-hold', 'Load into Vexor Navy Issue');
      await hoverHold(t, page.getByText(/load into vexor/i).first(), 'vexor-hold', 3000);
      t.mark('hauls', 'Mastodon hauls with cargo and worth');
      const hauls = page.getByText(/^haul \d of \d/i);
      const n = await hauls.count();
      for (let i = 0; i < n; i += 1) {
        await scrollTo(page, hauls.nth(i), 'center');
        await hoverHold(t, hauls.nth(i), `haul-${i + 1}`, 2200);
      }
      await t.hold(1500, 'end');
    });
    await dump(page, 'PLAN', 0, 4500);
  });

if (on('ch05'))
  test('V10 ch05-road', async ({ page }) => {
    watch(page);
    await hideSandboxNoise(page);
    await openV10(page, './assets/move?chars=all', { state: { vexor: true } });
    await page.waitForTimeout(5000);
    await stagePlan(page, true);
    await record(page, 'ch05-road', async (t) => {
      await t.hold(1500, 'start');
      await t.click(page.getByRole('button', { name: /show my route/i }), 'show-route');
      await page.getByText('Haul in progress').first().waitFor({ timeout: 40_000 });
      await t.hold(1500, 'route-settle');
      await scrollTo(page, page.getByText('Haul in progress').first(), 'start');
      t.mark('legs', 'Haul in progress: legs, load Dodixie, load Botane, long run, back');
      await t.hold(3500, 'legs-hold');
      const legs = page.getByText(/^(Travel to|Haul to|Return to|Back to)/);
      console.log('LEGS', await legs.allInnerTexts());
      await scrollTo(page, page.getByText(/^Load 0\.27/).first(), 'start');
      const strip = page.getByLabel(/lowest security/).nth(2);
      await scrollTo(page, strip, 'center');
      t.mark('long-run', 'Haul to 3ZTV-V: 30 jumps, 20 nullsec systems');
      await hoverHold(t, strip, 'long-run-strip', 2500);
      const box = (await strip.boundingBox())!;
      t.mark('strip', 'tooltip: system, security, ship and pod kills last hour');
      await t.glidePoint(box.x + box.width * 0.94, box.y + box.height / 2, 'strip-cell', 1000);
      await t.hold(3500, 'strip-tip');
      await scrollTo(page, page.getByText('Haul in progress').first(), 'start');
      await t.hold(800, 'top');
      t.mark('trip-waypoints', 'Set Waypoints for This Trip');
      await hoverHold(
        t,
        page.getByRole('button', { name: /set waypoints for this trip/i }),
        'trip-wp-hover',
        1200
      );
      await t.click(
        page.getByRole('button', { name: /set waypoints for this trip/i }),
        'trip-wp-click'
      );
      await t.hold(4500, 'trip-wp-done');
      console.log('WPCALLS', JSON.stringify(v10State.waypointCalls));
      await t.click(page.getByRole('button', { name: /mark done/i }).first(), 'mark-done-1');
      await t.hold(2500, 'leg1-done');
      v10State.here = BOTANE_HERE;
      await t.click(page.getByRole('tab', { name: /^Items/ }), 'tab-items');
      await t.hold(1500, 'items-hop');
      await t.click(page.getByRole('tab', { name: /^Move/ }), 'tab-move');
      await page
        .getByText(/ends \(Botane/)
        .first()
        .waitFor({ timeout: 60_000 });
      t.mark('at-botane', 'Botane leg ends here: Mark it done?');
      await hoverHold(t, page.getByText(/ends \(Botane/).first(), 'at-botane-hold', 1000);
      await t.hold(4500, 'at-botane-read');
    });
    await dump(page, 'HAUL', 0, 3500);
  });

if (on('ch06'))
  test('V10 ch06-courier', async ({ page }) => {
    watch(page);
    await hideSandboxNoise(page);
    await openV10(page, './contracts/courier', {
      warm: false,
      state: { vexor: true, here: BOTANE_HERE },
    });
    await page.getByRole('tab', { name: /courier/i }).click();
    await page.waitForTimeout(9000);
    await record(page, 'ch06-courier', async (t) => {
      t.mark('courier', 'Courier tab: public courier contracts ranked by isk per jump');
      await t.hold(2500, 'courier-hold');
      await t.click(page.getByRole('button', { name: /filter/i }).first(), 'filter-open');
      await t.hold(1000, 'filter-menu');
      t.mark('volume', 'Max volume 39800 m3');
      await t.click(page.getByPlaceholder(/max volume/i), 'volume-click');
      await t.type('39800', 'volume-type');
      await t.hold(3000, 'volume-hold');
      const balle = page.getByRole('row').filter({ hasText: 'Balle' }).first();
      t.mark('balle', 'top row Dodixie to Balle');
      await hoverHold(t, balle, 'balle', 1500);
      t.mark('gank', 'Gank gate cue');
      await hoverHold(t, page.getByText('Gank gate').first(), 'gank', 3000);
      await t.click(balle, 'balle-open', 1000, 400);
      await t.hold(4500, 'balle-detail');
      await t.click(page.getByRole('button', { name: /^close/i }).first(), 'balle-close');
      await t.hold(1200, 'balle-closed');
      t.mark('eglennaert', 'Eglennaert row: 2.4x going rate');
      const egl = page
        .getByRole('row')
        .filter({ hasText: /Dodixie.*Eglennaert/ })
        .first();
      await t.click(egl, 'egl-open', 1000, 400);
      await t.hold(4000, 'egl-detail');
      t.mark('reverse', 'reverse lane hauls');
      await hoverHold(t, page.getByText(/run the reverse lane/i).first(), 'reverse-link', 3000);
      await t.click(page.getByText(/run the reverse lane/i).first(), 'reverse-click');
      await t.hold(4000, 'reverse-hold');
    });
    await dump(page, 'COURIER', 0, 2500);
  });

if (on('ch07'))
  test('V10 ch07-shortcut', async ({ page }) => {
    watch(page);
    await hideSandboxNoise(page);
    await openV10(page, './travel/route?from=30002659&stops=30004628', { warmAssets: false });
    await page.waitForTimeout(9000);
    const ship = page.getByLabel('Route ship').first();
    await ship.click();
    await page
      .getByRole('option', { name: /Mastodon/ })
      .first()
      .click();
    await page.waitForTimeout(3000);
    await page.getByRole('button', { name: /more route options/i }).click();
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: /more route options/i }).click();
    await page.waitForTimeout(500);
    await page.mouse.move(720, 300);
    await page.evaluate(() => window.scrollTo(0, 0));
    await record(page, 'ch07-shortcut', async (t) => {
      t.mark('gates', 'Dodixie to 3ZTV-V by gate, 31 jumps, Mastodon route ship');
      await t.hold(2500, 'gates-hold');
      await hoverHold(t, page.getByText('Shorter', { exact: true }).first(), 'shorter-card', 2000);
      t.mark('thera', 'Route through Thera / Turnur on');
      await t.click(page.getByLabel(/Route through Thera/i).first(), 'thera-click');
      await t.hold(1500, 'thera-settle');
      t.mark('ways', 'Ways to fly: Via Thera 9 jumps');
      await scrollTo(page, page.getByText(/ways to fly/i).first(), 'start');
      await hoverHold(t, page.getByText(/ways to fly/i).first(), 'ways', 3500);
      await t.click(page.getByRole('button', { name: /more route options/i }), 'more-options');
      await t.hold(600, 'more-open');
      t.mark('min-life', 'Skip holes with under 3 hours left');
      await t.click(page.getByLabel(/Skip holes with under/i).first(), 'min-life-click');
      await page.keyboard.press('Control+A');
      await t.type('3', 'min-life-type');
      await page.keyboard.press('Tab');
      await t.hold(3000, 'min-life-hold');
      t.mark('ansiblex', 'Ansiblex found by structure search');
      await t.click(page.getByRole('button', { name: /manage/i }).first(), 'manage-click');
      await t.hold(1500, 'manage-open');
      await t.click(page.getByRole('button', { name: /find ansiblex/i }).first(), 'find-ansiblex');
      await t.hold(3500, 'ansiblex-found');
      await page.keyboard.press('Escape');
      await t.hold(1000, 'dialog-closed');
      await t.click(page.getByLabel(/Use jump bridges/i).first(), 'bridges-click');
      await scrollTo(page, page.getByText(/ways to fly/i).first(), 'start');
      await t.hold(3000, 'both-hold');
      t.mark('pick-thera', 'Via Thera picked');
      await t.click(page.getByText('Via Thera', { exact: true }).first(), 'pick-thera-click');
      await t.hold(2500, 'pick-thera-hold');
      t.mark('waypoints', 'Set waypoints in game');
      const wp = page.getByRole('button', { name: /set waypoints in game/i });
      await hoverHold(t, wp, 'wp-hover', 900);
      await t.click(wp, 'wp-click');
      await t.hold(5000, 'wp-hold');
      await dump(page, 'WAYS', 0, 600);
      console.log('WPCALLS', JSON.stringify(v10State.waypointCalls));
    });
  });

if (on('ch08'))
  test('V10 ch08-carrier', async ({ page }) => {
    watch(page);
    await hideSandboxNoise(page);
    await openV10(page, './travel/route?from=30005000&stops=30004628', {
      active: 'tobin',
      warmAssets: false,
    });
    await page.waitForTimeout(9000);
    console.log('JUMPBOX', await page.getByLabel(/Allow jump drive legs/i).count());
    await record(page, 'ch08-carrier', async (t) => {
      await t.hold(2500, 'start');
      t.mark('route-ship', 'Route ship Thanatos');
      await t.click(page.getByLabel('Route ship').first(), 'ship-open');
      await t.hold(800, 'ship-menu');
      await t.click(page.getByRole('option', { name: /Thanatos/ }).first(), 'ship-pick');
      await t.hold(2500, 'ship-hold');
      await t.click(page.getByRole('button', { name: /more route options/i }), 'more-options');
      await t.hold(1000, 'more-open');
      t.mark('allow-jumps', 'Allow jump drive legs');
      await t.click(page.getByLabel(/Allow jump drive legs/i).first(), 'allow-click');
      await t.hold(2500, 'allow-hold');
      const use = page.getByRole('button', { name: /Use Jump drive/i }).first();
      await t.click(use, 'use-jump');
      t.mark('jump-legs', 'Jump drive legs: ly, isotopes, fatigue');
      const card = page.getByText(/^Jump drive$/).first();
      await scrollTo(page, card, 'center');
      await hoverHold(t, card, 'jump-card', 4000);
      t.mark('skills', 'Jump Drive Calibration 4 and Jump Fuel Conservation 4 from Tobin');
      await scrollTo(page, page.getByText(/Jump Drive Calibration/i).first(), 'center');
      await hoverHold(t, page.getByText(/Jump Drive Calibration/i).first(), 'skills-hint', 3000);
      await scrollTo(
        page,
        page
          .getByRole('row')
          .filter({ hasText: /Ladistier/ })
          .first(),
        'center'
      );
      t.mark('dock-icon', 'dock icon tooltip on a landing');
      await hoverHold(
        t,
        page
          .getByRole('row')
          .filter({ hasText: /Ladistier/ })
          .first()
          .getByLabel(/^Dock: /),
        'dock-icon',
        4000
      );
      t.mark('waits', 'wait 6m and wait 7m rows');
      await hoverHold(t, page.getByText('wait 6m').first(), 'wait-6', 3000);
      await hoverHold(t, page.getByText('wait 7m').first(), 'wait-7', 2500);
      await scrollTo(page, page.getByText('Land where I can dock').first(), 'center');
      t.mark('docks-rule', 'Land where I can dock');
      await hoverHold(t, page.getByText('Land where I can dock').first(), 'docks-rule', 3500);
      await scrollTo(page, card, 'center');
      t.mark('home', 'jump card again, calm hold');
      await hoverHold(t, card, 'home', 6000);
    });
  });

const STOCK_LIST = [
  'Nanite Repair Paste 6000',
  'Void M 100000',
  'Null M 150000',
  'Antimatter Charge M 150000',
  'Scourge Fury Heavy Missile 80000',
  'Nitrogen Fuel Block 2000',
  'Oxygen Isotopes 20000',
].join('\n');

if (on('ch09'))
  test('V10 ch09-stock', async ({ page }) => {
    watch(page);
    await hideSandboxNoise(page);
    await openV10(page, './market/stock', { state: { atHome: true }, warmAssets: false });
    await page.waitForTimeout(6000);
    await page
      .getByRole('button', { name: /new market/i })
      .first()
      .click();
    await page.waitForTimeout(1500);
    await page.getByLabel(/^Name/).first().fill('Lattice market');
    await page
      .getByPlaceholder(/Search stations and structures/i)
      .first()
      .click();
    await page.keyboard.type('Lattice', { delay: 40 });
    await page.waitForTimeout(2500);
    await page
      .getByRole('option', { name: /Lattice/ })
      .first()
      .click();
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: /^create$/i }).click();
    await page.waitForTimeout(5000);
    await record(page, 'ch09-stock', async (t) => {
      t.mark('stock', 'Market, Stock: Lattice market at 3ZTV-V');
      await t.hold(3000, 'stock-hold');
      await t.click(page.getByRole('button', { name: /actions for/i }).first(), 'actions-menu');
      await t.hold(900, 'actions-open');
      await t.click(page.getByRole('menuitem', { name: /paste/i }).first(), 'paste-item');
      await t.hold(1200, 'add-dialog');
      t.mark('paste', 'list pasted: nanite paste, ammo, fuel with targets');
      await page.getByRole('dialog').getByRole('textbox').fill(STOCK_LIST);
      await t.hold(4500, 'paste-hold');
      await t.click(page.getByRole('dialog').getByRole('button', { name: /^add$/i }), 'add-click');
      await page.getByText('Oxygen Isotopes').first().waitFor({ timeout: 30_000 });
      await t.hold(4000, 'result-settle');
      t.mark('result', 'most items OUT');
      await hoverHold(t, page.getByText(/^out$/i).first(), 'out-chip', 3500);
      t.mark('from-hangar', 'From hangar amounts');
      await hoverHold(t, page.getByText('9,000').first(), 'from-hangar-1', 2500);
      await hoverHold(t, page.getByText('60,000').first(), 'from-hangar-2', 2500);
      t.mark('to-buy', 'To buy or build total priced at Jita');
      await hoverHold(t, page.getByText(/to buy or build/i).first(), 'to-buy', 4500);
      await dump(page, 'STOCK', 0, 2200);
    });
  });
