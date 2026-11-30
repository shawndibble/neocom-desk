/**
 * V6-A · Skills video chapters 1 to 7, one long test, one take per chapter on the same page.
 *
 *   VIDEO_OUT=/mnt/project-files/deep-dive-video/captures/V6 npx playwright test \
 *     -c scripts/dev/video/video.config.ts V6-A
 */
import { test, type Page } from '@playwright/test';
import { glideToPoint, hideSandboxNoise, placePointer } from '../../recorder';
import { addQueueEntries, openV6 } from '../mocks/V6-skills';
import { runTake, type TakeContext } from '../mocks/D4-kit';

const OUT = process.env.VIDEO_OUT ?? 'test-results/V6-A';
const STOP = process.env.V6A_STOP ?? 'ch99';
const QUICK = process.env.D4_QUICK === '1';
const SETTLE = QUICK ? 300 : 2_000;

test.afterEach(async ({ page }, info) => {
  if (info.status !== 'passed') await page.screenshot({ path: `${OUT}/fail.png` }).catch(() => undefined);
});

async function scrollTo(t: TakeContext, target: ReturnType<Page['locator']>, y = 420, step = 36) {
  const page = t.page;
  for (let i = 0; i < 400; i++) {
    const box = await target.boundingBox();
    if (!box) break;
    const delta = box.y - y;
    if (Math.abs(delta) < step) break;
    await page.mouse.wheel(0, Math.sign(delta) * step);
    await page.waitForTimeout(QUICK ? 5 : 35);
  }
  await page.waitForTimeout(QUICK ? 50 : 600);
}

