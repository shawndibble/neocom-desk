import { test, type Page } from '@playwright/test';
import { overviewLayoutSetting } from '../../../../e2e/support/authSeed';
import { clickHere, hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { BOARD_START, openV13 } from '../scenes/v13-payday/world';

test.setTimeout(900_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v13';
const TUESDAY = '2026-11-24';

const take = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  await placePointer(page, id === 'ch09-done' ? 1100 : 720, id === 'ch09-done' ? 800 : 520);
  const t = new Take(page, id, `${ROOT}/${id}`);
  await t.begin();
  await body(t).catch(async (e) => {
    await page.screenshot({ path: `/tmp/fail-${id}.png` }).catch(() => undefined);
    throw e;
  });
  const r = await t.finish();
  console.log('TAKE', id, r ? `${r.seconds.toFixed(1)}s ${r.frames} frames` : 'none');
};

const viaMarket = async (page: Page, to: RegExp = /^wallet$/i) => {
  await openV13(page, './market');
  await page.waitForTimeout(3500);
  await page.getByRole('link', { name: to }).first().click();
  await page.waitForTimeout(5000);
};

const pickScope = async (page: Page, label: RegExp) => {
  await page
    .getByRole('button', { name: /^this character$|^all characters/i })
    .first()
    .click();
  await page.getByRole('menuitem', { name: label }).or(page.getByText(label)).first().click();
  await page.waitForTimeout(2500);
};

const flowBar = async (page: Page) => {
  const heading = await page
    .getByText(/^isk flow$/i)
    .first()
    .boundingBox();
  if (!heading) throw new Error('no flow heading');
  return { x: 1189, y: heading.y + heading.height / 2 + 135 };
};

test('V13 ch02-worth', async ({ page }) => {
  await hideSandboxNoise(page);
  await viaMarket(page);
  await page.getByRole('button', { name: '90d', exact: true }).click();
  await page.waitForTimeout(3000);
  await take(page, 'ch02-worth', async (t) => {
    await t.glidePoint(800, 330, 'glide-chart');
    t.mark('worth-chart', 'Arden Worth, 90d, stacked layers, Net worth 402,253,955');
    await t.hold(3500);
    await t.click(page.getByRole('button', { name: /^layers/i }), 'click-layers');
    t.mark('layers-open', 'Layers menu: ISK, Assets, Order escrow, Sell orders, In contracts');
    await t.hold(2000);
    await t.click(page.getByRole('option', { name: /sell orders/i }), 'click-sell-orders-off');
    t.mark('layer-off', 'Sell orders layer turned off, Layers 4 / 5');
    await t.hold(2500);
    await t.click(page.getByRole('option', { name: /sell orders/i }), 'click-sell-orders-on');
    t.mark('layer-on', 'Sell orders layer back on, Layers 5 / 5');
    await t.hold(2000);
    await page.keyboard.press('Escape');
    await t.glidePoint(1170, 340, 'glide-stripes');
    t.mark('striped-hover', 'striped estimated stretch with caption: Striped part: estimated');
    await t.hold(4500);
    await t.glidePoint(1388, 320, 'glide-latest');
    t.mark('latest-point', 'latest point tooltip');
    await t.hold(3500);
    await t.click(page.getByRole('button', { name: /^this character$/i }).first(), 'click-scope');
    t.mark('scope-menu', 'This character / All characters menu');
    await t.hold(1500);
    await t.click(page.getByText(/^all characters/i).first(), 'click-all-characters');
    t.mark('all-characters', 'All characters selected, lines per character');
    await t.hold(2500);
    await t.click(page.getByRole('button', { name: '30d', exact: true }), 'click-30d');
    t.mark('range-30d', '30 day range, three character lines');
    await t.hold(3500);
    await t.glidePoint(285, 346, 'glide-start');
    t.mark('start-point', 'start of the 30 day lines');
    await t.hold(3000);
    await t.glidePoint(1388, 315, 'glide-end');
    t.mark('end-point', 'end of the 30 day lines, Net worth 895,273,298');
    await t.hold(3000);
    await t.glidePoint(1197, 347, 'glide-tuesday');
    t.mark('tuesday-dip', 'Tuesday Nov 24 dip on Arden line');
    await t.hold(4500);
  });
});

test('V13 ch03-flow', async ({ page }) => {
  await hideSandboxNoise(page);
  await viaMarket(page);
  await pickScope(page, /all characters/i);
  await take(page, 'ch03-flow', async (t) => {
    await page.evaluate(() => window.scrollTo({ top: 520, behavior: 'smooth' }));
    await t.glidePoint(760, 520, 'glide-flow-panel');
    t.mark('flow-panel', 'ISK flow panel');
    await t.hold(2000);
    for (const [label, name] of [
      [/^earned$/i, 'earned'],
      [/^spent$/i, 'spent'],
      [/^net$/i, 'net'],
      [/^average per day$/i, 'average'],
    ] as const) {
      await t.glide(page.getByText(label).first(), `glide-${name}`, 700);
      t.mark(name, `${name} figure`);
      await t.hold(1300);
    }
    const bar = await flowBar(page);
    await t.glidePoint(bar.x, bar.y, 'glide-tuesday-bar');
    t.mark('tuesday-bar', 'Tuesday bar, tooltip');
    await t.hold(2500);
    await clickHere(page);
    t.mark('click-tuesday', 'Journal opens on Tuesday Nov 24, day filter chip');
    await t.hold(4500);
  });
});

const TUESDAY_JOURNAL = `./wallet/journal?journal.start=${TUESDAY}&journal.end=${TUESDAY}`;

test('V13 ch04-tuesday', async ({ page }) => {
  await hideSandboxNoise(page);
  await openV13(page, TUESDAY_JOURNAL);
  await page.waitForTimeout(6000);
  await take(page, 'ch04-tuesday', async (t) => {
    await t.glidePoint(760, 480, 'glide-journal');
    t.mark(
      'journal-tuesday',
      'Journal filtered to Day 11/24/2026, 34 entries, In 23,979,336 Out 56,511,708 Net -32,532,372'
    );
    await t.hold(2500);
    await t.glide(page.getByText('Mission reward from Katitera Ongrik'), 'glide-mission');
    t.mark(
      'mission-reward',
      'Agent mission reward 297,600 from Katitera Ongrik, with corporation tax line'
    );
    await t.hold(2500);
    await t.glide(page.getByText('Mission time bonus from Katitera Ongrik'), 'glide-time-bonus');
    t.mark('time-bonus', 'Agent mission time bonus reward 222,320');
    await t.hold(2500);
    await t.glide(page.getByText('Blood Raiders ×31'), 'glide-bounty');
    t.mark('bounty-x31', 'Bounty prizes, Blood Raiders x31, 1,288,800');
    await t.hold(4000);
    await t.glide(page.getByText('Insurance payout for Drake'), 'glide-insurance');
    t.mark('insurance-row', 'Insurance payout for Drake +19,185,000, View loss button');
    await t.hold(2500);
    await t.click(page.getByRole('button', { name: /view loss/i }), 'click-view-loss');
    await page.waitForTimeout(2500);
    t.mark(
      'insured-loss-dialog',
      'Insured loss dialog: Hull 24,770,000, Fitted modules 21,330,700, Lost 46,841,820, Insurance -19,185,000, Net loss 27,656,820, zKillboard 53,880,000'
    );
    await t.hold(4500);
    await t.scrollBy(260, 'scroll-dialog');
    await t.hold(3500);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    await t.glide(page.getByText('Market: 1 x Drake bought'), 'glide-drake-buy');
    t.mark('drake-buy', 'Market transaction: 1 x Drake bought -25,758,380');
    await t.hold(3000);
    await t.glide(page.getByText('Market: 6 x Heavy Missile Launcher II bought'), 'glide-hml');
    t.mark(
      'fit-buys',
      'Heavy Missile Launcher II, Ballistic Control System II, shield extenders bought'
    );
    await t.hold(3500);
  });
});

test('V13 ch05-showinfo', async ({ page }) => {
  await hideSandboxNoise(page);
  await openV13(page, TUESDAY_JOURNAL);
  await page.waitForTimeout(6000);
  await take(page, 'ch05-showinfo', async (t) => {
    await t.glide(page.getByRole('link', { name: /Drake/ }).first(), 'glide-drake-link');
    t.mark('drake-link', 'Drake link in the buy row');
    await t.hold(1500);
    await clickHere(page);
    await page.waitForTimeout(1500);
    t.mark('showinfo-open', 'Show info: Drake, Combat Battlecruiser Caldari State');
    await t.glide(page.getByText(/Best sell/), 'glide-best-sell');
    t.mark('best-sell-buy', 'At Amarr VIII: Best sell 25.1M, Best buy 23M');
    await t.hold(4500);
    await t.click(page.getByRole('button', { name: /apply my skills/i }), 'click-apply-skills');
    await page.waitForTimeout(1200);
    t.mark('skills-applied', 'Green figures include your skills and implants');
    await t.glide(page.getByText('CPU Output'), 'glide-cpu');
    await t.scrollBy(180, 'scroll-fitting');
    t.mark('base-to-skilled', 'CPU Output 500 -> 625 tf in green');
    await t.hold(5000);
    await t.click(page.getByRole('link', { name: /find in assets/i }), 'click-find-in-assets');
    await page.waitForTimeout(2500);
    t.mark(
      'assets-two-drakes',
      'Assets search Drake: 2 MATCHES, Slow Burn at Khanid Prime, Old Faithful at Amarr'
    );
    await t.hold(2500);
    await t.glide(page.getByText('Old Faithful'), 'glide-old-faithful');
    t.mark(
      'old-faithful',
      'Old Faithful, Drake, Amarr VIII (Oris) - Emperor Family Academy, x1, 24.6M'
    );
    await t.hold(4500);
  });
});

test('V13 ch06-whopaid', async ({ page }) => {
  await hideSandboxNoise(page);
  await openV13(page, './wallet/journal?char=all&journal.start=2026-10-30&journal.end=2026-11-29');
  await page.waitForTimeout(6000);
  await take(page, 'ch06-whopaid', async (t) => {
    await t.glidePoint(760, 480, 'glide-journal');
    t.mark('journal-month', 'Journal, All characters, 10/30 to 11/29');
    await t.hold(2000);
    await t.click(page.getByRole('button', { name: /where the isk went/i }), 'click-where');
    await page.waitForTimeout(2000);
    t.mark(
      'by-type',
      'Where the ISK went, By type: Bounty prizes, Agent mission reward, Market transaction, Brokers fee, Insurance'
    );
    await t.hold(4500);
    await t.click(
      page.getByText('Agent mission reward', { exact: true }).last(),
      'click-missions-row'
    );
    await page.waitForTimeout(1500);
    t.mark('missions-filtered', 'Journal filtered to Agent mission reward');
    await t.hold(4000);
    await t.click(
      page
        .locator('button, [role=combobox]')
        .filter({ hasText: /^Agent mission r/ })
        .first(),
      'click-type-filter'
    );
    await t.click(page.getByText('All types', { exact: true }).last(), 'click-all-types');
    await page.waitForTimeout(1200);
    t.mark('filter-cleared', 'filter cleared');
    await t.hold(1500);
    await t.click(page.getByText('By party', { exact: true }), 'click-by-party');
    t.mark('by-party', 'By party: CONCORD, Ahtamaa Visken, Katitera Ongrik, Market trades');
    await t.hold(4500);
    await t.glide(page.getByText(/Between your Characters/).last(), 'glide-between');
    t.mark('between-characters', 'Between your Characters, 2 entries: not counted in In or Out');
    await t.hold(4500);
    await t.glidePoint(1350, 240, 'glide-flow-day');
    t.mark('daily-flow-hover', 'Daily flow chart tooltip');
    await t.hold(2500);
    await clickHere(page);
    await page.waitForTimeout(1500);
    t.mark('day-filter', 'Journal filtered to the clicked day');
    await t.hold(4000);
  });
});

test('V13 ch07-raven', async ({ page }) => {
  await hideSandboxNoise(page);
  await viaMarket(page);
  await pickScope(page, /all characters/i);
  await page.evaluate(() => window.scrollTo(0, 99999));
  await page.waitForTimeout(1500);
  await take(page, 'ch07-raven', async (t) => {
    await t.glide(page.getByText(/^sell orders$/i).first(), 'glide-waiting');
    t.mark(
      'waiting-panel',
      'ISK waiting: Sell orders 57.3M, Buy order escrow 4.3M, Contracts outstanding 12.6M'
    );
    await t.hold(4000);
    await t.glide(page.getByText('Needs you').first(), 'glide-needs-you');
    t.mark('needs-you', 'Sell orders at today prices: Fine 5 orders 50.3M, Needs you 1 order 6.9M');
    await t.hold(4000);
    await t.glide(page.getByText(/fix in open orders/i), 'glide-fix');
    t.mark('fix-open-orders', 'Fix in Open Orders link');
    await t.hold(2500);
    await t.click(page.getByRole('link', { name: /^contacts$/i }).first(), 'click-contacts');
    await page.waitForTimeout(800);
    await t.click(page.getByRole('link', { name: /npc standings/i }), 'click-standings');
    await page.waitForTimeout(2500);
    t.mark(
      'standings-page',
      'NPC Standings: Khanid Innovation 5.53 effective, L4; Palephia Nurreuka agent Open'
    );
    await t.hold(2500);
    await t.glide(page.getByText('Khanid Innovation', { exact: true }).first(), 'glide-khanid');
    await t.hold(3000);
    await t.glide(page.getByText('Palephia Nurreuka').first(), 'glide-palephia');
    t.mark('palephia-open', 'Palephia Nurreuka, L4 Security agent, access Open');
    await t.hold(3500);
    await t.click(page.getByRole('link', { name: /^wallet$/i }).first(), 'click-wallet');
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.scrollTo(0, 99999));
    await page.waitForTimeout(800);
    await t.click(page.getByRole('button', { name: /add goal/i }), 'click-add-goal');
    await page.waitForTimeout(800);
    t.mark('add-goal-dialog', 'Add goal dialog');
    await t.click(page.getByText('Fitting price', { exact: true }), 'click-fitting-price');
    await t.click(page.getByRole('combobox', { name: /fitting/i }), 'click-fitting-picker');
    t.mark('fitting-picker', 'Fitting picker: Drake L3 Missions, Raven L3 Missions');
    await t.hold(1500);
    await t.click(page.getByRole('option', { name: 'Raven L3 Missions' }), 'click-raven');
    await t.hold(1200);
    await t.click(page.getByRole('button', { name: 'Save', exact: true }), 'click-save');
    await page.waitForTimeout(4000);
    t.mark('goal-saved', 'Raven goal: progress bar, 30-day average, At this pace date');
    await t.hold(5500);
  });
});

