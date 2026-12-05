import { test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { openB16 } from '../scenes/b16-assets-ships/world';

test.setTimeout(3_000_000);
const HOLD_SCALE = Number(process.env.HOLD_SCALE ?? 0.6);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/b16';
mkdirSync(ROOT, { recursive: true });

const record = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  await placePointer(page, 1100, 560);
  const t = new Take(page, id, `${ROOT}/${id}`);
  const hold = t.hold.bind(t);
  t.hold = (ms: number, name?: string) => hold(Math.max(500, ms * HOLD_SCALE), name);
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

const rightClick = async (t: Take, target: Locator, name: string, x: number) => {
  const box = (await target.boundingBox())!;
  const py = box.y + box.height / 2;
  await t.glidePoint(x, py, `${name}-glide`, 900);
  await t.page.waitForTimeout(350);
  await t.page.mouse.click(x, py, { button: 'right' });
};

test('B16 take', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openB16(page, './assets/ships');
  await page.waitForTimeout(3000);
  const row = page.getByText('Halcyon Drake 2').first();
  await row.click({ button: 'right' });
  await page.getByText('Show fitting', { exact: true }).click();
  await page.waitForTimeout(25_000);
  await page.goBack();
  await page.waitForTimeout(6000);
  await record(page, 'take1', async (t) => {
    t.mark('l1', 'ships list');
    await t.hold(1000, 'start');
    await t.glide(page.getByText('Quiet Lantern'), 'to-first', 1000);
    await t.hold(1200, 'first-hold');
    await t.glide(
      page.getByText('Nourvukaiken 3 - Caldari Navy Assembly Plant').first(),
      'to-location',
      900
    );
    await t.hold(1200, 'location-hold');
    await t.glide(page.getByRole('columnheader', { name: /Jumps/ }), 'to-jumps', 900);
    await t.hold(1500, 'jumps-hold');
    t.mark('l2', 'all characters');
    await t.click(
      page.getByRole('button', { name: /^(This|All) characters?/ }),
      'picker-open',
      900
    );
    await t.hold(900, 'picker-menu');
    await t.click(page.getByText(/^All characters/).first(), 'picker-all', 700);
    t.mark('alts', 'all characters list');
    await t.hold(2500, 'alts-hold');
    await t.click(page.getByPlaceholder(/ship, hull or location/i), 'search-click', 900);
    await t.type('Drake', 'type-drake');
    t.mark('drake', 'search Drake');
    await t.hold(2500, 'drake-hold');
    t.mark('l3', 'right-click ship');
    await rightClick(t, page.getByText('Halcyon Drake 2').first(), 'drake-2', 900);
    t.mark('menu', 'ship menu');
    await t.hold(1200, 'menu-open');
    await t.glide(page.getByText('Plan route', { exact: false }).first(), 'to-route', 700);
    await t.hold(800, 'route-hold');
    await t.glide(page.getByText(/open .*assets/i).first(), 'to-station-assets', 700);
    await t.hold(800, 'assets-hold');
    t.mark('l4', 'show fitting');
    await t.click(page.getByText('Show fitting', { exact: true }), 'show-fitting', 700);
    await t.hold(4500, 'fitting-hold');
    t.mark('fitting', 'fittings editor');
    await t.hold(1500, 'end');
  });
});
