import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openV10, TOBIN_ROUTE_SETTINGS, v10State } from '../scenes/v10-moving-house/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/v10-smoke';
mkdirSync(OUT, { recursive: true });
const ONLY = (process.env.V10_ONLY ?? '').split(',').filter(Boolean);
const on = (id: string) => ONLY.length === 0 || ONLY.includes(id);

async function shot(page: Page, name: string, wait = 2500) {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

test('V10 ch02 assets', async ({ page }) => {
  test.skip(!on('ch02'));
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openV10(page, './assets?chars=all');
  await page
    .getByText(/Dodixie/)
    .first()
    .waitFor({ timeout: 40_000 });
  await shot(page, 'ch01-assets-by-name', 4000);
  await page
    .getByRole('combobox', { name: /sort/i })
    .first()
    .click()
    .catch((e) => console.log('sort', String(e).slice(0, 80)));
  await page.waitForTimeout(800);
  console.log('SORTOPTS', (await page.getByRole('option').allInnerTexts()).join(' / '));
  await shot(page, 'ch01-assets-sort-menu', 300);
  await page
    .getByRole('option', { name: /jumps|distance/i })
    .first()
    .click()
    .catch((e) => console.log('opt', String(e).slice(0, 80)));
  await shot(page, 'ch01-assets-by-jumps', 2500);
  console.log(
    'ITEMS',
    (await page.locator('main').innerText()).replace(/\n+/g, ' | ').slice(0, 1500)
  );
  await page.goto('./assets/ships?chars=all');
  await page.waitForTimeout(4000);
  await shot(page, 'ch01-ships-all', 3000);
  console.log(
    'SHIPS',
    (await page.locator('main').innerText()).replace(/\n+/g, ' | ').slice(0, 1500)
  );
});

test('V10 ch04 move', async ({ page }) => {
  test.skip(!on('ch04'));
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openV10(page, './assets/move?chars=all', { state: { vexor: true } });
  await page.waitForTimeout(4000);
  await shot(page, 'ch04-move-0-picker', 500);
  console.log(
    'PICKER',
    (await page.locator('main').innerText()).replace(/\n+/g, ' | ').slice(0, 1500)
  );
  await page
    .getByRole('checkbox', { name: /Dodixie 9/ })
    .first()
    .check();
  await page
    .getByRole('checkbox', { name: /Botane/ })
    .first()
    .check();
  await shot(page, 'ch04-move-1-ticked', 800);
  await page
    .getByRole('button', { name: /Pick a system/i })
    .first()
    .click();
  await page.keyboard.type('3ZTV', { delay: 60 });
  await page.waitForTimeout(1500);
  await page
    .getByRole('option', { name: /3ZTV-V/ })
    .first()
    .click();
  await shot(page, 'ch04-move-2-destination', 2500);
  await page.getByRole('button', { name: /show plan/i }).click();
  await page.getByText('Hauler', { exact: true }).first().waitFor({ timeout: 40_000 });
  await page.waitForTimeout(4000);
  await page
    .getByRole('radio', { name: /Mastodon/ })
    .first()
    .check();
  await page.waitForTimeout(2000);
  await page.getByRole('textbox', { name: /cap per haul/i }).click();
  await page.keyboard.type('1500000000', { delay: 60 });
  await shot(page, 'ch04-move-3-plan', 3500);
  console.log(
    'PLAN',
    (await page.locator('main').innerText()).replace(/\n+/g, ' | ').slice(0, 3500)
  );
  await page
    .getByText(/load into vexor/i)
    .first()
    .scrollIntoViewIfNeeded();
  await shot(page, 'ch04-move-3b-vexor-hold', 1200);
  await page
    .getByText(/haul 1 of 1/i)
    .last()
    .scrollIntoViewIfNeeded();
  await shot(page, 'ch04-move-3c-botane-haul', 1200);
  await page
    .getByRole('button', { name: /pack it/i })
    .last()
    .click();
  await shot(page, 'ch04-move-4-pack-warning', 1200);
  console.log(
    'PACK',
    (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1500)
  );
  await page.getByRole('button', { name: /cancel/i }).click();
  await page.waitForTimeout(800);
  await shot(page, 'ch04-move-5-fly-it', 2500);
  console.log(
    'FLY',
    (await page.locator('main').innerText()).replace(/\n+/g, ' | ').slice(0, 3500)
  );
});

test('V10 ch03 below market', async ({ page }) => {
  test.skip(!on('ch03'));
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openV10(page, './contracts', { warm: false });
  await page.waitForTimeout(5000);
  await page.getByRole('tab', { name: /item search/i }).click();
  await page.waitForTimeout(5000);
  await page
    .getByRole('button', { name: /below market/i })
    .first()
    .click();
  await page.waitForTimeout(9000);
  await shot(page, 'ch03-below-all', 500);
  await page
    .getByRole('button', { name: /filter/i })
    .first()
    .click();
  await page.waitForTimeout(800);
  await shot(page, 'ch03-filter-open', 300);
  await page
    .getByText('Any distance', { exact: true })
    .first()
    .click()
    .catch((e) => console.log('dist', String(e).slice(0, 100)));
  await page.waitForTimeout(800);
  await shot(page, 'ch03-distance-menu', 300);
  await page
    .getByRole('option', { name: /within 5 jumps/i })
    .first()
    .click()
    .catch((e) => console.log('opt', String(e).slice(0, 100)));
  await page.waitForTimeout(5000);
  await shot(page, 'ch03-below-5', 500);
  await page
    .getByText(/Vexor Navy Issue/)
    .first()
    .click();
  await page.waitForTimeout(6000);
  await shot(page, 'ch03-vexor-detail', 500);
  console.log((await page.locator('main').innerText()).replace(/\n+/g, ' | ').slice(0, 1800));
});

test('V10 ch06 courier', async ({ page }) => {
  test.skip(!on('ch06'));
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openV10(page, './contracts/courier', {
    warm: false,
    state: {
      vexor: true,
      here: { systemId: 30002661, stationId: null, structureId: 1_040_200_300_401 },
    },
  });
  await page.getByRole('tab', { name: /courier/i }).click();
  await page.waitForTimeout(9000);
  await shot(page, 'ch06-courier-0', 500);
  await page
    .getByRole('button', { name: /filter/i })
    .first()
    .click();
  await page.waitForTimeout(800);
  await page.getByPlaceholder(/max volume/i).click();
  await page.keyboard.type('39800', { delay: 60 });
  await page.waitForTimeout(2500);
  await shot(page, 'ch06-courier-volume', 300);
  await page
    .getByText('Gank gate')
    .first()
    .click({ position: { x: 5, y: 5 } })
    .catch(() => undefined);
  await page
    .getByRole('row')
    .filter({ hasText: 'Balle' })
    .first()
    .click({ position: { x: 20, y: 10 } });
  await page.waitForTimeout(4000);
  await shot(page, 'ch06-detail-top', 300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  await page
    .getByRole('row')
    .filter({ hasText: 'Eglennaert' })
    .first()
    .click({ position: { x: 20, y: 10 } });
  await page.waitForTimeout(4500);
  await shot(page, 'ch06-detail-next', 300);
  console.log((await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(-2500));
});

async function top(page: Page) {
  await page.getByText('Haul in progress').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
}

async function reachHaul(page: Page) {
  await page
    .getByRole('checkbox', { name: /Dodixie 9/ })
    .first()
    .check();
  await page
    .getByRole('checkbox', { name: /Botane/ })
    .first()
    .check();
  await page
    .getByRole('button', { name: /Pick a system/i })
    .first()
    .click();
  await page.keyboard.type('3ZTV', { delay: 40 });
  await page.waitForTimeout(1200);
  await page
    .getByRole('option', { name: /3ZTV-V/ })
    .first()
    .click();
  await page.getByRole('button', { name: /show plan/i }).click();
  await page.getByText('Hauler', { exact: true }).first().waitFor({ timeout: 40_000 });
  await page.waitForTimeout(3000);
  await page
    .getByRole('radio', { name: /Mastodon/ })
    .first()
    .check();
  await page.getByRole('textbox', { name: /cap per haul/i }).click();
  await page.keyboard.type('1500000000', { delay: 30 });
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: /show my route/i }).click();
  await page.getByText('Haul in progress').first().waitFor({ timeout: 40_000 });
  await page.waitForTimeout(6000);
}

test('V10 ch05 haul in progress', async ({ page }) => {
  test.skip(!on('ch05'));
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openV10(page, './assets/move?chars=all', { state: { vexor: true } });
  await page.waitForTimeout(5000);
  await reachHaul(page);
  await top(page);
  await shot(page, 'ch05-haul-1', 1500);
  await page
    .getByRole('button', { name: /mark done/i })
    .first()
    .click();
  await top(page);
  await shot(page, 'ch05-haul-1b-leg1-done', 1500);
  console.log(
    'HAUL',
    (await page.locator('main').innerText()).replace(/\n+/g, ' | ').slice(0, 3500)
  );
  v10State.here = { systemId: 30002661, stationId: null, structureId: 1_040_200_300_401 };
  await page.waitForTimeout(1000);
  await page.reload();
  await page.waitForTimeout(9000);
  await top(page);
  await shot(page, 'ch05-haul-2-at-botane', 1500);
  console.log(
    'HAUL2',
    (await page.locator('main').innerText()).replace(/\n+/g, ' | ').slice(0, 3500)
  );
});

test('V10 ch07b ways', async ({ page }) => {
  test.skip(!on('ch07b'));
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openV10(page, './travel/route?from=30002659&stops=30004628', { warmAssets: false });
  await page.waitForTimeout(9000);
  await shot(page, 'ch06-route-0', 500);
  await page.getByLabel('Route ship').first().click();
  await page.waitForTimeout(800);
  console.log('SHIPOPTS', (await page.getByRole('option').allInnerTexts()).join(' / '));
  await page
    .getByRole('option', { name: /Mastodon/ })
    .first()
    .click();
  await shot(page, 'ch06-route-1-mastodon', 4000);
  console.log(
    'ROUTE1',
    (await page.locator('main').innerText())
      .replace(/\n+/g, ' | ')
      .replace(/\t/g, ' ')
      .slice(0, 1800)
  );
  const mainText = async () =>
    (await page.locator('main').innerText()).replace(/\n+/g, ' | ').replace(/\t/g, ' ');
  await page
    .getByLabel(/Route through Thera/i)
    .first()
    .check();
  await shot(page, 'ch06-route-2-thera-on', 4000);
  console.log(
    'WAYS-THERA',
    (await mainText()).match(/WAYS TO FLY.{0,1200}/i)?.[0] ?? (await mainText()).slice(0, 1500)
  );
  await page.getByRole('button', { name: /more route options/i }).click();
  await page.waitForTimeout(1000);
  await page
    .getByLabel(/Skip holes with under/i)
    .first()
    .fill('3');
  await page
    .getByLabel(/Skip holes with under/i)
    .first()
    .blur();
  await shot(page, 'ch06-route-3-min-life', 3500);
  await page
    .getByRole('button', { name: /manage/i })
    .first()
    .click();
  await shot(page, 'ch06-route-4-ansiblex-dialog', 1500);
  console.log(
    'DIALOG',
    (
      await page
        .getByRole('dialog')
        .innerText()
        .catch(() => 'nodialog')
    )
      .replace(/\n+/g, ' | ')
      .slice(0, 1500)
  );
  await page
    .getByRole('button', { name: /find ansiblex/i })
    .first()
    .click()
    .catch((e) => console.log('find', String(e).slice(0, 80)));
  await shot(page, 'ch06-route-5-ansiblex-found', 4000);
  console.log(
    'DIALOG2',
    (
      await page
        .getByRole('dialog')
        .innerText()
        .catch(() => 'nodialog')
    )
      .replace(/\n+/g, ' | ')
      .slice(0, 1800)
  );
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  await page
    .getByLabel(/Use jump bridges/i)
    .first()
    .check();
  await shot(page, 'ch06-route-6-both', 4500);
  console.log(
    'WAYS-BOTH',
    (await mainText()).match(/WAYS TO FLY.{0,1500}/i)?.[0] ?? (await mainText()).slice(0, 1800)
  );
});

test('V10 ch08 carrier', async ({ page }) => {
  test.skip(!on('ch08'));
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openV10(page, './travel/route?from=30005000&stops=30004628', {
    active: 'tobin',
    settings: TOBIN_ROUTE_SETTINGS,
    warmAssets: false,
  });
  await page.waitForTimeout(9000);
  const mainText = async () =>
    (await page.locator('main').innerText()).replace(/\n+/g, ' | ').replace(/\t/g, ' ');
  await shot(page, 'ch07-carrier-0', 500);
  console.log('CARRIER0', (await mainText()).slice(0, 2600));
  await page
    .getByRole('button', { name: /Use Jump drive/i })
    .first()
    .click();
  await shot(page, 'ch07-carrier-1-jump-drive-in-use', 4000);
  console.log('JD', (await mainText()).slice(0, 4500));
  await page.getByText('Ladistier').first().scrollIntoViewIfNeeded();
  await page.locator('main').evaluate((el) => el.scrollBy(0, 250));
  await shot(page, 'ch07-carrier-2-landings', 1200);
  console.log(
    'DOCKS',
    JSON.stringify(
      await page.locator('main tr, main [role=row]').evaluateAll((rows) =>
        rows.slice(0, 8).map(
          (r) =>
            (r.textContent ?? '').slice(0, 30) +
            ' dock-svg=' +
            r.querySelectorAll('svg[aria-label], [aria-label*=ock]').length +
            ' ' +
            Array.from(r.querySelectorAll('[aria-label]'))
              .map((e) => e.getAttribute('aria-label'))
              .join(',')
        )
      )
    )
  );
  await page
    .getByRole('button', { name: /more route options/i })
    .click()
    .catch((e) => console.log('more', String(e).slice(0, 80)));
  await page.waitForTimeout(1500);
  console.log('RULES', (await mainText()).match(/ROUTE RULES.{0,2500}/)?.[0]);
  await shot(page, 'ch07-carrier-3-rules', 800);
});

test('V10 ch09 stock', async ({ page }) => {
  test.skip(!on('ch09'));
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openV10(page, './market/stock', { state: { atHome: true }, warmAssets: false });
  await page.waitForTimeout(6000);
  const mainText = async () =>
    (await page.locator('main').innerText()).replace(/\n+/g, ' | ').replace(/\t/g, ' ');
  await shot(page, 'ch08-stock-0', 500);
  console.log('STOCK0', (await mainText()).slice(0, 2500));
  await page
    .getByRole('button', { name: /new market/i })
    .first()
    .click();
  await page.waitForTimeout(1500);
  await page
    .getByLabel(/^Name/)
    .first()
    .fill('Lattice market')
    .catch((e) => console.log('name', String(e).slice(0, 80)));
  await page
    .getByPlaceholder(/Search stations and structures/i)
    .first()
    .click();
  await page.keyboard.type('Lattice', { delay: 40 });
  await page.waitForTimeout(2500);
  await shot(page, 'ch08-stock-1-newmarket', 300);
  console.log('OPTS', (await page.getByRole('option').allInnerTexts()).join(' / '));
  await page
    .getByRole('option', { name: /Lattice/ })
    .first()
    .click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /^create$/i }).click();
  await page.waitForTimeout(4000);
  await shot(page, 'ch08-stock-2-created', 300);
  console.log('STOCK1', (await mainText()).slice(0, 2000));
  await page
    .getByRole('button', { name: /actions for/i })
    .first()
    .click();
  await shot(page, 'ch08-stock-3-menu', 800);
  await page.getByRole('menuitem', { name: /paste/i }).first().click();
  await page.waitForTimeout(1200);
  const list = [
    'Nanite Repair Paste 6000',
    'Void M 100000',
    'Null M 150000',
    'Antimatter Charge M 150000',
    'Scourge Fury Heavy Missile 80000',
    'Nitrogen Fuel Block 2000',
    'Oxygen Isotopes 20000',
  ].join('\n');
  await page.getByRole('dialog').getByRole('textbox').fill(list);
  await shot(page, 'ch08-stock-4-paste', 500);
  await page.getByRole('dialog').getByRole('button', { name: /^add$/i }).click();
  await page.waitForTimeout(6000);
  await shot(page, 'ch08-stock-5-result', 1500);
  console.log('STOCK2', (await mainText()).slice(0, 3000));
});
