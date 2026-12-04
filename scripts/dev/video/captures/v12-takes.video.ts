import { test, type Locator, type Page } from '@playwright/test';
import { clickHere, hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import {
  esiPosts,
  openV12,
  orderIdOfName,
  priceDrops,
  RHEA_OVERVIEW,
  scanDelay,
  seedUndercutSamples,
} from '../scenes/v12-trader-run/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v12';
const MASTODON_CARGO = {
  key: 'haulingCargo',
  value: { label: 'Mastodon', holds: [{ kind: 'general', capacityM3: 67000 }] },
};
const TX_COLUMNS = {
  key: 'marketTransactionsVisibleColumns',
  value: ['date', 'side', 'quantity', 'unitPrice', 'total', 'margin', 'marginPercent'],
};
const BAIT = 'Include Imperial Navy Radio M in the multibuy list';
const ACAO = { 'access-control-allow-origin': '*', 'x-pages': '1' };

class RetryTake extends Take {
  override async glide(target: Locator, name: string, ms = 1000): Promise<void> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await super.glide(target, name, ms);
      } catch (error) {
        if (attempt >= 3) throw error;
        await this.page.waitForTimeout(500);
      }
    }
  }
}

RetryTake.prototype.click = async function click(
  this: RetryTake,
  target: Locator,
  name: string,
  glideMs = 1000,
  hoverMs = 400
) {
  await this.glide(target, `${name}:glide`, glideMs);
  const box = await target.boundingBox();
  if (box) {
    await this.page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2 + 1);
    await this.page.waitForTimeout(150);
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  }
  await this.page.waitForTimeout(hoverMs * this.scale);
  (this as unknown as { beats: { name: string; kind: string; abs: number }[] }).beats.push({
    name,
    kind: 'click',
    abs: Date.now() / 1000,
  });
  await clickHere(this.page);
};

const take = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  await placePointer(page, 720, 520);
  const t = new RetryTake(page, id, `${ROOT}/${id}`);
  await t.begin();
  await body(t).catch(async (e) => {
    await page
      .screenshot({
        path: `/tmp/claude-0/-home-user/8fb7e037-b951-56f6-9ed1-ceb6558144fd/scratchpad/fail-${id}.png`,
      })
      .catch(() => undefined);
    throw e;
  });
  const r = await t.finish();
  console.log('TAKE', id, r ? `${r.seconds.toFixed(1)}s ${r.frames} frames` : 'none');
};

const hover = async (
  t: Take,
  page: Page,
  target: Locator,
  name: string,
  holdMs = 4000,
  note?: string
) => {
  await t.glide(target, name);
  const box = await target.boundingBox();
  if (box) {
    await page.waitForTimeout(250);
    await page.mouse.move(box.x + box.width / 2 + 3, box.y + box.height / 2 + 2);
    await page.waitForTimeout(250);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  }
  if (note) t.mark(name, note);
  await t.hold(holdMs, `${name}:hold`);
};

const hdr = (page: Page, name: RegExp) =>
  page.getByRole('columnheader', { name }).or(page.getByRole('button', { name })).first();

const watch = (page: Page) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
};

async function dangerMocks(page: Page) {
  await page.route(/esi\.evetech\.net\/.*universe\/system_kills/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: ACAO,
      body: JSON.stringify([{ system_id: 30002768, ship_kills: 4, pod_kills: 1, npc_kills: 0 }]),
    })
  );
  await page.route(/esi\.evetech\.net\/.*universe\/system_jumps/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: ACAO,
      body: JSON.stringify([
        { system_id: 30002768, ship_jumps: 212 },
        { system_id: 30000142, ship_jumps: 640 },
      ]),
    })
  );
  await page.route('https://zkillboard.com/api/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: '[]',
    })
  );
}

