import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { SYS } from '../scenes/v14-second-agent/data';
import { ardenAt, openB13 } from '../scenes/b13-star-map-clip/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/b13';
mkdirSync(ROOT, { recursive: true });

const record = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  await placePointer(page, 1100, 560);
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

const pick = async (t: Take, label: string, option: string | RegExp, name: string) => {
  await t.click(t.page.getByLabel(label), `${name}-open`, 900);
  await t.hold(1000, `${name}-menu`);
  t.mark(name);
  await t.click(t.page.getByRole('option', { name: option }), `${name}-pick`, 700);
};

const zoom = async (page: Page, notches: number, dy: number) => {
  for (let i = 0; i < notches; i += 1) {
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(220);
  }
};

test('B13 take', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  ardenAt.systemId = SYS.khanidPrime;
  ardenAt.stationId = null;
  await openB13(page, './travel/map', { warm: true, warmAssets: true });
  await page.waitForTimeout(5000);
  await page.mouse.move(820, 500);
  await zoom(page, Number(process.env.B13_ZOOM ?? 5), 400);
  await page.waitForTimeout(2500);
  await record(page, 'take1', async (t) => {
    t.mark('l1', 'wide map');
    await t.hold(1200, 'start');
    await t.glidePoint(860, 420, 'drift-1', 1800);
    await t.glidePoint(700, 520, 'drift-2', 1600);
    t.mark('l2', 'Color by');
    await pick(t, 'Color by', 'Ship and pod kills', 'kills');
    await t.hold(2800, 'kills-hold');
    await pick(t, 'Color by', 'Incursions', 'incursions');
    await t.hold(2800, 'incursions-hold');
    await pick(t, 'Color by', 'Security', 'security');
    await t.hold(1000, 'security-hold');
    t.mark('l3', 'search');
    await t.click(page.getByPlaceholder(/find a system/i), 'search-click', 900);
    await t.type('Domain', 'type-domain');
    await t.hold(700, 'typed-domain');
    await t.click(page.getByRole('option', { name: /^Domain/ }).first(), 'domain-pick', 700);
    t.mark('region', 'Domain region view');
    await t.hold(3200, 'region-hold');
    await t.click(page.getByRole('link', { name: 'New Eden' }), 'new-eden', 900);
    await t.hold(1500, 'back-hold');
    await t.click(page.getByPlaceholder(/find a system/i), 'search-2', 900);
    await t.type('Amarr', 'type-amarr');
    await t.hold(600, 'typed-amarr');
    await t.click(page.getByRole('option', { name: /^Amarr/ }).first(), 'amarr-pick', 700);
    t.mark('l4', 'Amarr panel');
    await t.hold(2200, 'panel-settle');
    await t.glide(page.getByText('Jumps from you'), 'to-facts', 900);
    await t.hold(1500, 'facts-hold');
    await t.glide(page.getByText('Ship kills 1h'), 'to-kills', 700);
    await t.hold(1000, 'kills-fact-hold');
    t.mark('gate-kills');
    await t.glide(page.getByText(/kill within 300 km/), 'to-gate-kills', 900);
    await t.hold(1500, 'gate-kills-hold');
    t.mark('yours-here');
    await t.glide(page.getByText('Arden Kessil', { exact: true }).last(), 'to-yours', 900);
    await t.hold(1500, 'yours-hold');
    t.mark('clone-chip');
    await t.click(page.getByRole('button', { name: /^clone bay/i }), 'clone-chip', 900);
    await t.hold(1500, 'clone-hold');
    await t.glide(page.getByRole('button', { name: /^repair/i }), 'to-repair', 700);
    await t.hold(1500, 'repair-hold');
    t.mark('l5', 'right-click');
    await t.click(page.getByRole('button', { name: /^close/i }).first(), 'close-panel', 900);
    await t.hold(1000, 'closed');
    await t.glidePoint(632, 491, 'to-amarr-dot', 1000);
    await t.hold(400, 'hover-dot');
    await page.mouse.click(632, 491, { button: 'right' });
    t.mark('menu', 'system menu');
    await t.hold(1200, 'menu-open');
    await t.glide(page.getByText('Avoid Amarr', { exact: true }), 'to-avoid', 700);
    await t.hold(700, 'avoid-hold');
    await t.glide(page.getByText('Add note', { exact: true }), 'to-note', 600);
    await t.hold(700, 'note-hold');
    await t.glide(page.getByText('Jump Drive Range from here', { exact: true }), 'to-jdr', 600);
    await t.hold(900, 'jdr-hold');
    await t.click(page.getByText('Add Amarr as a stop', { exact: true }), 'add-stop', 800);
    t.mark('stop-added');
    await t.hold(2200, 'trip-drawn');
    t.mark('l6', 'Find nearest');
    await t.click(page.getByRole('button', { name: 'Find nearest' }), 'nearest', 900);
    await t.hold(1000, 'nearest-open');
    await pick(t, 'What to find', 'NPC station with a service', 'kind');
    await t.hold(900, 'kind-hold');
    await pick(t, 'Service', 'Clone bay', 'service');
    t.mark('results');
    await t.hold(1500, 'results-hold');
    const rows = page.getByRole('list', { name: 'Nearest' }).getByRole('button');
    await t.glide(rows.nth(1), 'to-row-1', 800);
    await t.hold(800, 'row-1');
    await t.glide(rows.nth(2), 'to-row-2', 600);
    await t.hold(800, 'row-2');
    t.mark('row-click');
    await t.click(rows.nth(3), 'row-3', 600);
    await t.hold(3000, 'flown');
    t.mark('l7', 'trip');
    await t.click(page.getByRole('button', { name: /^close/i }).first(), 'close-panel-2', 900);
    await t.hold(600, 'closed-2');
    await t.click(page.getByRole('button', { name: 'Fit', exact: true }), 'fit', 900);
    await t.hold(2500, 'fit-hold');
    t.mark('chip');
    await t.glide(page.getByRole('link', { name: /edit on route/i }), 'to-edit', 1000);
    await t.hold(3000, 'chip-hold');
    t.mark('l8', 'Follow');
    await t.click(page.getByLabel('Follow'), 'follow-open', 900);
    await t.hold(800, 'follow-menu');
    await t.click(page.getByRole('option', { name: 'Arden Kessil' }), 'follow-pick', 700);
    await t.hold(2500, 'follow-hold');
    await t.glide(page.getByText(/Stop 1 of 1/), 'to-progress', 900);
    t.mark('progress');
    ardenAt.systemId = SYS.kihtaled;
    await t.hold(6500, 'jump-1');
    t.mark('jumped-1');
    ardenAt.systemId = SYS.gousoviba;
    await t.hold(6500, 'jump-2');
    t.mark('jumped-2');
    await t.hold(2000, 'end');
  });
});