const sizeButton = (page: Page, size: string) =>
  page.getByRole('button', { name: size === 'FULL' ? 'Full' : size, exact: true }).last();

const openAdd = async (t: Take, page: Page, name: string) => {
  await t.click(page.getByRole('button', { name: /^add widget$/i }), `click-add-widget-${name}`);
  await page.waitForTimeout(1200);
};

const addAndClose = async (t: Take, page: Page, index: number, name: string) => {
  await t.click(
    page
      .getByRole('button', { name: /^add/i })
      .filter({ hasNotText: /widget/i })
      .nth(index),
    `click-add-${name}`
  );
  await page.waitForTimeout(1200);
  await t.click(page.getByRole('button', { name: /^done$/i }).last(), `click-done-${name}`);
  await page.waitForTimeout(1500);
};

const headerOf = async (page: Page, pattern: RegExp) => {
  const target = page.getByText(pattern).last();
  await target.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  const box = await target.boundingBox();
  if (!box) throw new Error(`no header ${pattern}`);
  return box;
};

test('V13 ch08-board', async ({ page }) => {
  await hideSandboxNoise(page);
  await openV13(page, './overview');
  await page.waitForTimeout(6000);
  await take(page, 'ch08-board', async (t) => {
    await t.glidePoint(700, 300, 'glide-board');
    t.mark(
      'board-start',
      'modest board: Training, Location and Ship, Open Orders, Industry, Calendar, Mail'
    );
    await t.hold(3500);
    await t.click(page.getByRole('button', { name: /customize/i }).last(), 'click-customize');
    t.mark('customize', 'Customizing 6 of 30 widgets, S M L FULL per widget');
    await t.hold(2500);
    await openAdd(t, page, 'wallet');
    t.mark('add-widget-gallery', 'Add a widget gallery, Wallet first');
    await t.hold(2500);
    await addAndClose(t, page, 0, 'wallet');
    await t.glidePoint(700, 700, 'glide-new-wallet');
    await page.evaluate(() => window.scrollTo(0, 99999));
    await page.waitForTimeout(800);
    t.mark('wallet-S', 'Wallet widget size S, 194.2M ISK, 3 characters');
    await t.hold(4000);
    for (const [size, label] of [
      ['M', 'Wallet M: net for each week as bars'],
      ['L', 'Wallet L: waterfall Start to Now with Missions, Bounties, Market'],
      ['FULL', 'Wallet Full: calendar of daily net beside the waterfall'],
    ] as const) {
      await t.click(sizeButton(page, size), `click-size-${size}`);
      await page.waitForTimeout(1200);
      t.mark(`wallet-${size}`, label);
      await t.hold(4200);
    }
    const head = await headerOf(page, /all characters · 3/i);
    await t.glidePoint(988, head.y + 139, 'glide-waterfall-bar');
    t.mark('waterfall-tooltip', 'waterfall bar tooltip, Market -75.6M');
    await t.hold(3500);
    await t.glidePoint(424, head.y + 148, 'glide-tuesday-cell');
    t.mark('calendar-tuesday', 'calendar day Tuesday Nov 24, loss cell tooltip');
    await t.hold(4000);
    await openAdd(t, page, 'networth');
    await addAndClose(t, page, 2, 'networth');
    await page.evaluate(() => window.scrollTo(0, 99999));
    await page.waitForTimeout(800);
    await t.click(sizeButton(page, 'FULL'), 'click-size-FULL-networth');
    await page.waitForTimeout(1500);
    const nw = await headerOf(page, /^net worth$/i);
    t.mark('networth-full', 'Net worth Full: stacked area plus treemap by station');
    await t.hold(3500);
    await t.glidePoint(885, nw.y + 155, 'glide-amarr-tile');
    t.mark('amarr-tile', 'treemap tile Amarr VIII (Oris) 127.7M, 20 percent, largest');
    await t.hold(4500);
    await openAdd(t, page, 'omega');
    await page.getByPlaceholder(/search widgets/i).fill('omega');
    await page.waitForTimeout(800);
    await addAndClose(t, page, 0, 'omega');
    await page.evaluate(() => window.scrollTo(0, 99999));
    await page.waitForTimeout(800);
    await t.click(sizeButton(page, 'FULL'), 'click-size-FULL-omega');
    await page.waitForTimeout(1500);
    const om = await headerOf(page, /^omega coverage$/i);
    await t.glidePoint(720, om.y + 60, 'glide-omega');
    t.mark(
      'omega-coverage',
      'Omega coverage: Not enough for one account, One account costs 2.5B per 30 days'
    );
    await t.hold(5500);
    await t.click(page.getByRole('button', { name: /^done$/i }).last(), 'click-done-customize');
    await page.waitForTimeout(1500);
    t.mark('customize-done', 'Customize finished');
    await t.hold(3000);
  });
});

test('V13 ch09-done', async ({ page }) => {
  await hideSandboxNoise(page);
  const layout = overviewLayoutSetting([
    { kind: 'wallet', size: 'L', view: 'chart' },
    { kind: 'netWorth', size: 'L', view: 'chart' },
    ...BOARD_START.slice(0, 3),
  ]);
  const widgets = (layout.value as { widgets: { kind: string; scope: string }[] }).widgets;
  for (const widget of widgets)
    if (widget.kind === 'netWorth' || widget.kind === 'wallet') widget.scope = 'all';
  await openV13(page, './overview', { overview: false, settings: [layout] });
  await page.waitForTimeout(7000);
  await take(page, 'ch09-done', async (t) => {
    await t.glidePoint(1100, 820, 'glide-rest', 1800);
    t.mark('finished-board', 'finished Overview board, calm hold');
    await page.waitForTimeout(500);
    await t.hold(13000);
  });
});