test('V12 ch02-gaps', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV12(page, './market/browser', { state: 'haul' });
  await page.waitForTimeout(8000);
  scanDelay.ms = 900;
  await take(page, 'ch02-gaps', async (t) => {
    await t.hold(1500, 'start');
    await t.click(page.getByRole('link', { name: /^hauling$/i }).first(), 'click-hauling');
    t.mark('hauling-open', 'Market, Hauling tab opens and the scan starts');
    await t.glide(page.getByRole('combobox').nth(0), 'glide-from');
    t.mark('lane', 'From Amarr, To Jita');
    await t.hold(900);
    await t.glide(page.getByRole('combobox').nth(1), 'glide-to');
    await t.hold(1200);
    await t.glide(page.getByRole('combobox').nth(3), 'glide-mode');
    t.mark('how-to-sell', 'How to sell: Sell order');
    await t.hold(2500);
    await page.getByRole('checkbox', { name: BAIT }).waitFor({ timeout: 60_000 });
    t.mark('scan-done', 'ranked list');
    await t.hold(3000);
    await t.glide(hdr(page, /buy now/i), 'glide-buy-now');
    t.mark('col-buy-now', 'Buy now column');
    await t.hold(2500);
    await t.glide(hdr(page, /^sell order/i), 'glide-sell-order');
    t.mark('col-sell-order', 'Sell order column');
    await t.hold(2500);
    await t.glide(hdr(page, /^profit/i), 'glide-profit');
    t.mark('col-profit', 'Profit column');
    await t.hold(3000);
    await hover(t, page, hdr(page, /^days/i), 'col-days', 3200, 'Days column header');
    await hover(
      t,
      page,
      page.getByRole('img', { name: /traded on \d+ of the last 30 days/i }).first(),
      'demand-mark',
      4000,
      'demand mark beside Days: Traded on N of the last 30 days'
    );
    await hover(
      t,
      page,
      page.getByText('Check history').first(),
      'check-history',
      4800,
      'Check history flag tooltip'
    );
    await t.glide(page.getByRole('checkbox', { name: BAIT }), 'glide-bait-checkbox');
    await t.hold(1500);
    await t.click(page.getByRole('checkbox', { name: BAIT }), 'click-skip-bait');
    t.mark('skip-it', 'bait row unticked');
    await t.hold(4500);
  });
});