test('B13 follow', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  ardenAt.systemId = SYS.khanidPrime;
  ardenAt.stationId = null;
  await openB13(page, `./travel/map?stops=${SYS.amarr}`, { warm: true, warmAssets: true });
  await page.waitForTimeout(5000);
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await page.waitForTimeout(2500);
  await page.mouse.move(820, 560);
  await zoom(page, Number(process.env.B13_FOLLOW_ZOOM ?? 3), -300);
  await page.waitForTimeout(2000);
  await record(page, 'take2', async (t) => {
    await t.hold(1200, 'start');
    t.mark('follow');
    await t.click(page.getByLabel('Follow'), 'follow-open', 900);
    await t.hold(800, 'follow-menu');
    await t.click(page.getByRole('option', { name: 'Arden Kessil' }), 'follow-pick', 700);
    await t.hold(1500, 'follow-hold');
    await t.glide(page.getByText(/Stop 1 of 1/), 'to-progress-0', 900);
    await t.hold(1500, 'progress-hold');
    for (const [name, id] of [
      ['kihtaled', SYS.kihtaled],
      ['gousoviba', SYS.gousoviba],
      ['mimime', SYS.mimime],
    ] as const) {
      ardenAt.systemId = id;
      t.mark(`set-${name}`);
      await t.hold(6000, `${name}-hold`);
    }
    await t.hold(1500, 'end');
  });
});
