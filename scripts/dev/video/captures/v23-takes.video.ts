import { mkdirSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import {
  JOBS_BOARD,
  MONEY_BOARD,
  openKiln,
  stripLisk,
  takeResearchOffline,
} from '../scenes/v23-corp-books/world';

test.setTimeout(3_000_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v23';
mkdirSync(ROOT, { recursive: true });
const ONLY = process.env.V23_ONLY;

const record = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  await placePointer(page, 900, 620);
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

const skip = (id: string) => test.skip(ONLY !== undefined && ONLY !== id);

test('V23 a-board', async ({ page }) => {
  skip('a-board');
  await openKiln(page, './corp', { players: true });
  await page.getByText('Lasts 80 days').first().waitFor({ timeout: 90_000 });
  await page.waitForTimeout(4000);
  await record(page, 'a-board', async (t) => {
    t.mark('open', 'Corp Board settles');
    await t.hold(6500, 'open-hold');
    t.mark('cash-flow', 'Cash flow net and runway');
    await t.glide(page.getByText('Lasts 80 days').first(), 'to-runway', 1100);
    await t.hold(7000, 'runway-hold');
    t.mark('due-soon', 'Due soon');
    await t.glide(page.getByText('Ember Works').first(), 'to-due', 1100);
    await t.hold(5500, 'due-hold');
  });
});

test('V23 b-income', async ({ page }) => {
  skip('b-income');
  await openKiln(page, './corp', { settings: [MONEY_BOARD], players: true });
  await page.getByText('Lasts 80 days').first().waitFor({ timeout: 90_000 });
  await page.waitForTimeout(4000);
  await record(page, 'b-income', async (t) => {
    t.mark('open', 'Cash flow, Income by source');
    await t.hold(3500, 'open-hold');
    t.mark('income', 'Income by source');
    await t.glide(page.getByText('Contract sale').first(), 'to-sale', 1100);
    await t.hold(7000, 'income-hold');
    t.mark('customs', 'Customs offices');
    await t.glide(page.getByText('Customs offices').first(), 'to-customs', 1100);
    await t.hold(7000, 'customs-hold');
  });
});

test('V23 c-wallet', async ({ page }) => {
  skip('c-wallet');
  await openKiln(page, './corp/wallet', { players: true });
  const trigger = page.getByRole('button', { name: 'Where the ISK went' });
  await trigger.waitFor({ timeout: 90_000 });
  await page.waitForTimeout(4000);
  await record(page, 'c-wallet', async (t) => {
    t.mark('open', 'Corp Wallet');
    await t.hold(2500, 'open-hold');
    t.mark('panel', 'Where the ISK went');
    await t.click(trigger, 'open-panel', 1100);
    await t.hold(1500, 'panel-open');
    await t.click(page.getByRole('button', { name: 'By source' }), 'by-source', 900);
    await t.hold(9000, 'source-hold');
  });
});

test('V23 d-structures', async ({ page }) => {
  skip('d-structures');
  await openKiln(page, './corp/structures', { players: true });
  await page.getByText('Ember Works').first().waitFor({ timeout: 90_000 });
  await page.waitForTimeout(5000);
  await record(page, 'd-structures', async (t) => {
    t.mark('open', 'Structures with per-day burn');
    await t.hold(3500, 'open-hold');
    t.mark('burn', 'Fuel blocks column');
    await t.glide(
      page.getByText('432/day').first().or(page.getByText('/day').first()),
      'to-burn',
      1100
    );
    await t.hold(5000, 'burn-hold');
    t.mark('detail', 'Ember Works services');
    await t.click(
      page.getByRole('link', { name: 'Ember Works' }).or(page.getByText('Ember Works').first()),
      'open-detail',
      1000
    );
    await t.hold(9000, 'detail-hold');
  });
});

test('V23 e0-jobs', async ({ page }) => {
  skip('e0-jobs');
  await openKiln(page, './corp', { settings: [JOBS_BOARD], players: true });
  await page.getByText('14').first().waitFor({ timeout: 90_000 });
  await page.waitForTimeout(5000);
  await record(page, 'e0-jobs', async (t) => {
    t.mark('open', 'Corp industry jobs');
    await t.hold(3000, 'open-hold');
    t.mark('activity', 'Activity column');
    await t.glide(page.getByText('Manufacturing').first(), 'to-activity', 1100);
    await t.hold(7000, 'activity-hold');
  });
});

test('V23 e-cut', async ({ page }) => {
  skip('e-cut');
  takeResearchOffline();
  await openKiln(page, './corp/structures?structure=1040000000202', { players: true });
  await page.getByText('Ember Works').first().waitFor({ timeout: 90_000 });
  await page.waitForTimeout(5000);
  await record(page, 'e-cut', async (t) => {
    t.mark('open', 'After the Research Labs go offline');
    await t.hold(3000, 'open-hold');
    await t.click(page.getByRole('button', { name: 'Close' }).first(), 'close', 900);
    await t.hold(7000, 'list-hold');
  });
});

test('V23 f-fuel', async ({ page }) => {
  skip('f-fuel');
  takeResearchOffline();
  await openKiln(page, './corp/structures', { players: true });
  await page.getByText('Ember Works').first().waitFor({ timeout: 90_000 });
  await page.waitForTimeout(5000);
  await record(page, 'f-fuel', async (t) => {
    t.mark('open', 'Fuel until, Needed');
    await t.hold(2500, 'open-hold');
    const until = page.getByLabel(/Fuel until/i);
    const box = (await until.boundingBox())!;
    await t.glidePoint(box.x + 40, box.y + box.height / 2, 'to-until', 1000);
    await page.mouse.click(box.x + 40, box.y + box.height / 2);
    t.mark('days-up', 'day ticks up to the 31st');
    for (let i = 0; i < 18; i += 1) {
      await page.keyboard.press('ArrowUp');
      await page.waitForTimeout(110);
    }
    await page.keyboard.press('Tab');
    await t.hold(7000, 'needed-hold');
    await t.click(page.getByRole('button', { name: /Copy what to buy/i }), 'copy-list', 1000);
    await t.hold(3000, 'copied-hold');
  });
});

test('V23 h-players', async ({ page }) => {
  skip('h-players');
  await openKiln(page, './corp/members', { players: true });
  await page.getByText('Arden Kessil').first().waitFor({ timeout: 90_000 });
  await page.waitForTimeout(5000);
  await record(page, 'h-players', async (t) => {
    t.mark('open', 'Members roster');
    await t.hold(3500, 'open-hold');
    t.mark('players', 'Switch to Players');
    await t.click(page.getByRole('button', { name: 'Players' }), 'players', 1100);
    await t.hold(5000, 'players-hold');
    t.mark('tovan', 'Tovan group');
    await t.glide(page.getByText('Tovan Reyes').first(), 'to-tovan', 1100);
    await t.hold(2000, 'tovan-pause');
    await t.click(page.getByText('Tovan Reyes').first(), 'expand-tovan', 600);
    await t.hold(8000, 'tovan-hold');
  });
});

test('V23 i-roles', async ({ page }) => {
  skip('i-roles');
  await openKiln(page, './corp/members/roles', { players: true });
  await page.getByText('Lisk Tamarin').first().waitFor({ timeout: 90_000 });
  await page.waitForTimeout(5000);
  await record(page, 'i-roles', async (t) => {
    t.mark('open', 'Roles audit');
    await t.hold(4000, 'open-hold');
    t.mark('lisk', 'Lisk holds Hangar Take 3');
    await t.glide(page.getByText('Lisk Tamarin').first(), 'to-lisk', 1100);
    await t.hold(7000, 'lisk-hold');
    t.mark('changes', 'Role changes');
    await t.glide(page.getByText('Removed Director').first(), 'to-change', 1100);
    await t.hold(6000, 'change-hold');
    t.mark('strip', 'Lisk roles removed in the game, refresh');
    stripLisk();
    await t.click(page.getByRole('button', { name: /refresh/i }).first(), 'refresh', 1100);
    await t.hold(7000, 'stripped-hold');
  });
});
