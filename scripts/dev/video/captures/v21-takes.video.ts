import { mkdirSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { clickHere, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { NEXUS_FREENET, SYS, openV21 } from '../scenes/v21-winter-nexus/world';

test.setTimeout(3_000_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v21';
mkdirSync(ROOT, { recursive: true });
const ONLY = process.env.V21_ONLY;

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

const wheel = async (t: Take, notches: number, dy: number, name: string) => {
  t.mark(name);
  for (let i = 0; i < notches; i += 1) {
    await t.page.mouse.wheel(0, dy);
    await t.page.waitForTimeout(260);
  }
};

const pickColor = async (t: Take, option: string, name: string) => {
  await t.click(t.page.getByRole('combobox', { name: 'Color by' }), `${name}-open`, 900);
  await t.hold(700, `${name}-list`);
  await t.click(t.page.getByRole('option', { name: option, exact: true }), `${name}-pick`, 700);
};

test('V21 a-map', async ({ page }) => {
  test.skip(ONLY !== undefined && ONLY !== 'a-map');
  await openV21(page, './travel/map?colorBy=npcKills', SYS.nourvukaiken);
  await page.getByRole('combobox', { name: 'Color by' }).waitFor({ timeout: 90_000 });
  await page.waitForTimeout(4000);
  await record(page, 'a-map', async (t) => {
    t.mark('open', 'map at home, Nourvukaiken');
    await t.hold(5000, 'open-hold');
    t.mark('search', 'search Kaimon');
    await t.click(page.getByPlaceholder(/find a system/i), 'search-click');
    await t.type('Kaimon', 'type-kaimon');
    await t.hold(900, 'options');
    await t.click(page.getByRole('option', { name: /Kaimon/ }).first(), 'pick-kaimon', 700);
    await t.hold(3500, 'fly-kaimon');
    t.mark('mark', 'menu, Mark area, 2 jumps');
    await t.click(page.getByRole('button', { name: /More actions/ }).first(), 'menu-click', 1000);
    await t.hold(700, 'menu-open');
    await t.glide(page.getByRole('menuitem', { name: 'Mark area' }), 'to-mark-area', 700);
    await t.hold(900, 'submenu');
    const markBox = (await page.getByRole('menuitem', { name: 'Mark area' }).boundingBox())!;
    await t.glidePoint(markBox.x + 6, markBox.y + markBox.height / 2, 'mark-left-edge', 400);
    const offBox = (await page.getByRole('menuitemradio', { name: 'Off' }).boundingBox())!;
    await t.glidePoint(
      offBox.x + offBox.width - 30,
      markBox.y + markBox.height / 2,
      'into-submenu',
      400
    );
    await t.click(page.getByRole('menuitemradio', { name: '2 jumps' }), 'two-jumps', 600);
    await t.hold(3500, 'ring-hold');
    t.mark('close-panel', 'close the panel');
    await t.click(page.getByRole('button', { name: 'Close', exact: true }).first(), 'close', 900);
    await t.hold(2500, 'area-hold');
    await t.glidePoint(900, 600, 'to-zoom-out', 900);
    await wheel(t, 3, 300, 'zoom-out');
    await t.hold(2000, 'wide-hold');
    await t.glidePoint(1081, 362, 'to-vellaine', 1100);
    await t.hold(2200, 'vellaine-hold');
    await t.glidePoint(1107, 714, 'to-new-caldari', 1100);
    await t.hold(2200, 'new-caldari-hold');
    await t.glidePoint(900, 600, 'to-zoom-in', 1000);
    await wheel(t, 3, -300, 'zoom-in');
    await t.hold(3500, 'numbers-hold');
    t.mark('ahynada');
    await t.glidePoint(761, 642, 'to-ahynada', 1100);
    await t.hold(4500, 'ahynada-hold');
    t.mark('kausaaja');
    await t.glidePoint(761, 513, 'to-kausaaja', 1000);
    await t.hold(3500, 'kausaaja-hold');
    t.mark('jumps');
    await pickColor(t, 'Jumps', 'jumps');
    await t.hold(1000, 'jumps-settle');
    await t.glidePoint(761, 513, 'to-kausaaja-2', 1000);
    await t.hold(4000, 'jumps-hold');
    t.mark('ships');
    await pickColor(t, 'Ship and pod kills', 'ships');
    await t.hold(1000, 'ships-settle');
    await t.glidePoint(761, 513, 'to-kausaaja-3', 1000);
    await t.hold(3500, 'ships-hold');
    t.mark('select', 'click Kausaaja, Add stop');
    await t.hold(400, 'pre-click');
    t.mark('click-kausaaja');
    await clickHere(page);
    await t.hold(2500, 'panel-open');
    await t.click(page.getByRole('button', { name: 'Add Kausaaja as a stop' }), 'add-stop', 1000);
    await t.hold(5000, 'route-hold');
  });
});

test('V21 b-store', async ({ page }) => {
  test.skip(ONLY !== undefined && ONLY !== 'b-store');
  await openV21(page, `./wallet/lp-store/${NEXUS_FREENET}`, SYS.kausaaja);
  await page
    .getByRole('button', { name: 'Worth / item', exact: true })
    .first()
    .waitFor({ timeout: 90_000 });
  await page.waitForTimeout(3000);
  await record(page, 'b-store', async (t) => {
    t.mark('open', 'Nexus FreeNet store');
    await t.hold(4000, 'open-hold');
    t.mark('groups');
    await t.glide(page.getByText(/^Paid in True Cryonic Component/).first(), 'to-group-true', 1100);
    await t.hold(1500, 'group-hold');
    t.mark('costs');
    await t.glide(
      page
        .getByRole('row', { name: /Perseverance/ })
        .first()
        .getByText(/^400$/)
        .first(),
      'to-cost-column',
      1100
    );
    await t.hold(1800, 'cost-column-hold');
    await t.glide(page.getByText(/^Cryonic Component$/).first(), 'to-held', 1100);
    await t.hold(2200, 'held-hold');
    t.mark('worth');
    await t.glide(
      page.getByRole('button', { name: 'Worth / item', exact: true }).first(),
      'to-worth',
      1000
    );
    await t.hold(2200, 'worth-hold');
    t.mark('picker');
    await t.click(page.getByRole('button', { name: 'Columns' }).last(), 'columns-click', 300);
    await t.hold(900, 'columns-open');
    await t.click(
      page.getByRole('menuitemcheckbox', { name: /Still needed/ }),
      'still-needed-on',
      300
    );
    await page.keyboard.press('Escape');
    await t.hold(600, 'still-needed-settle');
    await t.glide(
      page
        .getByRole('row', { name: /Shadow/ })
        .first()
        .getByText(/^5,800$/)
        .first(),
      'to-still-needed',
      1200
    );
    await t.hold(1800, 'still-needed-hold');
    t.mark('scroll-cryo');
    await t.glide(page.getByText(/^Paid in Cryonic Component/).first(), 'to-group-cryo', 1100);
    await t.hold(1500, 'cryo-group-hold');
    t.mark('shadow');
    await t.glide(
      page
        .getByRole('row', { name: /Shadow/ })
        .first()
        .getByText(/K$/)
        .first(),
      'to-shadow',
      1100
    );
    await t.hold(2500, 'shadow-hold');
    await t.click(
      page
        .getByRole('row', { name: /Shadow/ })
        .first()
        .getByText(/K$/)
        .first(),
      'shadow-click',
      300
    );
    await t.hold(1200, 'shadow-detail-settle');
    await t.glide(page.getByText(/^10,000 Cryonic Component/).first(), 'to-shadow-cost', 1100);
    await t.hold(4500, 'shadow-cost-hold');
    t.mark('others');
    const worths = page
      .getByRole('row')
      .filter({ has: page.getByText(/^Wightstorm Nirvana/) })
      .first()
      .getByText(/K$/)
      .first();
    await t.glide(worths, 'to-boosters', 1200);
    await t.hold(800, 'boosters');
    await t.glide(
      page
        .getByRole('row', { name: /True Sansha Small Shield Extender/ })
        .first()
        .getByText(/K$/)
        .first(),
      'down-the-column',
      2200
    );
    await t.hold(2000, 'others-hold');
    t.mark('perseverance');
    await t.glide(
      page
        .getByRole('row', { name: /Perseverance/ })
        .first()
        .getByText(/K$/)
        .first(),
      'to-perseverance',
      1300
    );
    await t.hold(1500, 'perseverance-hover');
    await t.click(
      page
        .getByRole('row', { name: /Perseverance/ })
        .first()
        .getByText(/K$/)
        .first(),
      'perseverance-click',
      300
    );
    await t.hold(1200, 'perseverance-settle');
    await t.glide(
      page.getByText(/^400 True Cryonic Component/).first(),
      'to-perseverance-cost',
      1100
    );
    await t.hold(4500, 'perseverance-hold');
    t.mark('swap');
    await t.glide(page.getByRole('row', { name: /^Cryonic Component/ }).first(), 'to-swap', 1100);
    await t.hold(4000, 'swap-hold');
    await t.scrollBy(-900, 'scroll-top');
    await t.hold(800, 'top');
    t.mark('nearest');
    await t.glide(page.getByText(/^Nearest station/).first(), 'to-nearest', 1100);
    await t.hold(1200, 'nearest-hold-a');
    await t.glide(page.getByRole('link', { name: /Tunttaras/ }).first(), 'to-tunttaras', 800);
    await t.hold(6000, 'nearest-hold');
  });
});
