import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { openV14 } from '../scenes/v14-second-agent/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v14';
mkdirSync(ROOT, { recursive: true });

const watch = (page: Page) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
};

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
  console.log(
    'TAKE',
    id,
    r ? `${r.seconds.toFixed(1)}s ${r.frames} frames` : 'none',
    JSON.stringify(t['last'])
  );
};

const settle = (page: Page, ms = 6000) => page.waitForTimeout(ms);

const pick = async (
  t: Take,
  label: string,
  option: string | RegExp,
  name: string,
  exact = false
) => {
  const page = t.page;
  await t.click(page.getByLabel(label, { exact }), `${name}-open`);
  await t.hold(900, `${name}-menu`);
  t.mark(name);
  await t.click(page.getByRole('option', { name: option }), `${name}-pick`);
};

const wheelZoom = async (page: Page, notches: number, dy: number) => {
  for (let i = 0; i < notches; i += 1) {
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(220);
  }
};

const closePanel = (page: Page) => page.getByRole('button', { name: /^close/i }).first();

test('V14 ch02-map', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/pilot', { warm: true, warmAssets: true });
  await settle(page, 4000);
  await record(page, 'ch02-map', async (t) => {
    await t.hold(1200, 'start');
    t.mark('map-open', 'Travel, Map click');
    await t.click(page.getByRole('tab', { name: /^map/i }), 'map-tab');
    await t.hold(3000, 'map-settle');
    await t.glidePoint(800, 450, 'to-map', 1000);
    t.mark('new-eden', 'zooming out to all of New Eden');
    await wheelZoom(page, 16, 400);
    await t.hold(3500, 'new-eden-hold');
    t.mark('my-location', 'Go to my location');
    await t.click(page.getByRole('button', { name: 'Go to my location' }), 'my-location-click');
    await t.hold(3500, 'my-location-hold');
    await t.click(closePanel(page), 'close-panel');
    await t.hold(1200, 'panel-closed');
    await pick(t, 'Color by', 'Security', 'color-security');
    await t.hold(2500, 'security-hold');
    t.mark('lowsec-ring', 'Khanid Prime and Efa on screen, low-sec ring orange');
    await t.glidePoint(344, 737, 'to-efa', 1200);
    await t.hold(3500, 'lowsec-hold');
    await pick(t, 'Color by', 'Ship and pod kills', 'color-kills');
    await t.hold(2000, 'kills-hold');
    t.mark('efa-busy', 'Efa 23+7');
    await t.glidePoint(344, 737, 'to-efa-2', 1000);
    await t.hold(4000, 'efa-hold');
    t.mark('view-3d', '3D click');
    await t.click(page.getByRole('button', { name: '3D', exact: true }), '3d-click');
    await t.hold(5500, '3d-hold');
    t.mark('view-2d', '2D click');
    await t.click(page.getByRole('button', { name: '2D', exact: true }), '2d-click');
    await t.hold(2500, '2d-hold');
    await t.click(page.getByRole('button', { name: 'Go to my location' }), 'my-location-2');
    await t.hold(3500, 'end-hold');
  });
});

test('V14 ch03-nearest', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map', { warm: true, warmAssets: true });
  await settle(page, 6000);
  await record(page, 'ch03-nearest', async (t) => {
    await t.hold(1500, 'start');
    t.mark('nearest-open', 'Find nearest');
    await t.click(page.getByRole('button', { name: 'Find nearest' }), 'nearest-click');
    await t.hold(1500, 'nearest-hold');
    await pick(t, 'What to find', 'Mission agent', 'kind-agent');
    await t.hold(1000, 'kind-hold');
    await pick(t, 'Division', 'Security', 'division');
    await t.hold(600, 'division-hold');
    await pick(t, 'Level', 'Level 4', 'level', true);
    await t.hold(1500, 'level-hold');
    t.mark(
      'from-line',
      'From Khanid Prime, your Current System, counted with your Travel Settings.'
    );
    await t.glide(page.getByText(/counted with your Travel Settings/), 'to-from-line', 1000);
    await t.hold(3000, 'from-line-hold');
    t.mark('results', 'five rows');
    const rows = page.getByRole('list', { name: 'Nearest' }).getByRole('button');
    await t.glide(rows.nth(0), 'to-row-0', 1000);
    t.mark('row-here', 'Khanid Prime Here Open');
    await t.hold(2500, 'row-here-hold');
    await t.glide(rows.nth(1), 'to-row-1', 1000);
    t.mark('row-hostni', 'Hostni 4 jumps Open');
    await t.hold(4000, 'row-hostni-hold');
    await t.glide(rows.nth(2), 'to-row-2', 1000);
    t.mark('rows-needs', 'Azerakish, Inis-Ilix, Tew Needs 5.0');
    await t.hold(2500, 'row-2-hold');
    await t.glide(rows.nth(3), 'to-row-3', 800);
    await t.hold(2200, 'row-3-hold');
    await t.glide(rows.nth(4), 'to-row-4', 800);
    await t.hold(3500, 'row-4-hold');
  });
});

