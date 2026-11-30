import { test } from '@playwright/test';
import { hideSandboxNoise, placePointer } from '../../recorder';
import { DEFAULT_OVERVIEW, openWorld } from '../world';
import { pasteText, runTake } from '../mocks/D4-kit';
import { D4_SETTINGS, installLpStores } from '../mocks/D4-lp';
import { C1_FIT } from '../mocks/CL-fits';

const OUT = process.env.VIDEO_OUT ?? '/mnt/project-files/deep-dive-video/captures/clips/C1';

test.afterEach(async ({ page }, info) => {
  if (info.status !== 'passed') await page.screenshot({ path: `${OUT}/fail.png` }).catch(() => undefined);
});

test('CL C1 improve a fit', async ({ page }) => {
  test.setTimeout(0);
  await hideSandboxNoise(page);
  await openWorld(page, './overview', {
    warm: false,
    overview: DEFAULT_OVERVIEW.filter((w) => w.kind !== 'netWorth'),
    settings: D4_SETTINGS,
    before: async (p) => { await installLpStores(p); },
  });
  await page.getByText('Arden Kessil').first().waitFor();
  await page.waitForTimeout(5_000);
  await placePointer(page, 1000, 560);
  await pasteText(page, C1_FIT);
  await page.getByText('Calibration', { exact: false }).first().waitFor();
  await page.waitForTimeout(5_000);
  const searched = async () => {
    await page.getByText(/Checked \d+ swaps/i).waitFor({ timeout: 150_000 });
    await page.waitForTimeout(1_500);
  };

  await runTake(page, `${OUT}/take2`, async (t) => {
    t.mark('open-the-fit', 'Fit open in Fittings (Halcyon Drake Missions, Arden)');
    await t.hold(2_000);
    t.mark('press-improve', 'Click Improve');
    await t.click(page.getByRole('button', { name: /^improve/i }).first());
    await page.getByRole('button', { name: /more damage/i }).waitFor();
    await searched();
    t.mark('pick-a-goal', 'Goal list: glide over Best overall .. Cheaper');
    for (const g of [/best overall/i, /more damage/i, /tankier/i, /faster/i, /longer reach/i, /cheaper/i])
      await t.hover(page.getByRole('button', { name: g }), 450);
    await t.hold(400);
    t.mark('more-damage', 'Click More damage');
    await t.click(page.getByRole('button', { name: /more damage/i }));
    await searched();
    await t.hold(1_500);
    t.mark('search-settings', 'Open Search settings');
    await t.click(page.getByText('Search settings', { exact: false }).first());
    await page.waitForTimeout(1_200);
    t.mark('job-pvp', 'Job: PvP, so the search keeps the tank');
    await t.click(page.getByRole('button', { name: /^pvp$/i }));
    await t.hold(1_500);
    t.mark('total-budget', 'Type 80m in Total budget (ISK)');
    await t.click(page.getByLabel(/Total budget/i));
    await t.type('80m');
    await page.keyboard.press('Tab');
    await t.hold(2_500);
    t.mark('reach-upgrade', 'Reach: Upgrade, hint under the toggle');
    await t.click(page.getByRole('button', { name: /^upgrade$/i }));
    await t.hold(2_200);
    t.mark('reach-rebalance', 'Reach: Rebalance, hint');
    await t.click(page.getByRole('button', { name: /^rebalance$/i }));
    await t.hold(2_500);
    t.mark('reach-rework', 'Reach: Rework, hint; search starts');
    await t.click(page.getByRole('button', { name: /^rework$/i }));
    await t.hold(1_800);
    await t.click(page.getByText('Search settings', { exact: false }).first());
    await page.waitForTimeout(800);
    t.mark('checks-swaps', 'Checking N of 252 swaps progress');
    await t.hold(3_000);
    t.mark('search-wait-start', 'EDITOR: trim from here (Rework search running)');
    await page.getByText(/Whole Makeover/i).first().waitFor({ timeout: 150_000 });
    await page.getByText(/Checked \d+ swaps/i).waitFor({ timeout: 150_000 });
    t.mark('search-wait-end', 'EDITOR: trim to here (Makeover ready)');
    await page.waitForTimeout(1_000);
    t.mark('makeover', 'Makeover: Whole Makeover, 7 changes, costs, totals');
    await t.hold(3_500);
    await t.hover(page.getByText(/Whole Makeover/i).first(), 500);
    await page.mouse.move(400, 700);
    t.mark('each-change', 'Scroll the changes: cost and Gives up on each');
    await t.scroll(240);
    await t.hold(2_500);
    await t.scroll(200);
    await t.hold(2_000);
    await page.screenshot({ path: `${OUT}/dbg-before-untick.png` });
    t.mark('untick', 'Untick one change; totals follow');
    await t.click(page.getByRole('checkbox', { name: /Ballistic Control System II/i }).first());
    await t.hold(3_500);
    await page.screenshot({ path: `${OUT}/dbg-after-untick.png` });
    t.mark('press-apply', 'Click Apply');
    await t.click(page.getByRole('button', { name: /^apply/i }).first());
    await page.getByText(/Not saved yet/i).first().waitFor();
    t.mark('applied-toast', 'Toast: Applied N changes. Not saved yet. Undo');
    await t.hover(page.getByText('Undo', { exact: true }).first());
    await t.hold(3_500);
    t.mark('search-wait2-start', 'EDITOR: trim (re-search after apply)');
    await page.getByText(/Checked \d+ swaps/i).waitFor({ timeout: 150_000 });
    await page.waitForTimeout(1_500);
    t.mark('search-wait2-end', 'EDITOR: trim to here');
    t.mark('implants-can-add-more', 'Improve panel shows the Implants row with Find implants');
    await t.hold(2_500);
    t.mark('find-implants', 'Click Find implants');
    await t.click(page.getByRole('button', { name: /find implants/i }).first());
    const dialog = page.locator('dialog[open]');
    await dialog.getByText('Find by goal', { exact: false }).first().waitFor();
    t.mark('implants-load-start', 'EDITOR: trim (Trying implants on this fit)');
    await dialog.getByText(/Trying implants/i).first().waitFor({ state: 'detached', timeout: 120_000 }).catch(() => undefined);
    await page.waitForTimeout(1_500);
    t.mark('implants-window', 'Implants & boosters, Find by goal tab');
    await t.hold(2_500);
    t.mark('pick-applied-dps', 'Pick Applied DPS');
    await t.click(dialog.getByText('Applied DPS', { exact: true }).first());
    await dialog.getByText(/Implants that help/i).waitFor({ timeout: 120_000 });
    await page.waitForTimeout(2_000);
    t.mark('implants-that-help', 'Implants that help, with market and LP Store prices');
    await t.hold(3_500);
    await t.hover(dialog.getByText(/Caldari Navy LP Store/).first());
    await t.hold(2_500);
    t.mark('add-one', 'Click Add on an implant');
    await t.click(dialog.getByRole('button', { name: /^add/i }).nth(2));
    await page.waitForTimeout(1_500);
    t.mark('stats-update', 'Implant in slot, fit stats updated');
    await t.hold(3_500);
  });
});