async function haulPage(
  page: Page,
  options: { cargo?: boolean; spend?: boolean; fill?: boolean } = {}
) {
  await hideSandboxNoise(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openV12(page, `./market/hauling${options.spend ? '?spend=1000000000' : ''}`, {
    state: 'haul',
    settings: options.cargo ? [MASTODON_CARGO] : [],
  });
  await page.getByRole('checkbox', { name: BAIT }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2500);
  await page.getByRole('checkbox', { name: BAIT }).uncheck();
  if (options.fill) {
    await page.getByRole('button', { name: 'Find items to fill it' }).click();
    await page.getByRole('button', { name: /^Add \d/ }).waitFor({ timeout: 90_000 });
    await page.getByRole('button', { name: /^Add \d/ }).click();
    await page.waitForTimeout(1500);
  }
  await page.waitForTimeout(1500);
}

test('V12 ch03-ship', async ({ page }) => {
  watch(page);
  await haulPage(page);
  await take(page, 'ch03-ship', async (t) => {
    await t.hold(1500, 'start');
    await t.glide(page.getByRole('button', { name: 'Cargo space' }).first(), 'glide-ship');
    t.mark('next-my-ship', 'Your Ship button in the Trip panel');
    await t.hold(1500);
    await t.click(page.getByRole('button', { name: 'Cargo space' }).first(), 'click-ship');
    await t.hold(1200);
    await t.click(page.getByPlaceholder('Search all ships…'), 'click-search');
    await t.type('Mastodon', 'type-mastodon');
    t.mark('search-mastodon', 'ship search: Mastodon');
    await t.hold(1800);
    await t.click(page.getByRole('button', { name: /Mastodon/ }).first(), 'click-mastodon');
    await t.hold(1500);
    t.mark('hold-m3', 'Mastodon picked, hold m3 shown');
    await t.hold(3500);
    await t.glide(
      page
        .getByRole('columnheader', { name: /bring/i })
        .or(page.getByText(/^Bring$/i))
        .first(),
      'glide-bring'
    );
    t.mark('bring', 'Bring column and its quantities');
    await t.hold(4500);
    await t.glide(page.getByText(/m³ used/).first(), 'glide-limit-hold');
    t.mark('bring-limit', 'Trip panel: hold used and limit note');
    await t.hold(5000);
    await t.click(page.getByRole('button', { name: /filters/i }).first(), 'click-filters');
    await t.hold(1200);
    await t.click(page.getByLabel('Max spend'), 'click-max-spend');
    await t.type('1000000000', 'type-max-spend');
    await page.keyboard.press('Enter');
    t.mark('max-spend', 'Max spend 1,000,000,000 typed');
    await t.hold(3200);
    await t.click(page.getByRole('button', { name: /filters/i }).first(), 'click-filters-close');
    await t.hold(1500);
    await t.glide(page.getByText(/^Cargo value/).first(), 'glide-cargo-value');
    t.mark('trip-panel', 'Trip panel: hold, cargo value, profit, profit per jump');
    await t.hold(2500);
    await t.glide(page.getByText(/^Profit$/).last(), 'glide-profit');
    await t.hold(2200);
    await t.glide(page.getByText(/^Profit per jump/).first(), 'glide-per-jump');
    await t.hold(2500);
    await t.glide(page.getByText(/\d+ jumps? \(Prefer safer\)/).first(), 'glide-jumps');
    t.mark('jumps', '34 jumps (Prefer safer)');
    await t.hold(4000);
    await t.click(page.getByRole('button', { name: 'Find items to fill it' }), 'click-fill');
    t.mark('find-fill', 'Find items to fill it running');
    await t.hold(2000);
    await page.getByRole('button', { name: /^Add \d/ }).waitFor({ timeout: 90_000 });
    t.mark('fill-found', 'found items that fit the free space');
    await t.hold(4500);
    await t.click(page.getByRole('button', { name: /^Add \d/ }), 'click-add');
    t.mark('fill-added', 'fill items added to the trip');
    await t.hold(1500);
    await t.glide(page.getByText(/^Cargo value/).first(), 'glide-final-trip');
    t.mark('trip-final', 'updated Trip panel');
    await t.hold(5000);
  });
});

test('V12 ch03b-uedama', async ({ page }) => {
  watch(page);
  await dangerMocks(page);
  await haulPage(page, { cargo: true, spend: true });
  await page
    .getByRole('link', { name: /^travel$/i })
    .first()
    .click()
    .catch(() => undefined);
  await page.goto('./travel/route?from=30002187&stops=30000142');
  await page.waitForTimeout(9000);
  await page.goto('./market/hauling?spend=1000000000');
  await page.getByRole('checkbox', { name: BAIT }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2000);
  await page.getByRole('checkbox', { name: BAIT }).uncheck();
  await page.getByText('Imperial Navy Multifrequency M').first().click();
  await page.waitForTimeout(2500);
  await take(page, 'ch03b-uedama', async (t) => {
    await t.hold(1200, 'start');
    await t.click(page.getByRole('link', { name: 'Route safety' }).first(), 'click-route-safety');
    t.mark('route-safety', 'Route Safety opens for Amarr to Jita, Safer selected');
    await t.hold(3500);
    await hover(
      t,
      page,
      page.getByText('Uedama', { exact: true }).first(),
      'uedama',
      4500,
      'Uedama in the route list: Gank Chokepoint, 4 ship kills and 1 pod kill last hour'
    );
  });
});

test('V12 ch04-shop', async ({ page }) => {
  watch(page);
  await haulPage(page, { cargo: true, spend: true, fill: true });
  await take(page, 'ch04-shop', async (t) => {
    await t.hold(1500, 'start');
    await t.click(page.getByText('Imperial Navy Multifrequency M').first(), 'click-row');
    t.mark('select-row', 'row selected, price math panel');
    await t.hold(3000);
    await t.glide(page.getByText(/^Pay at most$/i).first(), 'glide-pay-at-most');
    t.mark('pay-at-most', 'Pay at most 673,900 each in Amarr');
    await t.hold(3500);
    await t.click(page.getByText(/^Show the math$/i).first(), 'click-show-math');
    t.mark('show-math', 'fees laid out: tax, broker fee, profit each');
    await t.hold(6000);
    await t.click(page.getByRole('button', { name: 'Copy multibuy list' }).first(), 'click-copy');
    t.mark('copied', 'Copy multibuy list, copied note');
    console.log('CLIP', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
    await t.hold(3500);
    await t.click(page.getByRole('button', { name: 'Hauling actions' }).first(), 'click-actions');
    await t.hold(1000);
    await t.click(page.getByRole('menuitem', { name: /Show multibuy list/ }), 'click-show-list');
    t.mark('multibuy-list', 'multibuy list text visible');
    await t.hold(6000);
  });
});

test('V12 ch05-slots', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV12(page, './market/orders', { state: 'evening' });
  await page.waitForTimeout(9000);
  await take(page, 'ch05-slots', async (t) => {
    await t.hold(2000, 'start');
    t.mark('fresh-orders', 'Market, Open: Nothing needs you, 13 healthy orders');
    await t.click(page.getByRole('button', { name: /^show$/i }).first(), 'click-show-healthy');
    t.mark('orders-listed', 'the freshly listed orders, all healthy');
    await t.hold(3500);
    await t.glide(page.getByText(/Order slots \d+/).first(), 'glide-slots');
    t.mark('order-slots', 'Order slots 13 / 113');
    await t.hold(1500);
    await hover(
      t,
      page,
      page
        .getByText(/Order slots \d+/)
        .first()
        .locator('xpath=following::*[1]'),
      'slots-tooltip',
      5000,
      'tooltip: 5 base, Trade 5 adds 20, Retail 5 adds 40, Wholesale 3 adds 48'
    );
  });
});

async function morningPage(page: Page, path = './market/browser') {
  await hideSandboxNoise(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openV12(page, './market/orders', { state: 'morning', settings: [TX_COLUMNS] });
  await page.waitForTimeout(6000);
  await seedUndercutSamples(page, orderIdOfName('Imperial Navy Gamma S'));
  await page.goto(path);
  await page.waitForTimeout(7000);
}

test('V12 ch06-morning', async ({ page }) => {
  watch(page);
  await morningPage(page);
  await take(page, 'ch06-morning', async (t) => {
    await t.hold(1500, 'start');
    await t.click(page.getByRole('link', { name: /^open$/i }).first(), 'click-open');
    await page
      .getByText(/orders? need you/)
      .first()
      .waitFor({ timeout: 30_000 });
    t.mark('open-tab', 'Market, Open');
    await t.hold(3000);
    await t.glide(page.getByText(/orders? need you/).first(), 'glide-headline');
    t.mark('headline', '2 orders need you');
    await t.hold(3500);
    await t.glide(page.getByText(/^station/i).first(), 'glide-badge');
    t.mark('badge', 'STATION -1.2% badge');
    await t.hold(2500);
    await t.glide(page.getByText('Undercut to 649,500').first(), 'glide-do-this');
    t.mark('do-this', 'Do this: Undercut to 649,500');
    await t.hold(3500);
    await t.click(page.getByText('Imperial Navy Xray M').first(), 'click-order-a');
    t.mark('order-a', 'Order A: Station badge, Undercut to, prices');
    await t.hold(4500);
    await t.click(
      page
        .getByRole('dialog')
        .getByText(/what it cost you/i)
        .first(),
      'click-cost'
    );
    t.mark('what-it-cost', 'What it cost you expanded');
    await t.hold(1500);
    await hover(
      t,
      page,
      page
        .getByRole('dialog')
        .getByText(/never sell below/i)
        .first(),
      'never-sell-below',
      4200,
      'Never sell below 561,400 ISK'
    );
    await hover(
      t,
      page,
      page
        .getByRole('dialog')
        .getByText(/units priced from your wallet/i)
        .first(),
      'wallet-buys',
      4000,
      'units priced from wallet buys, bought 12/3/2026, cost per unit'
    );
    await hover(
      t,
      page,
      page
        .getByRole('dialog')
        .getByText(/why the broker fee/i)
        .first(),
      'why-broker',
      5500,
      'Why the broker fee is in there'
    );
  });
});

test('V12 ch07-chase', async ({ page }) => {
  watch(page);
  await morningPage(page, './market/orders');
  await take(page, 'ch07-chase', async (t) => {
    await t.hold(1500, 'start');
    await t.click(page.getByText('Imperial Navy Ultraviolet S').first(), 'click-order-b');
    t.mark('order-b', 'Order B: Do not chase this one');
    await t.hold(4500);
    await t.click(
      page
        .getByRole('dialog')
        .getByText(/who is cheaper/i)
        .first(),
      'click-who-cheaper'
    );
    t.mark('who-cheaper', 'Who is cheaper: the rival at the station');
    await t.hold(5000);
    await t.click(page.getByRole('link', { name: 'View in Market' }), 'click-view-in-market');
    await page.waitForTimeout(3500);
    t.mark('market-amarr', 'item order book, Amarr hub view');
    await t.hold(2500);
    await t.click(page.getByRole('button', { name: 'Amarr, Trade Hub' }), 'click-hub');
    await t.hold(800);
    await t.click(page.getByRole('button', { name: 'Market', exact: true }), 'click-market-scope');
    await t.hold(900);
    await t.click(page.getByRole('button', { name: /^Jita 4-4/ }), 'click-jita');
    await page.waitForTimeout(3500);
    t.mark('hub-jita', 'Jita hub view of the order book');
    await t.hold(2500);
    await t.click(page.getByRole('button', { name: 'Columns' }).first(), 'click-columns');
    t.mark('columns-menu', 'Columns menu');
    await t.hold(1500);
    await t.click(page.getByText('Re-priced', { exact: true }).last(), 'click-repriced');
    await t.hold(800);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1500);
    t.mark('repriced-on', 'Re-priced column on');
    await hover(
      t,
      page,
      page.getByText('3m ago').first(),
      'rival-3m',
      5000,
      'rival row re-priced 3m ago'
    );
    await t.click(page.getByRole('link', { name: /^open$/i }).first(), 'click-open');
    await page.waitForTimeout(3000);
    await t.click(page.getByText('Imperial Navy Ultraviolet S').first(), 'click-order-b-again');
    await t.hold(2000);
    await t.click(
      page
        .getByRole('dialog')
        .getByText(/other ways out/i)
        .first(),
      'click-other-ways'
    );
    t.mark('other-ways-out', 'Other ways out: hold, dump, reprocess, haul');
    await t.hold(3500);
    await t.glide(
      page
        .getByRole('dialog')
        .getByText(/Dodixie bids/)
        .first(),
      'glide-dodixie'
    );
    t.mark('dodixie', 'Haul to another trade hub: Dodixie bids 148,500');
    await t.hold(5500);
  });
});

test('V12 ch08-work', async ({ page }) => {
  watch(page);
  await morningPage(page, './market/orders');
  await take(page, 'ch08-work', async (t) => {
    await t.hold(1500, 'start');
    await t.click(page.getByRole('button', { name: /^Work through/ }), 'click-work-through');
    t.mark('work-through', 'Work through (2): order 1 of 2, new price and floor');
    await t.hold(5500);
    await hover(
      t,
      page,
      page
        .getByRole('dialog')
        .getByText(/Lowest price that still profits/)
        .first(),
      'step-1-floor',
      3500,
      'order A: Undercut to 649,500, Lowest price that still profits 561,400'
    );
    await t.click(page.getByRole('button', { name: /^Next$/ }), 'click-next');
    t.mark('step-2', 'order 2 of 2: Do not chase, Loses at 133,800 line, floor');
    await t.hold(6000);
    await t.click(page.getByRole('button', { name: /^All 2 done$/i }), 'click-all-done');
    await t.hold(2500);
    await t.click(page.getByText(/^All \(8\)/), 'click-all-view');
    t.mark('all-orders', 'All (8) view');
    await t.hold(2500);
    await hover(
      t,
      page,
      page.getByText(/often undercut/i).first(),
      'often-undercut',
      2500,
      'Often undercut badge on the third order, nobody under it right now'
    );
    await t.click(page.getByText('Imperial Navy Gamma S').first(), 'click-order-c');
    t.mark('order-c', 'Order C dialog: Often undercut');
    await t.hold(2000);
    await hover(
      t,
      page,
      page.getByRole('dialog').getByRole('button', { name: 'About Often undercut' }),
      'often-undercut-help',
      6000,
      'Often undercut help: nobody is cheaper right now, but someone has been under you most of the times we checked'
    );
    await page.keyboard.press('Escape');
    await t.hold(1000);
    await page.getByRole('row').filter({ hasText: 'Imperial Navy Xray M' }).first().waitFor();
    await t.glide(page.getByText('Imperial Navy Xray M').first(), 'glide-row-a');
    await page.mouse.click(await page.evaluate(() => 0), 0).catch(() => undefined);
    await t.hold(300);
    const box = await page.getByText('Imperial Navy Xray M').first().boundingBox();
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2, { button: 'right' });
    t.mark('right-click', 'row context menu');
    await t.hold(2500);
    await t.click(page.getByRole('menuitem', { name: /Copy new price/ }), 'click-copy-new-price');
    t.mark('copy-new-price', 'Copy new price');
    await t.hold(2500);
    await page.keyboard.press('Escape');
    await t.hold(500);
    const box2 = await page.getByText('Imperial Navy Xray M').first().boundingBox();
    await page.mouse.click(box2!.x + box2!.width / 2, box2!.y + box2!.height / 2, {
      button: 'right',
    });
    await t.hold(1500);
    await t.click(page.getByRole('menuitem', { name: /Open in EVE/ }), 'click-open-in-eve');
    t.mark('open-in-eve', 'Open in EVE: market window opened in the client (ESI UI call answered)');
    await t.hold(3500);
    await page.keyboard.press('Escape');
    await t.hold(500);
    console.log('POSTS', JSON.stringify(esiPosts));
    await page.clock.fastForward(21 * 60 * 1000);
    await t.click(page.getByRole('button', { name: 'Refresh' }).first(), 'click-refresh');
    await page.waitForTimeout(6000);
    t.mark('not-changed', 'refresh: handled orders marked Not changed');
    await t.glide(page.getByText('Not changed').first(), 'glide-not-changed');
    await t.hold(5500);
  });
});