test('V14 ch04-hostni', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map', { warm: true, warmAssets: true });
  await settle(page, 6000);
  await page.getByRole('button', { name: 'Find nearest' }).click();
  await page.getByLabel('What to find').click();
  await page.getByRole('option', { name: 'Mission agent' }).click();
  await page.getByRole('list', { name: 'Nearest' }).waitFor();
  await settle(page, 3000);
  await record(page, 'ch04-hostni', async (t) => {
    await t.hold(1200, 'start');
    const rows = page.getByRole('list', { name: 'Nearest' }).getByRole('button');
    await t.glide(rows.nth(1), 'to-hostni-row', 1000);
    t.mark('click-hostni', 'Hostni row click');
    await t.click(rows.nth(1), 'hostni-click', 300, 400);
    await t.hold(1500, 'flying');
    await t.hold(2500, 'fly-settle');
    t.mark('fly-done', 'map centred on Hostni, panel open');
    await t.hold(1000, 'fly-done-hold');
    t.mark('facts', 'Jumps from you 4, Ship kills 1h 0, Jumps 1h 187');
    await t.glide(page.getByText('Jumps from you'), 'to-facts', 1000);
    await t.hold(3000, 'facts-hold');
    t.mark('stations', 'unfold Stations');
    await t.click(page.getByRole('button', { name: /^stations/i }), 'stations-click');
    await t.hold(2500, 'stations-hold');
    t.mark('chips', 'Clone bay 5, Repair 4 chips');
    await t.glide(page.getByRole('button', { name: /^clone bay/i }), 'to-chip-clone', 1000);
    await t.hold(2500, 'chip-clone-hold');
    await t.glide(page.getByRole('button', { name: /^repair/i }), 'to-chip-repair', 700);
    await t.hold(2500, 'chip-repair-hold');
    await t.glide(
      page.getByText('Hostni 7 - Moon 11 - Theology Council Tribunal', { exact: true }),
      'to-moon-11',
      1000
    );
    await t.hold(2000, 'moon-11-hold');
  });
});

test('V14 ch05-why', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map?system=30001690', { warm: true, warmAssets: true });
  await settle(page, 6000);
  await page.getByRole('button', { name: /^stations/i }).click();
  await settle(page, 1500);
  await record(page, 'ch05-why', async (t) => {
    await t.hold(1200, 'start');
    t.mark('station-link', 'station name click');
    await t.click(
      page.getByText('Hostni 7 - Moon 11 - Theology Council Tribunal', { exact: true }),
      'station-click'
    );
    await t.hold(6500, 'placeinfo-hold');
    t.mark('placeinfo', 'Place Info: owner Theology Council, services');
    t.mark('placeinfo-agents', 'Kohaskhach Rales Level 4 Security, Kaseevet Esraran Level 2');
    await t.glide(page.getByText('Kohaskhach Rales · Level 4 Security'), 'to-agents', 1000);
    await t.hold(6500, 'agents-hold');
    t.mark('owner-link', 'Theology Council link');
    await t.click(page.getByRole('link', { name: 'Theology Council', exact: true }), 'owner-click');
    await t.hold(5500, 'corp-hold');
    t.mark('corp-modal', 'Theology Council Show info');
    t.mark('standing', '5.40 Theology Council');
    await t.glide(page.getByText(/^5\.40$/).first(), 'to-standing', 1000);
    await t.hold(6000, 'standing-hold');
    t.mark('highest-note', 'Agents use your highest: Theology Council.');
    await t.glide(page.getByText('Agents use your highest: Theology Council.'), 'to-note', 1000);
    await t.hold(9000, 'note-hold');
    t.mark('access-pips', 'L1-L4 lit');
    await t.glide(page.getByText('L4', { exact: true }).first(), 'to-l4', 1000);
    await t.hold(6500, 'pips-hold');
  });
});