test('V6-A skills chapters 1-7', async ({ page }) => {
  test.setTimeout(0);
  await hideSandboxNoise(page);
  await openV6(page, './skills/plans');
  await page.getByRole('button', { name: /optimize queue/i }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(6_000);
  await placePointer(page, 1180, 700);
  const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}.png` });
  const stop = (id: string) => id >= STOP;

  // ch01
  await runTake(page, `${OUT}/ch01-hook`, async (t) => {
    t.mark('plans-at-rest', 'Skills > Plans on the live queue; strip reads Queue 243d 15h, Ends 2027-07-28, Skills 63');
    await t.hold(3_500);
    t.mark('glide-to-strip', 'Slow glide toward the queue strip');
    await t.hover(page.getByText(/^Queue$/).first(), 6_000);
    await t.hold(2_000);
  });
  if (stop('ch01')) return;

  // ch02
  await runTake(page, `${OUT}/ch02-queue`, async (t) => {
    t.mark('strip-queue', 'Queue 243d 15h');
    await t.hover(page.getByText(/^Queue$/).first(), 900);
    await t.hold(1_500);
    t.mark('strip-ends', 'Ends 2027-07-28');
    await t.hover(page.getByText(/^Ends$/).first(), 900);
    await t.hold(1_500);
    t.mark('strip-skills', 'Skills 63');
    await t.hover(page.getByText(/^Skills$/).first(), 900);
    await t.hold(1_500);
    t.mark('training-now', 'Training now: Launcher Rigging IV, SP/hr');
    await t.hover(page.getByText(/SP\/hr/).first(), 1_100);
    await t.hold(2_500);
    t.mark('training-done', 'Done date and 64% of level IV');
    await t.hover(page.getByText(/% of level/).first(), 1_000);
    await t.hold(1_500);
    t.mark('training-next', 'Next: Exhumers III');
    await t.hover(page.getByText(/^Next:/).first(), 900);
    await t.hold(2_000);
    t.mark('scroll-groups', 'Smooth scroll through This week, This month, December');
    await t.hoverPoint(900, 600, 900);
    await t.scroll(900);
    await t.hold(2_000);
    await t.scroll(700);
    await t.hold(1_500);
    t.mark('scroll-back', 'Scroll back to the top');
    for (let i = 0; i < 2; i++) await t.scroll(-800);
    await page.evaluate(() => window.scrollTo(0, 0));
    await t.hold(1_000);
    t.mark('attributes', 'Attributes pane');
    await t.hover(page.getByText(/^INT$/i).first(), 1_000);
    await t.hold(1_500);
    t.mark('remaps', 'Remaps: 1 bonus, yearly remap ready');
    await t.hover(page.getByText(/^Remaps:/).first(), 900);
    await t.hold(4_000);
  });
  if (stop('ch02')) return;

  // ch03
  await runTake(page, `${OUT}/ch03-optimize-queue`, async (t) => {
    t.mark('optimize-click', 'Click Optimize queue');
    await t.click(page.getByRole('button', { name: /optimize queue/i }));
    await page.getByText('Remap savings').first().waitFor({ timeout: 30_000 });
    await page.waitForTimeout(SETTLE);
    t.mark('toast', 'Toast: Made "Skill queue · date": 2 remaps save 10d 10h');
    await t.hold(5_000);
    t.mark('header', 'Header: Training time, Projected finish, Remap savings 10d 10h');
    await t.hover(page.getByText('Remap savings').first(), 1_100);
    await t.hold(4_000);
    const marker = page.getByRole('button', { name: /^[A-Z]{3} \d+ \/ [A-Z]{3} \d+ \/ / }).first();
    await scrollTo(t, marker, 500);
    t.mark('marker-row', 'First remap marker row in the entries');
    await t.hold(1_500);
    t.mark('marker-hover', 'Hover the marker: attributes visible');
    await t.hover(marker, 1_100);
    await t.hold(4_500);
  });
  await shot('after-ch03');
  if (stop('ch03')) return;

  // ch04
  await runTake(page, `${OUT}/ch04-optimize`, async (t) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await t.hold(1_500);
    t.mark('optimize-open', 'Plan tools > Actions > Optimize menu');
    await t.click(page.getByRole('button', { name: /^optimize$/i }).first());
    await t.hold(2_500);
    t.mark('optimize-for-me', 'Optimize for me');
    await t.click(page.getByRole('menuitem', { name: /optimize for me/i }));
    await page.getByText(/^Optimized ·/i).first().waitFor();
    await page.waitForTimeout(SETTLE);
    t.mark('compare-current', 'Compare modal: Current column, 233d 4h');
    await t.hover(page.getByText(/^Current ·/i).first(), 1_000);
    await t.hold(4_000);
    t.mark('compare-optimized', 'Optimized column, 224d 8h, new remap marker');
    await t.hover(page.getByText(/^Optimized ·/i).first(), 1_000);
    await t.hold(3_000);
    await t.hover(page.getByText(/New remap marker/).first(), 1_000);
    await t.hold(4_000);
    t.mark('compare-total', 'Total 233d 4h to 224d 8h');
    await t.hover(page.getByText(/^Total /).first(), 1_000);
    await t.hold(4_000);
    t.mark('accept', 'Accept');
    await t.click(page.getByRole('button', { name: /^accept$/i }));
    await page.waitForTimeout(SETTLE);
    t.mark('accepted', 'Plan now optimized');
    await t.hold(4_000);
    t.mark('menu-again', 'Open Optimize again');
    await t.click(page.getByRole('button', { name: /^optimize$/i }).first());
    await t.hold(1_500);
    t.mark('hint-reorder', 'Reorder only hint');
    await t.hover(page.getByRole('menuitem', { name: /reorder only/i }), 1_000);
    await t.hold(3_500);
    t.mark('hint-shortest', 'Shortest first hint');
    await t.hover(page.getByRole('menuitem', { name: /shortest first/i }), 1_000);
    await t.hold(3_500);
    t.mark('menu-close', 'Escape closes the menu');
    await page.keyboard.press('Escape');
    await t.hold(2_500);
  });
  await shot('after-ch04');
  if (stop('ch04')) return;

  // ch05
  await runTake(page, `${OUT}/ch05-remaps`, async (t) => {
    t.mark('add-marker', 'Add remap marker');
    await t.click(page.getByRole('button', { name: /add remap marker/i }));
    await page.waitForTimeout(SETTLE);
    t.mark('marker-added', 'Marker added at the end of the plan, confirmation toast');
    await t.hold(3_000);
    const grip = page.getByRole('button', { name: /^Reorder remap marker/ }).last();
    await t.hoverPoint(900, 650, 900);
    await scrollTo(t, grip, 800, 90);
    await page.locator('.toast-in').first().waitFor({ state: 'hidden', timeout: 20_000 }).catch(() => undefined);
    await page.waitForTimeout(QUICK ? 100 : 800);
    t.mark('drag-start', 'Pick up the new marker at the end of the plan');
    const box = (await grip.boundingBox())!;
    const fx = box.x + box.width / 2;
    const fy = box.y + box.height / 2;
    await t.hoverPoint(fx, fy, 1_000);
    await page.waitForTimeout(400);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await glideToPoint(page, fx + 2 * i, fy - 12 * i, 120);
    t.mark('drag-up', 'Drag the marker up, the list scrolls with it');
    await glideToPoint(page, 600, 190, 900);
    const startY = await page.evaluate(() => scrollY);
    for (let i = 0; i < 200; i++) {
      const y = await page.evaluate(() => scrollY);
      if (startY - y > (QUICK ? 600 : 1500) || y < 50) break;
      await glideToPoint(page, 600, 185 + (i % 2), 120);
    }
    await glideToPoint(page, 600, 190, 400);
    await glideToPoint(page, 600, 430, 1_200);
    await page.waitForTimeout(600);
    t.mark('drag-drop', 'Drop the marker above a block of skills');
    await page.mouse.up();
    await page.waitForTimeout(SETTLE);
    await t.hold(3_500);
    const markers = page.getByRole('button', { name: /^[A-Z]{3} \d+ \/ [A-Z]{3} \d+ \/ / });
    let edit = markers.first();
    let best = Infinity;
    for (let i = 0; i < (await markers.count()); i++) {
      const b = await markers.nth(i).boundingBox();
      if (b && Math.abs(b.y - 430) < best) {
        best = Math.abs(b.y - 430);
        edit = markers.nth(i);
      }
    }
    await scrollTo(t, edit, 420);
    t.mark('marker-open', 'Open the new marker');
    await t.click(edit);
    const dialog = page.getByRole('dialog');
    await dialog.getByText(/points left to allocate|Remap marker attributes/i).first().waitFor();
    await page.waitForTimeout(SETTLE);
    t.mark('attrs-dialog', 'Marker attributes dialog');
    await t.hold(3_000);
    const fields = dialog.locator('input[type=number]');
    t.mark('lower-int', 'Lower Intelligence: points left to allocate appear');
    await t.click(fields.nth(0));
    await page.keyboard.press('Control+a');
    const intNow = Number(await fields.nth(0).inputValue());
    const perNow = Number(await fields.nth(2).inputValue());
    await page.keyboard.type(String(intNow - 3), { delay: QUICK ? 10 : 160 });
    await t.hold(3_500);
    t.mark('raise-per', 'Raise Perception: points left go to 0');
    await t.click(fields.nth(2));
    await page.keyboard.press('Control+a');
    await page.keyboard.type(String(perNow + 3), { delay: QUICK ? 10 : 160 });
    await t.hold(3_500);
    t.mark('save', 'Save the marker');
    await t.click(dialog.getByRole('button', { name: /^save/i }));
    await page.waitForTimeout(SETTLE);
    await t.hold(3_500);
    await page.evaluate(() => window.scrollTo({ top: 0 }));
    await t.hold(1_000);
    t.mark('optimize-markers-menu', 'Optimize menu');
    await t.click(page.getByRole('button', { name: /^optimize$/i }).first());
    await t.hold(1_500);
    t.mark('use-my-markers', 'Use my remap markers');
    await t.click(page.getByRole('menuitem', { name: /use my remap markers/i }));
    await page.waitForTimeout(SETTLE);
    await t.hold(3_500);
    const accept = page.getByRole('button', { name: /^accept$/i });
    if (await accept.isVisible().catch(() => false)) {
      t.mark('markers-compare', 'Compare for the markers');
      await t.hold(3_500);
      t.mark('markers-accept', 'Accept');
      await t.click(accept);
      await page.waitForTimeout(SETTLE);
    }
    t.mark('markers-result', 'Result of Optimize at my markers');
    await t.hold(3_500);
    t.mark('remaps-budget', 'Remaps: 1 bonus, yearly remap ready');
    await t.hover(page.getByText(/^Remaps:/).first(), 1_000);
    await t.hold(4_000);
  });
  await shot('after-ch05');
  if (stop('ch05')) return;

  // ch06
  await runTake(page, `${OUT}/ch06-accelerator`, async (t) => {
    t.mark('plans-tab', 'Back to Skills > Plans');
    await t.click(page.getByRole('link', { name: 'Plans', exact: true }).first());
    await page.getByText('Accelerator').first().waitFor();
    await page.waitForTimeout(SETTLE);
    await t.hold(2_500);
    t.mark('accel-detected', 'Accelerator +10 detected, Time left empty');
    await t.hover(page.getByText(/\+10 detected/).first(), 1_000);
    await t.hold(3_000);
    t.mark('days-type', 'Type 2 into days');
    const days = page.getByRole('textbox', { name: /^days$/i });
    await t.click(days);
    await page.keyboard.type('2', { delay: 160 });
    await t.hold(1_500);
    await t.click(page.getByText(/^Accelerator$/).first());
    await page.waitForTimeout(SETTLE);
    t.mark('days-set', 'Time left set: finish dates move');
    await t.hold(4_000);
    t.mark('open-queue-plan', 'Open the Skill queue plan: finish dates now count the accelerator');
    await t.click(page.getByText(/^Skill queue · /).first());
    await page.getByText('Remap savings').first().waitFor({ timeout: 30_000 });
    await page.waitForTimeout(SETTLE);
    await t.hold(3_500);
    const mark = page.getByRole('img', { name: /Booster speeds this skill up/ }).first();
    t.mark('booster-mark', 'Booster mark next to the skills that train while it runs');
    await t.hover(mark, 1_100);
    await t.hold(4_500);
    t.mark('open-gila', 'Open the Gila: fly it plan');
    await t.click(page.getByText('Gila: fly it').first());
    await page.getByText(/Trains first in game/i).first().waitFor();
    await page.waitForTimeout(SETTLE);
    await t.hold(3_000);
    t.mark('assumptions', 'Open Assumptions');
    if (!(await page.getByText('Alpha clone').first().isVisible().catch(() => false))) {
      await t.click(page.getByRole('button', { name: /assumptions/i }).first());
      await page.waitForTimeout(SETTLE);
    }
    if (QUICK) await page.screenshot({ path: `${OUT}/q-assumptions-open.png` });
    await t.hold(2_500);
    const accel = page.getByText(/^Accelerator$/).last();
    await scrollTo(t, accel, 520, 45);
    t.mark('add-accelerator', 'Accelerator in Assumptions (the app shows Time left and Bonus here; no Add accelerator button while one is detected)');
    await t.hover(accel, 1_000);
    await t.hold(3_000);
    t.mark('bonus-edit', 'Edit the bonus: type 12');
    await t.click(page.getByRole('button', { name: /edit bonus/i }).last());
    await page.keyboard.press('Control+a');
    await page.keyboard.type('12', { delay: QUICK ? 10 : 160 });
    await t.hold(2_000);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(SETTLE);
    await t.hold(3_000);
    t.mark('whatif', 'What-if implants > Jump clone');
    await t.click(page.getByRole('combobox', { name: /what-if implants/i }));
    await t.hold(2_000);
    await t.click(page.getByRole('option', { name: /jump clone/i }).first());
    await page.getByText(/saves .* vs current/i).first().waitFor({ timeout: 20_000 });
    await page.waitForTimeout(SETTLE);
    t.mark('saves-chip', 'Chip: Saves vs current');
    await t.hover(page.getByText(/saves .* vs current/i).first(), 1_000);
    await t.hold(4_500);
    t.mark('whatif-back', 'What-if set back to Current');
    await t.click(page.getByRole('combobox', { name: /what-if implants/i }));
    await t.hold(1_500);
    await t.click(page.getByRole('option', { name: /^current/i }).first());
    await page.waitForTimeout(SETTLE);
    await t.hold(2_000);
  });
  await shot('after-ch06');
  if (stop('ch06')) return;

  // ch07
  await page.getByText(/^Skill queue · /).first().click();
  await page.getByText('Remap savings').first().waitFor({ timeout: 30_000 });
  await addQueueEntries(page);
  await page.waitForTimeout(4_000);
  await placePointer(page, 1180, 330);
  await runTake(page, `${OUT}/ch07-replace`, async (t) => {
    t.mark('plan-open', 'The Skill queue plan is open');
    await t.hold(2_500);
    t.mark('import-open', 'Import menu');
    await t.click(page.getByRole('button', { name: /^import/i }));
    await t.hold(1_500);
    t.mark('from-queue', 'From skill queue');
    await t.click(page.getByRole('menuitem', { name: /from skill queue/i }));
    const dialog = page.getByRole('dialog');
    await dialog.getByText(/Your in-game queue has/).waitFor({ timeout: 30_000 });
    await page.waitForTimeout(SETTLE);
    t.mark('queue-dialog', 'Dialog: Your in-game queue has 66 skill(s), Append or Replace plan');
    await t.hover(dialog.getByText(/Your in-game queue has/), 1_000);
    await t.hold(4_000);
    t.mark('replace', 'Replace plan');
    await t.click(dialog.getByRole('button', { name: /replace plan/i }));
    await page.getByText('Undo', { exact: true }).first().waitFor();
    await page.waitForTimeout(SETTLE);
    t.mark('undo-toast', 'Toast with Undo');
    await t.hold(4_500);
    t.mark('plans-home', 'Back to Plans: the live queue strip now shows 250d 7h, ends 2027-08-04, 66 skills');
    await t.click(page.getByRole('link', { name: 'Plans', exact: true }).first());
    await page.getByText(/^Queue$/).first().waitFor();
    await page.waitForTimeout(SETTLE);
    await t.hold(3_500);
    t.mark('open-gila', 'Open Gila: fly it from All plans');
    await t.click(page.getByRole('button', { name: /all plans/i }));
    await t.hold(1_500);
    await t.click(page.getByText('Gila: fly it').first());
    await page.getByText(/Trains first in game: 66/i).first().waitFor({ timeout: 20_000 });
    await page.waitForTimeout(SETTLE);
    t.mark('lead-row', 'Lead row: Trains first in game');
    await t.hover(page.getByText(/Trains first in game/i).first(), 1_100);
    await t.hold(5_000);
  });
  await shot('after-ch07');
});
