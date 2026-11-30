import { test, type Page } from '@playwright/test';
import { glideTo, glideToPoint, hideSandboxNoise, placePointer, startRecording } from '../../recorder';
import { openWorld } from '../world';
import { DRONE_AMP, installD5Danger } from '../mocks/D5-route';
import { installC2Market } from '../mocks/CL-c2';
import { hold, Marks, pointAt } from '../mocks/D5-kit';
import { clickHere } from '../../recorder';
import { seedQuickbar } from '../mocks/D1-widgets';
import { ARDEN } from '../cast';

async function pressOn(page: Page, target: ReturnType<Page['locator']>, ms = 750) {
  await glideTo(page, target, ms);
  await page.waitForTimeout(320);
  await clickHere(page);
}

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/clips';
const waypoints: string[] = [];

async function setup(page: Page) {
  await hideSandboxNoise(page);
  await openWorld(page, `./market/browser?type=${DRONE_AMP}`, {
    before: async (p) => {
      await installD5Danger(p, waypoints);
      await installC2Market(p);
    },
  });
  await seedQuickbar(page, ARDEN.id);
  await page.reload();
  await page.getByText(/Sell orders/i).first().waitFor();
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: 'Region', exact: true }).click();
  await page.getByRole('combobox', { name: 'Region' }).click();
  await page.getByRole('option', { name: 'All regions' }).click();
  await page.waitForTimeout(3000);
  await page.getByRole('combobox', { name: 'Distance' }).first().click();
  await page.getByRole('option', { name: 'Within 20 jumps' }).click();
  await page.getByText(/Within 20 jumps of Nourvukaiken/).waitFor();
  await page.waitForTimeout(4000);
  await page.getByRole('combobox', { name: 'Distance' }).first().click();
  await page.getByRole('option', { name: /Any distance|All regions|Anywhere/ }).first().click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Trade Hub', exact: true }).click();
  await page.waitForTimeout(3000);
}

test('C2 nearest seller', async ({ page }) => {
  await setup(page);
  await placePointer(page, 1200, 760);
  const dir = `${OUT}/C2/take2`;
  const rec = await startRecording(page, dir);
  const marks = new Marks();
  await page.waitForTimeout(2000);
  marks.mark('item-open', 'Drone Damage Amplifier II open in Market, Trade Hub Jita');
  await hold(page, 1.2);
  marks.anchor();
  marks.mark('region-start', 'Region toggle');
  await pressOn(page, page.getByRole('button', { name: 'Region', exact: true }), 750);
  await page.waitForTimeout(600);
  await pressOn(page, page.getByRole('combobox', { name: 'Region' }), 750);
  await page.getByRole('option', { name: 'All regions' }).waitFor();
  await hold(page, 0.3);
  await pressOn(page, page.getByRole('option', { name: 'All regions' }), 600);
  await page.waitForTimeout(1300);
  marks.mark('all-regions', 'Region: All regions');
  await hold(page, 0.4);
  await pressOn(page, page.getByRole('combobox', { name: 'Distance' }).first(), 750);
  await page.getByRole('option', { name: 'Within 20 jumps' }).waitFor();
  await hold(page, 0.3);
  await pressOn(page, page.getByRole('option', { name: 'Within 20 jumps' }), 600);
  await page.getByText(/Within 20 jumps of Nourvukaiken/).waitFor();
  await page.waitForTimeout(2200);
  marks.mark('distance-20', 'Distance: Within 20 jumps, scope bar of Nourvukaiken with stations');
  await pressOn(page, page.getByRole('button', { name: /^Change current system/ }), 750);
  await page.waitForTimeout(1000);
  marks.mark('from-picker', 'From: Nourvukaiken picker, hint "From the game"');
  await page.screenshot({ path: `${OUT}/C2/from-picker.png` });
  await hold(page, 3);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  const sells = page.getByRole('region', { name: 'Sell Orders' });
  marks.mark('jumps-sec', 'Jumps and Sec columns');
  await pointAt(page, sells.getByRole('columnheader', { name: /Jumps/ }), 900);
  await hold(page, 0.9);
  await pointAt(page, sells.getByRole('columnheader', { name: /Sec/ }).first(), 800);
  await hold(page, 0.8);
  await pressOn(page, sells.getByRole('columnheader', { name: /Jumps/ }), 750);
  await page.waitForTimeout(900);
  marks.mark('sorted-jumps', 'sorted by jumps, bait row of 5.1M visible near the top');
  await hold(page, 0.8);
  await pressOn(page, page.getByRole('button', { name: /filters/i }).last(), 750);
  await page.waitForTimeout(500);
  await pressOn(page, page.getByRole('button', { name: /Security/ }).first(), 800);
  for (const name of ['Lowsec', 'Nullsec', 'Wormhole'])
    await pressOn(page, page.getByRole('menuitemcheckbox', { name }).or(page.getByRole('option', { name })).first(), 450);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  marks.mark('highsec', 'Security: Highsec');
  await pressOn(page, page.getByRole('button', { name: 'NPC stations only' }), 600);
  await page.waitForTimeout(600);
  marks.mark('npc-only', 'NPC stations only');
  await pressOn(page, page.getByRole('button', { name: 'Hide bait sells' }), 600);
  await page.waitForTimeout(1000);
  marks.mark('hide-bait', 'Hide bait sells: the 5.1M row is gone');
  await page.screenshot({ path: `${OUT}/C2/hide-bait.png` });
  await hold(page, 1.8);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const strip = page.getByText(/sells for/).first();
  await pointAt(page, strip, 1000);
  marks.mark('hub-strip', 'strip: trade hub compared with the best in range');
  await hold(page, 2.6);
  marks.mark('travel-settings', 'Jumps column');
  await pointAt(page, sells.getByRole('columnheader', { name: /Jumps/ }), 800);
  await hold(page, 2.2);
  const row = sells.getByRole('row').filter({ hasText: 'Tunttaras 10' }).first();
  await glideTo(page, row.getByText('Tunttaras 10').first(), 1000);
  await page.waitForTimeout(400);
  const box = await row.getByText('Tunttaras 10').first().boundingBox();
  await page.mouse.click(box!.x + 20, box!.y + box!.height / 2, { button: 'right' });
  await page.waitForTimeout(900);
  marks.mark('right-click', 'row context menu on a cheaper Tunttaras order, 1 jump');
  await hold(page, 1.2);
  await pressOn(page, page.getByRole('menuitem', { name: 'Set waypoint in game' }), 750);
  await page.waitForTimeout(1200);
  marks.mark('waypoint-toast', 'Set waypoint in game sent, toast');
  await page.screenshot({ path: `${OUT}/C2/toast.png` });
  await hold(page, 4.5);
  const out = await rec.stop();
  marks.write(dir);
  console.log(`C2 ${out.frames} frames ${out.seconds.toFixed(1)}s waypoint calls ${waypoints.length} ${waypoints.join(' ')}`);
});