test('V14 ch06-agent', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map?system=30001690&info=corporation-1000093', {
    warm: true,
    warmAssets: true,
  });
  await settle(page, 7000);
  await record(page, 'ch06-agent', async (t) => {
    await t.hold(1200, 'start');
    t.mark('agents-list', 'Agents grouped by level');
    t.mark('l4-group', 'Level 4');
    await t.glide(page.getByText('Level 4', { exact: true }).first(), 'to-l4', 1000);
    await t.hold(3500, 'l4-hold');
    t.mark('kohaskhach', 'Kohaskhach Rales 4 jumps');
    await t.glide(page.getByText('4 jumps').first(), 'to-4-jumps', 1000);
    await t.hold(3000, 'jumps-hold');
    t.mark('agent-modal', 'click the name');
    await t.click(page.getByRole('link', { name: 'Kohaskhach Rales' }).first(), 'name-click');
    await t.hold(3000, 'agent-hold');
    t.mark('can-use', 'Yes. Level 4 needs 5.00; you have 5.40.');
    await t.glide(page.getByText(/Level 4 needs 5\.00; you have 5\.40/), 'to-can-use', 1000);
    await t.hold(5500, 'can-use-hold');
    t.mark('back', 'Back');
    await t.click(page.getByRole('button', { name: /^back/i }), 'back-click');
    await t.hold(3500, 'corp-again-hold');
    t.mark('corp-again', 'Theology Council again');
    await t.glidePoint(700, 500, 'to-scroll', 1000);
    await t.scrollBy(1500, 'scroll-bottom');
    await t.hold(1500, 'scrolled');
    t.mark('loyalty', 'Loyalty points None yet, Open LP store');
    await t.glide(page.getByText('Open LP store'), 'to-lp', 1000);
    await t.hold(3500, 'lp-hold');
    t.mark('close', 'close the modal');
    await t.click(page.getByRole('button', { name: /^close/i }).last(), 'close-click');
    await t.hold(2500, 'closed-hold');
  });
});

test('V14 ch07-route', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map?system=30001690', { warm: true, warmAssets: true });
  await settle(page, 6000);
  await record(page, 'ch07-route', async (t) => {
    await t.hold(1200, 'start');
    t.mark('add-stop-hostni', 'Add stop');
    await t.click(page.getByRole('button', { name: 'Add Hostni as a stop' }), 'add-stop-click');
    await t.hold(1500, 'line-drawing');
    t.mark('trip-drawn', 'Khanid Prime → Hostni · 4 jumps');
    await t.glide(
      page.getByText('Khanid Prime → Hostni', { exact: true }).filter({ visible: true }).first(),
      'to-chip',
      1000
    );
    await t.hold(2000, 'chip-hold');
    t.mark('edit-on-route', 'Edit on Route');
    await t.click(page.getByRole('link', { name: /edit on route/i }), 'edit-click');
    await t.hold(1500, 'route-settle');
    t.mark('route-safety', 'Route Safety summary');
    await t.glide(page.getByText('Chokepoints').first(), 'to-summary', 1000);
    await t.hold(2200, 'summary-hold');
    t.mark('quiet-stretch', 'fold row');
    await t.click(page.getByText(/kihtaled → mimime/i), 'fold-click');
    await t.hold(2500, 'fold-open-hold');
    await t.click(page.getByText(/kihtaled → mimime/i), 'fold-close');
    await t.hold(800, 'fold-closed');
    await t.glidePoint(1250, 600, 'to-rules', 1000);
    await t.scrollBy(700, 'scroll-rules');
    await t.click(page.getByRole('button', { name: /more route options/i }), 'more-options-click');
    await t.hold(800, 'more-open');
    await t.scrollBy(500, 'scroll-ship');
    t.mark('raven', 'Ship I am moving: Raven');
    await t.glide(page.getByText('Ship I am moving'), 'to-ship', 1000);
    await t.hold(2500, 'ship-hold');
    await t.scrollBy(-1500, 'scroll-top');
    await t.hold(800, 'scrolled-top');
    t.mark('trip-time', '≈ 5 min warp to 0');
    await t.glide(page.getByText(/warp to 0/), 'to-trip-time', 1000);
    await t.hold(3500, 'trip-time-hold');
    t.mark('back-to-map', 'Map tab');
    await t.click(page.getByRole('tab', { name: /^map/i }), 'map-tab');
    await t.hold(1500, 'map-hold');
    await t.click(page.getByPlaceholder(/find a system/i), 'search-click');
    await t.type('Amarr', 'type-amarr');
    await t.hold(1000, 'typed');
    t.mark('select-amarr', 'Amarr picked');
    await t.click(page.getByRole('option', { name: /^Amarr/ }).first(), 'amarr-pick');
    await t.hold(2000, 'amarr-hold');
    t.mark('add-stop-amarr', 'Add stop');
    await t.click(page.getByRole('button', { name: 'Add Amarr as a stop' }), 'add-amarr-click');
    await t.hold(2000, 'two-legs-settle');
    t.mark('two-legs', 'Khanid Prime → Hostni → Amarr · 11 jumps');
    await t.glide(
      page
        .getByText('Khanid Prime → Hostni → Amarr', { exact: true })
        .filter({ visible: true })
        .first(),
      'to-chip-2',
      1000
    );
    await t.hold(3500, 'chip-2-hold');
  });
});

