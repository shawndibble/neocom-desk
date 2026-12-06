import { test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { pasteText } from '../kit/paste';
import { Take } from '../kit/take';
import { DEFAULT_OVERVIEW } from '../world/world';
import { DRAKE_FIT } from '../scenes/v2-fit-to-undock/data';
import { openV2, waypointCalls } from '../scenes/v2-fit-to-undock/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v2';
const DRY = process.env.VIDEO_DRY === '1';
const ONLY = process.env.V2_ONLY;
mkdirSync(ROOT, { recursive: true });

const SETTLE = 2_000;

async function settled(page: Page) {
  for (const text of [
    /Checking what fits/i,
    /Loading graphs/i,
    /Checking skills/i,
    /Working out each skill/i,
  ])
    await page
      .getByText(text)
      .first()
      .waitFor({ state: 'detached', timeout: 30_000 })
      .catch(() => undefined);
  await page.waitForTimeout(DRY ? 600 : SETTLE);
}

const record = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  const skip = ONLY !== undefined && !ONLY.split(',').includes(id);
  const t = new Take(page, id, DRY || skip ? null : `${ROOT}/${id}`);
  await t.begin();
  const mark = t.mark.bind(t);
  if (DRY)
    t.mark = (name: string, note = '') => {
      mark(name, note);
      void page
        .screenshot({ path: `${ROOT}/dry-${id}-${name}.png`, scale: 'css' })
        .catch(() => undefined);
    };
  try {
    await body(t);
  } catch (e) {
    await page.screenshot({ path: `${ROOT}/fail-${id}.png`, scale: 'css' }).catch(() => undefined);
    throw e;
  }
  const r = await t.finish();
  console.log('TAKE', id, r ? `${r.seconds.toFixed(1)}s ${r.frames} frames` : 'dry');
};

const hover = (t: Take, target: Locator, name: string, ms = 1000) => t.glide(target, name, ms);

const priceToggle = (page: Page) =>
  page
    .locator('button[aria-expanded]')
    .filter({ hasText: /^Price/ })
    .first();

const statsColumn = async (page: Page) => {
  const box = (await page.getByText('Damage & Tank').first().boundingBox())!;
  return { x: box.x + 160, y: box.y + 320 };
};

const scrollStatsTop = (page: Page) =>
  page.evaluate(() => {
    document.querySelectorAll('*').forEach((e) => {
      if (e.scrollTop) e.scrollTop = 0;
    });
    window.scrollTo(0, 0);
  });