test('V12 ch09-alert', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV12(page, './market/browser?type=21286&hub=amarr', { state: 'morning' });
  await page.waitForTimeout(9000);
  await take(page, 'ch09-alert', async (t) => {
    await t.hold(2000, 'start');
    t.mark('best-seller', 'Dark Blood Multifrequency M, Amarr hub view, best sell 2,380,000');
    await t.click(page.getByRole('button', { name: 'Set price alert' }).first(), 'click-bell');
    t.mark('alert-form', 'price alert form: compares against lowest sell at Amarr');
    await t.hold(3500);
    await t.click(page.getByRole('combobox', { name: 'Direction' }), 'click-direction');
    await t.hold(800);
    await t.click(page.getByRole('option', { name: 'At or below' }), 'click-at-or-below');
    t.mark('at-or-below', 'direction: At or below');
    await t.hold(1500);
    await t.click(page.getByLabel('Target price (ISK)'), 'click-target');
    await t.type('2350000', 'type-target');
    t.mark('target-typed', 'target 2,350,000 typed');
    await t.hold(2500);
    await t.click(page.getByRole('button', { name: 'Save' }), 'click-save');
    t.mark('saved', 'alert saved; Quickbar shows the target');
    await t.hold(5000);
  });
});

test('V12 ch09b-alert-fired', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  const entry = {
    typeId: 21286,
    name: 'Dark Blood Multifrequency M',
    targetPrice: 2_350_000,
    direction: 'below',
  };
  priceDrops.set(21286, 2_331_000);
  await openV12(page, './overview', {
    state: 'morning',
    overview: RHEA_OVERVIEW.filter((w) => w.kind !== 'netWorth'),
  });
  await page.waitForTimeout(3000);
  await page.evaluate(async (item) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['quickbars', 'settings'], 'readwrite');
      tx.objectStore('settings').put({
        key: 'notifications.pollerState.priceAlert',
        value: {
          90000021: { entries: [{ ...item, price: 2_380_000 }], nowMs: Date.now() - 600_000 },
        },
      });
      tx.objectStore('quickbars').put({
        id: '90000021',
        characterId: 90000021,
        items: [
          {
            typeId: item.typeId,
            name: item.name,
            targetPrice: item.targetPrice,
            targetDirection: item.direction,
          },
        ],
        updatedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, entry);
  await page.reload();
  await page.waitForTimeout(4000);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await page.clock.runFor(2 * 60 * 1000);
    await page.waitForTimeout(3000);
    const state = await page.evaluate(async () => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('neocom');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const row = await new Promise<{ value?: unknown } | undefined>((resolve) => {
        const get = database
          .transaction('settings')
          .objectStore('settings')
          .get('notifications.pollerState.priceAlert');
        get.onsuccess = () => resolve(get.result);
      });
      database.close();
      return JSON.stringify(row?.value ?? null);
    });
    console.log('POLLER', attempt, state.slice(0, 200));
    if (state.includes('2331000')) break;
  }
  await page.reload();
  await page.waitForTimeout(4000);
  await page.clock.runFor(20_000);
  await page.waitForTimeout(8000);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const text = (await page.locator('main').innerText()).replace(/\n+/g, ' ');
    if (
      /PRICE WATCH\s*1\s*Target hit/i.test(text) &&
      (await page.getByRole('button', { name: /^Alerts, \d/ }).count()) > 0
    )
      break;
    await page.clock.runFor(60_000);
    await page.waitForTimeout(4000);
    if (attempt === 2) {
      await page.reload();
      await page.waitForTimeout(6000);
    }
  }
  console.log(
    'OVERVIEW',
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 400)
  );
  const bell = await page
    .getByRole('button', { name: /^Alerts/ })
    .first()
    .getAttribute('aria-label');
  console.log('BELL', bell);
  await take(page, 'ch09b-alert-fired', async (t) => {
    await t.hold(2500, 'start');
    t.mark('overview', 'Overview with the Price watch tile: 1 Target hit');
    await t.glide(page.getByRole('button', { name: /^Alerts/ }), 'glide-bell');
    t.mark('bell-badge', 'bell with 1 new alert');
    await t.hold(1500);
    await t.click(page.getByRole('button', { name: /^Alerts/ }), 'click-bell');
    t.mark(
      'notification',
      'Quickbar price alert: Dark Blood Multifrequency M reached 2,331,000.00 ISK, at or below your 2,350,000.00 ISK target'
    );
    await t.hold(5500);
    await t.click(page.getByRole('button', { name: /^close$/i }).first(), 'click-close');
    await t.hold(1000);
    await t.glide(page.getByText(/^Price watch$/i).first(), 'glide-tile');
    t.mark('price-watch-tile', 'Price watch tile: 1 Target hit');
    await t.hold(5500);
  });
});

