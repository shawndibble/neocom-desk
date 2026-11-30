import { test } from '@playwright/test';
import { hideSandboxNoise, placePointer } from '../../recorder';
import { DEFAULT_OVERVIEW, openWorld } from '../world';
import { pasteText, runTake } from '../mocks/D4-kit';
import { C5_HEAVY, C5_MISSIONS } from '../mocks/CL-fits';

const OUT = process.env.VIDEO_OUT ?? '/mnt/project-files/deep-dive-video/captures/clips/C5a';

test.afterEach(async ({ page }, info) => {
  if (info.status !== 'passed') await page.screenshot({ path: `${OUT}/fail.png` }).catch(() => undefined);
});

test('CL C5a compare fittings', async ({ page }) => {
  test.setTimeout(0);
  await hideSandboxNoise(page);
  await openWorld(page, './overview', {
    warm: true,
    overview: DEFAULT_OVERVIEW.filter((w) => w.kind !== 'netWorth'),
  });
  await page.getByText('Arden Kessil').first().waitFor();
  await page.waitForTimeout(3_000);
  for (const fit of [C5_HEAVY, C5_MISSIONS]) {
    await page.goto('./overview');
    await page.getByText('Arden Kessil').first().waitFor();
    await page.waitForTimeout(2_000);
    await pasteText(page, fit);
    await page.getByText('Calibration', { exact: false }).first().waitFor();
    await page.waitForTimeout(3_000);
    await page.getByRole('button', { name: /^save to my fittings$/i }).first().click();
    await page.waitForTimeout(2_000);
  }
  await page.getByText('Halcyon Drake Missions').first().waitFor();
  await page.waitForTimeout(3_000);
  await placePointer(page, 1000, 560);

  await runTake(page, `${OUT}/take1`, async (t) => {
    t.mark('fit-open', 'Halcyon Drake Missions open in Fittings (saved)');
    await t.hold(1_500);
    t.mark('fit-menu', 'Open the fit menu (the three dots)');
    await t.click(page.getByRole('button', { name: 'Fitting actions' }));
    await t.hold(800);
    t.mark('choose-compare', 'Choose Compare');
    await t.click(page.getByRole('menuitem', { name: /^compare$/i }));
    await page.getByRole('button', { name: /compare with/i }).first().waitFor();
    await page.waitForTimeout(2_000);
    t.mark('compare-with', 'Click Compare with');
    await t.click(page.getByRole('button', { name: /compare with/i }).first());
    await page.waitForTimeout(1_200);
    t.mark('pick-second-fit', 'Pick Halcyon Drake Heavy');
    await t.click(page.getByText('Halcyon Drake Heavy').first());
    await page.getByRole('heading', { name: /head to head/i }).or(page.getByText(/head to head/i).first()).waitFor();
    await page.waitForTimeout(2_500);
    t.mark('head-to-head', 'Head to head bars, percentages against the Baseline');
    await t.hold(3_500);
    t.mark('any-fit-baseline', 'Open the other card menu');
    await t.click(page.getByRole('button', { name: /More actions for Halcyon Drake Heavy/i }));
    await t.hold(800);
    t.mark('compare-others-to-this', 'Compare others to this: baseline switches');
    await t.click(page.getByRole('menuitem', { name: /compare others to this/i }));
    await page.waitForTimeout(2_000);
    await t.hold(3_000);
    t.mark('scroll-down', 'Scroll smoothly down');
    await page.mouse.move(900, 600);
    await t.scroll(600);
    t.mark('loadout-racks', 'Loadout racks line up');
    await t.hold(3_000);
    await t.scroll(500);
    await t.hold(1_000);
    t.mark('all-stats', 'All stats table');
    await t.scroll(500);
    await t.hold(2_000);
    t.mark('differences-only', 'Show differences only on');
    await t.click(page.getByRole('checkbox', { name: /show differences only/i }));
    await page.waitForTimeout(1_500);
    await t.hold(2_500);
    await t.hold(1_000);
    await page.mouse.move(900, 500);
    await t.scroll(-1700);
    await t.hold(800);
    t.mark('can-fly', 'Can fly link on a card opens the All Characters breakdown');
    await t.click(page.getByRole('button', { name: /^can fly$/i }).or(page.getByText(/^can fly$/i)).first());
    await t.hold(4_000);
  });
});
