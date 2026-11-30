import { test, type Locator, type Page } from '@playwright/test';
import { placePointer } from '../../recorder';
import { runTake, type TakeContext } from '../mocks/D4-kit';
import { openB3 } from '../mocks/CL-b3';

const OUT = process.env.VIDEO_OUT ?? '/mnt/project-files/deep-dive-video/captures/clips/B3';
const TAKE = process.env.TAKE ?? 'take1';

test.afterEach(async ({ page }, info) => {
  if (info.status !== 'passed') await page.screenshot({ path: `${OUT}/fail.png` }).catch(() => undefined);
});

async function centre(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const b = (await target.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

async function rightClick(page: Page, t: TakeContext, target: Locator, dx = 0) {
  const { x, y } = await centre(target);
  await t.hoverPoint(x + dx, y, 900);
  await page.waitForTimeout(350);
  await page.mouse.click(x + dx, y, { button: 'right' });
}

async function glideScroll(page: Page, dy: number) {
  const steps = Math.max(1, Math.round(Math.abs(dy) / 65));
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, Math.sign(dy) * 65);
    await page.waitForTimeout(35);
  }
  await page.waitForTimeout(350);
}

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).first();

test('CL B3 corp tax book', async ({ page }) => {
  test.setTimeout(0);
  await openB3(page, './corp/moons');
  await page.getByText('just now').first().waitFor({ timeout: 60_000 });
  for (const name of ['Miners', 'Late notices', 'Overview']) {
    await tab(page, name).click();
    await page.waitForTimeout(3_500);
  }
  await page.getByText('Casimir Vael').first().waitFor().catch(() => undefined);
  await page.getByText(/Wystan Pryce says they paid/).waitFor();
  await page.waitForTimeout(3_000);
  await placePointer(page, 1180, 620);

  await runTake(page, `${OUT}/${TAKE}`, async (t) => {
    await t.hoverPoint(1185, 625, 300);
    t.mark('on-the-book', 'Moons, Overview: Corp Tax Book loaded, synced just now');
    await t.hold(1_400);
    t.mark('works-out-what-they-owe', 'Pointer to the Owed chip');
    await t.hover(page.getByText('Owed', { exact: true }).first(), 1_000);
    await t.hold(2_600);
    t.mark('opening-syncs', 'Hover the sync-age badge: "Synced by Arden Kessil"');
    await t.hover(page.getByText('just now').first(), 900);
    await t.hold(3_700);
    t.mark('sync-now', 'Click Sync now (refresh icon); the book syncs again');
    await t.click(page.getByRole('button', { name: /sync now/i }).first(), 900);
    await t.hold(2_300);
    t.mark('overview-owed', 'Glide across Owed and Overdue chips');
    await t.hover(page.getByText('Overdue', { exact: true }).first(), 800);
    await t.hold(1_200);
    t.mark('needs-you', 'Needs you list; Wystan Pryce says they paid (by contract), Confirm paid / Keep the bill');
    await t.hover(page.getByText(/Wystan Pryce says they paid/).first(), 900);
    await t.hold(1_800);
    await t.hover(page.getByRole('button', { name: 'Confirm paid' }).first(), 800);
    await t.hold(1_700);
    t.mark('miners-tab', 'Click Miners: everyone, overdue first');
    await t.click(tab(page, 'Miners'), 900);
    await page.getByText('Emric Sol').first().waitFor();
    await t.hold(2_200);
    t.mark('open-a-miner', 'Click Casimir Vael: his account page');
    await t.click(page.locator('main').getByText('Casimir Vael', { exact: true }).first(), 900);
    await page.getByText(/^Owed days/).first().waitFor();
    await t.hold(700);
    t.mark('owed-days', 'Scroll to Owed days: each day, ore by ore, with tax');
    await page.mouse.move(1100, 700);
    await glideScroll(page, 780);
    await t.hover(page.getByRole('cell', { name: /Zeolites/ }).nth(2), 800);
    await t.hold(1_300);
    t.mark('pays-isk', 'Back up to the ledger; a Payment from Casimir Vael row');
    await glideScroll(page, -780);
    const payment = page.getByRole('row').filter({ hasText: 'Payment from Casimir Vael' }).first();
    await t.hover(payment.getByText('Payment from Casimir Vael'), 800);
    await t.hold(500);
    t.mark('pays-oldest-first', 'Payment row opened: the days it paid, oldest first');
    await t.click(payment.getByText('Payment from Casimir Vael'), 400);
    await t.hold(2_600);
    t.mark('back-to-miners', 'Click Back to the Miners list');
    await t.click(page.getByRole('link', { name: 'Back', exact: true }).first(), 900);
    await page.getByText('Emric Sol').first().waitFor();
    await t.hold(300);
    t.mark('right-click-miner', 'Right-click Casimir Vael row: menu, Record payment hovered');
    await rightClick(page, t, page.locator('main').getByText('Casimir Vael', { exact: true }).first());
    const item = page.getByRole('menuitem', { name: /record payment/i }).first();
    await item.waitFor();
    await t.hover(item, 500);
    await t.hold(1_200);
    t.mark('record-payment', 'Record payment dialog');
    await t.click(item, 200);
    await t.hold(1_900);
    await t.click(page.getByRole('button', { name: 'Cancel', exact: true }).last(), 800);
    await t.hold(300);
    t.mark('late-notices', 'Late notices tab: Check, mail to each miner behind, mail preview with the link');
    await t.click(tab(page, 'Late notices'), 900);
    await t.hold(1_200);
    await t.hover(page.getByText(/neocomdesk\.com\/corp-tax/).first(), 900);
    await t.hold(2_000);
    t.mark('end', 'End');
    await t.hold(1_500);
  });
});