test('V2 takes', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openV2(page, './overview', {
    overview: DEFAULT_OVERVIEW.filter((w) => w.kind !== 'netWorth'),
  });
  await page.getByText('Arden Kessil').first().waitFor();
  await page.waitForTimeout(6_000);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

  await pasteText(page, DRAKE_FIT);
  await page.getByText('Over by').first().waitFor({ timeout: 30_000 });
  await settled(page);
  await page
    .getByRole('button', { name: /^pilot/i })
    .first()
    .click();
  await page.getByText('Improves fit', { exact: false }).first().waitFor({ timeout: 60_000 });
  await settled(page);
  await page.getByRole('button', { name: /close/i }).first().click();
  await page.waitForTimeout(SETTLE);
  await page.getByText('Fix CPU', { exact: true }).first().click();
  await page.waitForTimeout(8_000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(SETTLE);
  const toggle = priceToggle(page);
  await toggle.scrollIntoViewIfNeeded();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await page.waitForTimeout(SETTLE);
  await scrollStatsTop(page);
  await page.goBack();
  await page.getByText('Arden Kessil').first().waitFor();
  await page.waitForTimeout(SETTLE);
  await placePointer(page, 1000, 520);

  await record(page, 'ch01-paste', async (t) => {
    t.mark('overview-rest', 'Overview at rest');
    await t.hold(3_000);
    t.mark('paste-fit', 'paste the fit');
    await t.paste(DRAKE_FIT, 'paste');
    await page.getByText('Over by').first().waitFor({ timeout: 30_000 });
    await settled(page);
    t.mark('fit-lands', 'Halcyon Drake Brawl on Arden');
    await t.hold(3_000);
    const at = await statsColumn(page);
    t.mark('stats-offense', 'damage');
    await hover(t, page.getByText('Total', { exact: true }).first(), 'offense');
    await t.hold(2_500);
    await t.glidePoint(at.x, at.y, 'stats-col');
    t.mark('stats-scroll', 'scroll the stats: tank, capacitor, speed');
    await t.scrollBy(900, 'to-defense');
    await t.hold(2_200);
    await t.scrollBy(500, 'to-capacitor');
    await t.hold(2_200);
    await t.scrollBy(350, 'to-navigation');
    await t.hold(2_500);
    t.mark('stats-back', 'scroll back to the top');
    await t.scrollBy(-1_900, 'back-up');
    await t.hold(1_500);
  });

  await record(page, 'ch03-fix', async (t) => {
    t.mark('pilot-open', 'open Pilot');
    await t.click(page.getByRole('button', { name: /^pilot/i }).first(), 'pilot');
    await page.getByText('Makes it fit', { exact: false }).first().waitFor();
    await settled(page);
    t.mark('makes-it-fit', 'Makes it fit: missing skills and CPU skills');
    await hover(t, page.getByText('Makes it fit', { exact: false }).first(), 'mif');
    await t.hold(2_000);
    await hover(t, page.getByText(/Brings the Fitting under CPU/i).first(), 'cpu-skills');
    await t.hold(3_000);
    await t.click(page.getByRole('button', { name: /close/i }).first(), 'close-pilot');
    await page.waitForTimeout(SETTLE);
    t.mark('fix-cpu-click', 'Fix CPU');
    await t.click(page.getByText('Fix CPU', { exact: true }).first(), 'fix-cpu');
    await page
      .getByText(/^Recommended$/i)
      .first()
      .waitFor({ timeout: 90_000 });
    await page
      .getByText(/Checking implants|Trying every module/i)
      .first()
      .waitFor({ state: 'detached', timeout: 90_000 })
      .catch(() => undefined);
    await settled(page);
    t.mark('fix-cpu-dialog', 'three ways out: train, implants, swap');
    await hover(t, page.getByText(/^Train$/i).first(), 'train');
    await t.hold(1_800);
    await hover(t, page.getByText(/^Implants$/i).first(), 'implants');
    await t.hold(1_800);
    await hover(t, page.getByText(/^Swap modules$/i).first(), 'swap');
    await t.hold(1_800);
    t.mark('swap-pick', 'take the recommended swap');
    await t.click(page.getByText('Caldari Navy Multispectrum Shield Hardener').first(), 'swap');
    await page.waitForTimeout(SETTLE);
    t.mark('swapped', 'fit inside CPU');
    await hover(t, page.getByText(/^CPU$/).first(), 'cpu');
    await t.hold(3_000);
    t.mark('improve-open', 'Fix fit');
    await t.click(page.getByRole('button', { name: /^(fix fit|improve)/i }).first(), 'fix-fit');
    await page.getByText(/Checked \d+ swaps/i).waitFor({ timeout: 90_000 });
    await settled(page);
    t.mark('make-flyable', 'Make flyable');
    await hover(t, page.getByText(/Make flyable/i).first(), 'mf');
    await t.hold(2_000);
    await hover(t, page.getByText(/You can't fly the current module/i).first(), 'mf-row');
    await t.hold(3_000);
    t.mark('flyable-tick', 'tick');
    await t.click(page.getByRole('checkbox').first(), 'tick');
    await t.hold(2_000);
    t.mark('flyable-apply', 'Apply');
    await t.click(page.getByRole('button', { name: /^apply/i }).first(), 'apply');
    await page.getByText(/Checked \d+ swaps/i).waitFor({ timeout: 90_000 });
    await settled(page);
    t.mark('flyable-applied', 'applied');
    await t.hold(3_500);
    await t.click(page.getByRole('button', { name: /close/i }).first(), 'close-improve');
    await page.waitForTimeout(SETTLE);
    t.mark('pilot-ok', 'Pilot chip after');
    await hover(t, page.getByRole('button', { name: /^pilot/i }).first(), 'pilot-chip');
    await t.hold(2_500);
  });

  if (process.env.V2_VARIATIONS === '1')
    await record(page, 'ch03b-variations', async (t) => {
      t.mark('variations-open', 'open the new booster: its variations');
      const slot = page
        .getByRole('button', { name: /slots \d+: Medium Clarity Ward Enduring Shield Booster/ })
        .first();
      await t.glide(slot, 'booster');
      await page.waitForTimeout(400);
      await slot.click({ button: 'right' });
      await t.hold(1_500);
      await t.click(page.getByRole('menuitem', { name: /^Variations/ }).first(), 'variations-item');
      await page.getByText('Swap for a variation').first().waitFor({ timeout: 30_000 });
      await page
        .getByText(/Loading each variant/i)
        .first()
        .waitFor({ state: 'detached', timeout: 30_000 })
        .catch(() => undefined);
      await settled(page);
      t.mark('variations', 'the ranked variations table');
      await hover(t, page.getByText('Swap for a variation').first(), 'var-title');
      await t.hold(2_500);
      const ticks = page.getByRole('checkbox', { name: /^Compare / });
      for (const i of [0, 1, 2]) {
        await t.click(ticks.nth(i), `tick-${i}`);
        await t.hold(700);
      }
      t.mark('compare-click', 'Compare (3)');
      await t.click(page.getByRole('button', { name: /^Compare \(\d\)/ }).first(), 'compare');
      await page
        .getByRole('button', { name: /back to the list/i })
        .first()
        .waitFor({ timeout: 30_000 });
      await settled(page);
      t.mark('side-by-side', 'side by side');
      await t.hold(5_000);
      await t.key('Escape', 'close-dialog');
      await page.waitForTimeout(SETTLE);
    });

  await record(page, 'ch04-train', async (t) => {
    t.mark('pilot-open', 'Pilot again');
    await t.click(page.getByRole('button', { name: /^pilot/i }).first(), 'pilot');
    await page
      .getByText(/What to train/i)
      .first()
      .waitFor();
    await settled(page);
    t.mark('improves-fit', 'What to train ranking');
    await hover(t, page.getByText('Heavy Missiles', { exact: true }).first(), 'if');
    await t.hold(3_500);
    t.mark('pick-level', 'pick the level');
    const level = page
      .getByRole('button', { name: /Level to train: Missile Bombardment/i })
      .first();
    await t.click(level, 'level');
    await t.hold(1_800);
    await t.click(
      page
        .getByRole('menuitemradio', { name: /^V/ })
        .or(page.getByRole('menuitem', { name: /^V/ }))
        .first(),
      'level-v'
    );
    await page.waitForTimeout(SETTLE);
    t.mark('add-to-plan', 'Add to plan');
    await t.click(
      page.getByRole('button', { name: /Add to plan: Missile Bombardment/i }).first(),
      'add'
    );
    await page.getByText('Undo', { exact: true }).waitFor();
    await page.waitForTimeout(SETTLE);
    t.mark('added', 'toast');
    await t.hold(2_500);
    t.mark('open-plan', 'Open Skill Plan');
    await t.click(page.getByRole('link', { name: /Open Skill Plan/i }).first(), 'open-plan');
    await page.waitForURL(/skills\/plans/);
    await settled(page);
    t.mark('plan', 'the plan and its date');
    await t.hold(5_000);
  });

  await page.goBack();
  await page.getByText('Damage & Tank').first().waitFor({ timeout: 30_000 });
  await settled(page);
  await scrollStatsTop(page);
  await page.waitForTimeout(SETTLE);

  await record(page, 'ch05-price', async (t) => {
    t.mark('fit', 'fit at rest');
    await t.hold(2_500);
    const at = await statsColumn(page);
    await t.glidePoint(at.x, at.y, 'stats-col');
    t.mark('scroll-to-price', 'scroll to Price');
    await t.scrollBy(3_000, 'to-price');
    await t.hold(1_200);
    t.mark('price', 'whole fit priced at the hub');
    await hover(t, priceToggle(page), 'price');
    await t.hold(3_000);
    t.mark('appraise', 'Appraise');
    await t.click(page.getByRole('button', { name: /^appraise$/i }).first(), 'appraise');
    await page.getByText(/Owned counted at/i).waitFor({ timeout: 30_000 });
    await page.waitForTimeout(SETTLE);
    t.mark('breakdown', 'Price breakdown');
    await t.hold(2_500);
    t.mark('owned', 'Owned column');
    await hover(t, page.getByRole('columnheader', { name: /owned/i }).first(), 'owned');
    await t.hold(2_000);
    await hover(t, page.getByRole('cell', { name: '2', exact: true }).first(), 'owned-lse');
    await t.hold(2_500);
    t.mark('to-buy', 'To buy');
    await hover(t, page.getByText('To buy', { exact: true }).first(), 'to-buy');
    await t.hold(3_500);
    await t.click(page.getByRole('button', { name: /^close/i }).first(), 'close');
    await page.waitForTimeout(SETTLE);
  });

  await scrollStatsTop(page);
  await page.waitForTimeout(SETTLE);

  await record(page, 'ch06-hubs', async (t) => {
    t.mark('export-open', 'Export');
    await t.click(page.getByRole('button', { name: /^export/i }), 'export');
    await t.hold(1_800);
    t.mark('appraise-pick', 'Appraise in Market');
    await t.click(page.getByRole('menuitem', { name: /appraise in market/i }), 'appraise');
    await page.waitForURL(/appraisal/i);
    await page
      .getByRole('button', { name: /compare hubs/i })
      .first()
      .waitFor({ timeout: 60_000 });
    await settled(page);
    t.mark('appraisal', 'the appraisal');
    await t.hold(3_000);
    t.mark('compare-hubs-click', 'Compare hubs');
    await t.click(page.getByRole('button', { name: /compare hubs/i }).first(), 'hubs');
    await settled(page);
    t.mark('compare-hubs', 'hub cards');
    await hover(t, page.getByText('Jita', { exact: true }).nth(1), 'jita-card');
    await t.hold(2_000);
    await hover(t, page.getByText('Dodixie', { exact: true }).first(), 'dodixie-card');
    await t.hold(2_500);
    const row = page.locator('tbody tr').nth(0).getByRole('link').first();
    const box = (await row.boundingBox())!;
    await t.glidePoint(box.x + box.width / 2, box.y + box.height / 2, 'drake-row');
    await page.waitForTimeout(400);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
    await page
      .getByText(/^add to compare$/i)
      .first()
      .waitFor();
    t.mark('compare-menu', 'right-click, Add to Compare');
    await t.hold(1_500);
    await t.click(page.getByText(/^add to compare$/i).first(), 'add-compare');
    await page.waitForTimeout(SETTLE);
    t.mark('compare-open', 'open Compare');
    await t.click(page.getByRole('button', { name: /^compare \(\d+\)/i }).first(), 'compare');
    await settled(page);
    t.mark('trade-hubs-click', 'Trade hubs');
    await t.click(page.getByText(/^trade hubs$/i).first(), 'trade-hubs');
    await settled(page);
    t.mark('trade-hubs', 'jumps from Yona');
    await hover(t, page.getByText(/^JITA · \d+J$/i).first(), 'jita-12');
    await t.hold(2_500);
    await hover(t, page.getByText(/^DODIXIE · \d+J$/i).first(), 'dodixie-6');
    await t.hold(3_500);
  });

  await record(page, 'ch07-route', async (t) => {
    t.mark('drake-link', 'the Drake at Jita');
    await t.click(page.getByRole('link', { name: 'Drake', exact: true }).first(), 'drake');
    await page
      .getByText(/Sell orders/i)
      .first()
      .waitFor({ timeout: 30_000 });
    await settled(page);
    await t.click(
      page.getByRole('button', { name: /clear all/i }).locator('xpath=following-sibling::button'),
      'close-drawer'
    );
    await page.waitForTimeout(SETTLE);
    t.mark('hub-menu', 'switch to Dodixie');
    await t.click(page.getByRole('button', { name: /^Jita, Trade Hub/i }), 'hub');
    await t.hold(1_200);
    await t.click(
      page.getByRole('group', { name: /hub/i }).getByRole('button', { name: /^Dodixie/i }),
      'dodixie'
    );
    await page
      .getByText(/\d+ jumps from Yona/i)
      .first()
      .waitFor();
    await settled(page);
    t.mark('dodixie-market', 'Dodixie, 6 jumps from Yona');
    await hover(t, page.getByText(/\d+ jumps from Yona/i).first(), 'jumps');
    await t.hold(2_500);
    t.mark('route-open', 'the jump count opens Route Safety');
    await t.click(page.getByText(/\d+ jumps from Yona/i).first(), 'jumps-click');
    await page.getByRole('button', { name: /Set waypoints in game/i }).waitFor({ timeout: 30_000 });
    await settled(page);
    t.mark('route-shorter', 'Shorter: 6 jumps, Seyllin 0.4');
    await t.hold(2_500);
    await hover(t, page.getByText('Seyllin', { exact: true }).last(), 'seyllin');
    await t.hold(2_500);
    t.mark('kills-open', '3 player kills');
    await t.click(page.getByRole('button', { name: /3 player kills/ }).first(), 'kills');
    await page.getByRole('dialog').waitFor();
    await page.waitForTimeout(SETTLE);
    t.mark('kills-dialog', 'the three kills');
    await t.hold(4_500);
    await t.key('Escape', 'close-kills');
    await page.waitForTimeout(SETTLE);
  });

  await record(page, 'ch08-safer', async (t) => {
    t.mark('safer-click', 'pick Safer');
    await t.click(page.getByRole('radio', { name: /^Safer/ }).first(), 'safer');
    await page.waitForTimeout(3_000);
    t.mark('route-safer', '8 jumps, all highsec');
    await t.hold(3_500);
    t.mark('travel-settings', 'Your travel settings');
    await hover(t, page.getByText(/Your travel settings/i).first(), 'settings');
    await t.hold(3_500);
  });

  await record(page, 'ch09-market', async (t) => {
    t.mark('back-to-market', 'back to the Drake at Dodixie');
    await page.goBack();
    await page
      .getByText(/\d+ jumps from Yona/i)
      .first()
      .waitFor();
    await settled(page);
    t.mark('market-8', 'now 8 jumps');
    await hover(t, page.getByText(/\d+ jumps from Yona/i).first(), 'jumps');
    await t.hold(3_000);
    t.mark('compare-open', 'Compare drawer');
    await t.click(page.getByRole('button', { name: /^compare \(\d+\)/i }).first(), 'compare');
    await settled(page);
    const tradeHubs = page.getByText(/^trade hubs$/i).first();
    if (await tradeHubs.isVisible().catch(() => false)) await t.click(tradeHubs, 'trade-hubs');
    await settled(page);
    t.mark('trade-hubs-safer', 'counts follow Safer');
    await hover(t, page.getByText(/^DODIXIE · \d+J$/i).first(), 'dodixie-8');
    await t.hold(4_000);
  });

  await record(page, 'ch10-waypoints', async (t) => {
    t.mark('route-again', 'Route Safety again');
    await page.goForward();
    await page.getByRole('button', { name: /Set waypoints in game/i }).waitFor();
    await settled(page);
    await t.hold(2_000);
    t.mark('waypoints-click', 'Set waypoints in game');
    await t.click(page.getByRole('button', { name: /Set waypoints in game/i }), 'waypoints');
    await page
      .getByText(/Waypoints set/i)
      .first()
      .waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1_000);
    t.mark('waypoints-set', 'Waypoints set');
    await t.hold(4_500);
  });

  writeFileSync(`${ROOT}/waypoints.json`, JSON.stringify(waypointCalls));
});