test('V14 ch08-undock', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map?from=30003863&stops=30001690,30002187', {
    phase: 'later',
    warm: true,
    warmAssets: true,
  });
  await settle(page, 6000);
  await record(page, 'ch08-undock', async (t) => {
    await t.hold(1500, 'start');
    t.mark('route-tab', 'Route Safety tab');
    await t.click(page.getByRole('tab', { name: /^route safety/i }), 'route-tab-click');
    await t.hold(1500, 'route-settle');
    t.mark('waypoint', 'Set waypoints in game');
    await t.click(page.getByRole('button', { name: /set waypoints in game/i }), 'waypoints-click');
    await t.hold(1500, 'waypoints-sending');
    t.mark('waypoint-done', 'outcome shown');
    await t.hold(3500, 'waypoint-hold');
    t.mark('back-map', 'Map tab');
    await t.click(page.getByRole('tab', { name: /^map/i }), 'map-tab-click');
    await t.hold(1500, 'map-hold');
    t.mark('follow-on', 'Follow → Arden Kessil');
    await t.click(page.getByLabel('Follow'), 'follow-open');
    await t.hold(800, 'follow-menu');
    await t.click(page.getByRole('option', { name: 'Arden Kessil' }), 'follow-pick');
    await t.hold(2500, 'follow-hold');
    t.mark('progress', 'Stop 1 of 2 · 10 jumps left');
    await t.glide(page.getByText(/Stop 1 of 2/), 'to-progress', 1000);
    await t.hold(2500, 'progress-hold');
    t.mark('next-kills', 'next systems with gate kills');
    await t.glide(page.getByText(/Gousoviba: no gate kills/), 'to-next', 1000);
    await t.hold(2000, 'next-hold');
    t.mark('mimime-kill', 'Mimime: 1 kill within 300 km of the Hostni gate');
    await t.glide(page.getByText(/Mimime: 1 kill/), 'to-mimime', 1000);
    await t.hold(3500, 'mimime-hold');
    t.mark('characters', 'Fit: Arden, Mira, Tobin on screen');
    await t.click(page.getByRole('button', { name: 'Fit', exact: true }), 'fit-click');
    await t.hold(4000, 'fit-hold');
    t.mark('tobin-amarr', 'Tobin at Amarr');
    await t.glidePoint(1100, 205, 'to-tobin', 1000);
    await t.hold(2000, 'tobin-hold');
    t.mark('mira-home', 'Mira at Khanid Prime');
    await t.glidePoint(480, 770, 'to-mira', 1200);
    await t.hold(3000, 'mira-hold');
  });
});

test('V14 ch09-close', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map?stops=30001690,30002187&system=30001690', {
    warm: true,
    warmAssets: true,
  });
  await settle(page, 6000);
  await record(page, 'ch09-close', async (t) => {
    await t.hold(1500, 'start');
    t.mark('fit', 'Fit, both legs, Hostni selected');
    await t.click(page.getByRole('button', { name: 'Fit', exact: true }), 'fit-click');
    await t.hold(3000, 'fit-settle');
    await t.glidePoint(700, 820, 'rest', 1200);
    t.mark('calm-hold', 'calm hold');
    await t.hold(9500, 'calm');
  });
});