test('V12 ch10-transactions', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV12(page, './market/orders', { state: 'morning', settings: [TX_COLUMNS] });
  await page.waitForTimeout(9000);
  await take(page, 'ch10-transactions', async (t) => {
    await t.hold(1500, 'start');
    await t.click(page.getByRole('link', { name: /^history$/i }).first(), 'click-history');
    await page.waitForTimeout(2500);
    t.mark('transactions', 'Market, History: transactions table with Margin and Margin %');
    await t.hold(3500);
    await hover(
      t,
      page,
      page
        .getByText(/^\d{1,3}(,\d{3})+$/)
        .filter({ hasText: /^17,759,404$/ })
        .first(),
      'margin-cell',
      6000,
      'Margin cell working: cost per unit from wallet buys, sales tax'
    );
    await hover(
      t,
      page,
      page.getByText(/^Sold$/i).first(),
      'strip-sold',
      2500,
      'totals strip: Sold'
    );
    await hover(
      t,
      page,
      page.getByText(/^Bought$/i).first(),
      'strip-bought',
      2500,
      'totals strip: Bought'
    );
    await hover(t, page, page.getByText(/^Net$/i).first(), 'strip-net', 2500, 'totals strip: Net');
    await hover(
      t,
      page,
      page.getByText(/^Margin$/i).first(),
      'strip-margin',
      4500,
      'totals strip: Margin'
    );
    await hover(
      t,
      page,
      page.getByText(/^Broker fees$/i).first(),
      'strip-broker',
      4500,
      'totals strip: Broker fees'
    );
    await t.scrollBy(1800, 'scroll-to-buys');
    t.mark('amarr-buys', 'the Amarr buys further down the list');
    await t.hold(4000);
    await t.scrollBy(-1800, 'scroll-back');
    await t.glide(page.getByText(/^Margin$/i).first(), 'glide-final');
    t.mark('calm-hold', 'calm hold on the totals');
    await t.hold(6000);
  });
});
