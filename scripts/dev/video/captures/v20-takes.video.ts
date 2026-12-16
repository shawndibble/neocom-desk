import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { DAY_MS, HOUR_MS } from '../../../../src/lib/age';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { openV20, setPhase } from '../scenes/v20-invention/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v20';
mkdirSync(ROOT, { recursive: true });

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

const smoothScroll = async (page: Page, total: number) => {
  const steps = Math.ceil(Math.abs(total) / 40);
  for (let i = 0; i < steps; i += 1) {
    await page.mouse.wheel(0, Math.sign(total) * 40);
    await page.waitForTimeout(16);
  }
};

const scrollTo = async (t: Take, heading: string, name: string, top = 120) => {
  const page = t.page;
  const box = await page.getByText(heading, { exact: true }).first().boundingBox();
  if (!box) throw new Error(`no ${heading}`);
  t.mark(name);
  await smoothScroll(page, box.y - top);
  await page.waitForTimeout(500);
};

test('V20 takes', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  setPhase('plan');
  await openV20(page, './industry');
  const search = page.getByRole('searchbox', { name: 'Add Build Plan' });
  await search.fill('Ishtar');
  await page.getByText('Ishtar', { exact: true }).first().click();
  await page.waitForTimeout(4000);
  await page.reload();
  await page.waitForTimeout(6000);

  let planUrl = '';
  await record(page, 'a-plan', async (t) => {
    t.mark('cold-open', 'Ishtar build plan row, -34.1M, BUY');
    await t.glide(page.getByText('-34.1M').first(), 'to-profit', 1400);
    await t.hold(4500, 'profit-hold');
    await t.glide(page.getByText(/^buy$/i).first(), 'to-buy', 900);
    await t.hold(3500, 'buy-hold');
    t.mark('two-plans', 'search Ishtar');
    await t.click(search, 'search-click');
    await t.type('Ishtar', 'type-ishtar');
    await t.hold(2500, 'options-hold');
    await t.glide(page.getByText('Ishtar Blueprint copy', { exact: true }).first(), 'to-copy', 1000);
    await t.hold(1200, 'copy-hover');
    await t.click(page.getByText('Ishtar Blueprint copy', { exact: true }).first(), 'copy-click', 300);
    await t.hold(5000, 'plan-open');
    planUrl = page.url();
    await scrollTo(t, 'Decryptor', 'decryptor', 90);
    t.mark('building', 'Building: Accelerant using');
    await t.glide(page.getByText('Accelerant Decryptor', { exact: true }).last(), 'to-accelerant', 1200);
    await t.hold(5000, 'accelerant-hold');
    t.mark('selling', 'flip to Selling');
    await t.click(page.getByRole('button', { name: 'Selling', exact: true }), 'selling-click');
    await t.hold(1500, 'selling-settle');
    await t.glide(page.getByText('Parity Decryptor', { exact: true }).last(), 'to-parity', 1200);
    await t.hold(6000, 'parity-hold');
    t.mark('odds', 'back to top, copies 4');
    await smoothScroll(page, -3000);
    await t.hold(800, 'top');
    const copies = page.getByLabel('Copies wanted');
    await t.click(copies, 'copies-click');
    await page.keyboard.press('Control+A');
    await t.type('4', 'type-4');
    await t.key('Enter', 'copies-enter');
    await t.hold(1500, 'copies-settle');
    await t.glide(page.getByText(/to get 4\+/).first(), 'to-chance', 1200);
    await t.hold(7000, 'chance-hold');
    await t.glide(page.getByText(/^\d+d \d+h/).first(), 'to-time', 900);
    await t.hold(3500, 'time-hold');
    await scrollTo(t, 'Who invents', 'who', 300);
    await t.glide(page.getByText('Arden Kessil', { exact: true }).last(), 'to-arden', 1200);
    await t.hold(4500, 'arden-hold');
    await t.glide(page.getByText('Also runs the copy job').first(), 'to-mira', 900);
    await t.hold(4500, 'mira-hold');
    t.mark('inputs', 'inputs and costs');
    await smoothScroll(page, -3000);
    await t.hold(600, 'top2');
    await scrollTo(t, 'Owned materials', 'inputs-scroll', 360);
    await t.glide(page.getByText('Datacore - Gallentean Starship Engineering').first(), 'to-datacores', 1200);
    await t.hold(4500, 'datacores-hold');
    await t.glide(page.getByText('Per attempt', { exact: true }).first(), 'to-per-attempt', 1100);
    await t.hold(3500, 'per-attempt-hold');
    await t.glide(page.getByText('Expected per copy', { exact: true }).first(), 'to-per-copy', 900);
    await t.hold(4500, 'per-copy-hold');
    await scrollTo(t, 'If you sell the copies', 'sell', 300);
    await t.glide(page.getByText(/Lowest comparable ask/).first(), 'to-lowest', 1200);
    await t.hold(6000, 'lowest-hold');
    await t.glide(page.getByText('Asking', { exact: true }).first(), 'to-list', 900);
    await t.hold(5000, 'list-hold');
    t.mark('shop', 'Copy shopping list');
    await smoothScroll(page, -3000);
    await t.hold(700, 'top3');
    await t.click(page.getByRole('button', { name: /copy shopping list/i }), 'shop-click');
    await t.hold(3500, 'shop-toast');
  });

  setPhase('running');
  await page.clock.fastForward(HOUR_MS);
  await page.goto('./industry');
  await page.waitForTimeout(6000);
  await record(page, 'b-jobs', async (t) => {
    await t.hold(800, 'start');
    t.mark('jobs', 'Show job list');
    await t.click(page.getByRole('button', { name: 'Show job list' }), 'jobs-open');
    await t.hold(2500, 'jobs-settle');
    await t.click(page.getByRole('button', { name: 'This character' }), 'scope-open');
    await t.hold(900, 'scope-menu');
    await t.click(page.getByRole('menuitemradio', { name: /all characters/i }).or(page.getByRole('option', { name: /all characters/i })).first(), 'scope-all');
    await t.hold(2500, 'scope-settle');
    await t.glide(page.getByRole('link', { name: /Ishtar Blueprint copy/ }).first(), 'to-plan-link', 1200);
    await t.hold(5000, 'plan-link-hold');
  });

  setPhase('delivered');
  await page.clock.fastForward(2 * DAY_MS);
  await page.goto(planUrl);
  await page.waitForTimeout(6000);
  await page.getByText('Invention Runs', { exact: true }).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  await record(page, 'c-log', async (t) => {
    await t.hold(800, 'start');
    t.mark('log', 'Log invention');
    await t.click(page.getByRole('button', { name: /log invention/i }).first(), 'log-open');
    await t.hold(6000, 'rows-hold');
    await t.glide(page.getByLabel('Succeeded', { exact: true }), 'to-succeeded', 1200);
    await t.hold(3500, 'succeeded-hold');
    t.mark('sold', 'Sold 4 at 6,990,000');
    await t.click(page.getByRole('button', { name: 'Sold', exact: true }), 'sold-click');
    await t.hold(800, 'sold-fields');
    await t.click(page.getByLabel('Sold', { exact: true }).last(), 'sold-count');
    await t.type('4', 'type-sold');
    await t.click(page.getByLabel('Price each'), 'price-click');
    await t.type('6990000', 'type-price');
    await t.hold(1500, 'price-hold');
    t.mark('luck', 'per copy line');
    await t.glide(page.getByText('Per copy', { exact: true }).first(), 'to-per-copy', 1100);
    await t.hold(5000, 'per-copy-hold');
    await t.click(page.getByRole('button', { name: /^log invention$/i }).last(), 'save');
    await t.hold(2500, 'saved');
    t.mark('payoff', 'logged run');
    await t.glide(page.getByText(/succeeded \(/).first(), 'to-summary', 1200);
    await t.hold(6000, 'summary-hold');
    await t.click(page.getByRole('button', { name: 'Show invention runs' }), 'runs-open');
    await t.hold(1200, 'runs-settle');
    await smoothScroll(page, 400);
    await t.glide(page.getByText(/Sold 4 at/).first(), 'to-sold', 1000);
    await t.hold(8000, 'payoff-hold');
  });
});
