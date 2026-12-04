import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import {
  esiPosts,
  openV12,
  priceDrops,
  orderIdOfName,
  seedUndercutSamples,
} from '../scenes/v12-trader-run/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/v12-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 2500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png` });
};
const watch = (page: Page) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200));
  });
  page.on('requestfailed', (r) =>
    console.log('REQFAIL', r.url().slice(0, 140), r.failure()?.errorText)
  );
};

test('V12 smoke hauling', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV12(page, './market/hauling', { state: 'haul' });
  await shot(page, 'ch02-hauling', 12000);
});

test('V12 smoke ship', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV12(page, './market/hauling', { state: 'haul' });
  await page.waitForTimeout(9000);
  await page.getByRole('button', { name: 'Cargo space' }).first().click();
  await shot(page, 'ch03-cargo-popover', 1500);
  await page.getByPlaceholder('Search all ships').fill('Mastodon');
  await shot(page, 'ch03-ship-search', 1500);
  await page
    .getByRole('button', { name: /Mastodon/ })
    .first()
    .click();
  await shot(page, 'ch03-mastodon-picked', 3500);
  console.log(
    'BTNS',
    (
      await page
        .locator('main button')
        .evaluateAll((els) =>
          els.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30))
        )
    ).join(' | ')
  );
  await page
    .getByRole('button', { name: /filters/i })
    .first()
    .click();
  await shot(page, 'ch03-filters', 1500);
  const spend = page.getByLabel('Max spend');
  await spend.click();
  await page.keyboard.type('1000000000', { delay: 60 });
  await page.keyboard.press('Enter');
  await shot(page, 'ch03-maxspend-typed', 1500);
  await page.keyboard.press('Escape');
  await shot(page, 'ch03-maxspend-trip', 4000);
  await page.getByRole('button', { name: 'Find items to fill it' }).click();
  await shot(page, 'ch03-fill-running', 600);
  await shot(page, 'ch03-fill-done', 12000);
  console.log(
    'RAIL',
    (
      await page
        .getByRole('region', { name: 'Trip' })
        .innerText()
        .catch(() => '')
    ).replace(/\n+/g, ' / ')
  );
  console.log(
    'RAIL2',
    (
      await page
        .locator('aside, [class*=rail]')
        .first()
        .innerText()
        .catch(() => '')
    )
      .replace(/\n+/g, ' / ')
      .slice(0, 900)
  );
});

test('V12 smoke open', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV12(page, './market/orders', { state: 'morning' });
  await page.waitForTimeout(6000);
  await seedUndercutSamples(page, orderIdOfName('Imperial Navy Gamma S'));
  await page.reload();
  await shot(page, 'ch06-open-morning', 9000);
  console.log(
    'OPEN',
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 1500)
  );
  await page.getByText(/^All \(8\)/).click();
  await shot(page, 'ch06-open-all', 2500);
  console.log(
    'ALL',
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 2500)
  );
  await page.getByText('Imperial Navy Xray M').first().click();
  await shot(page, 'ch06-order-a', 4000);
  console.log(
    'A',
    (
      await page
        .getByRole('dialog')
        .innerText()
        .catch(() => 'no dialog')
    )
      .replace(/\n+/g, ' / ')
      .slice(0, 3000)
  );
  console.log(
    'DLGS',
    await page.getByRole('dialog').count(),
    await page.locator('[aria-modal]').count(),
    page.url()
  );
  console.log(
    'DBTN',
    (
      await page
        .getByRole('dialog')
        .getByRole('button')
        .evaluateAll((els) =>
          els.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 50))
        )
    ).join(' | ')
  );
  await page
    .getByRole('dialog')
    .getByText(/what it cost you/i)
    .first()
    .click();
  await shot(page, 'ch06-order-a-cost', 1500);
  console.log(
    'ACOST',
    (await page.getByRole('dialog').innerText()).replace(/\n+/g, ' / ').slice(0, 3000)
  );
  await page
    .getByRole('dialog')
    .getByText(/why the broker fee/i)
    .first()
    .click()
    .catch(() => console.log('no why-broker'));
  await shot(page, 'ch06-order-a-why', 1500);
  console.log(
    'AWHY',
    (await page.getByRole('dialog').innerText()).replace(/\n+/g, ' / ').slice(0, 3500)
  );
  await page.keyboard.press('Escape');
  await page.getByText('Imperial Navy Ultraviolet S').first().click();
  await shot(page, 'ch07-order-b', 4000);
  await page
    .getByRole('dialog')
    .getByText(/other ways out/i)
    .first()
    .click();
  await shot(page, 'ch07-order-b-exits', 2500);
  console.log(
    'B',
    (
      await page
        .getByRole('dialog')
        .innerText()
        .catch(() => 'no dialog')
    )
      .replace(/\n+/g, ' / ')
      .slice(0, 3500)
  );
});

const MASTODON_CARGO = {
  key: 'haulingCargo',
  value: { label: 'Mastodon', holds: [{ kind: 'general', capacityM3: 67000 }] },
};

test('V12 smoke shop', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openV12(page, './market/hauling?spend=1000000000', {
    state: 'haul',
    settings: [MASTODON_CARGO],
  });
  await page.waitForTimeout(9000);
  await page
    .getByRole('checkbox', { name: 'Include Imperial Navy Radio M in the multibuy list' })
    .uncheck();
  await page.getByText('Imperial Navy Multifrequency M').first().click();
  await shot(page, 'ch04-detail', 2500);
  console.log(
    'DETAIL',
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(-2500)
  );
  await page.getByText('Show the math').first().click();
  await shot(page, 'ch04-math', 2000);
  await page.getByRole('button', { name: 'Copy multibuy list' }).first().click();
  await shot(page, 'ch04-copied', 800);
  console.log('CLIP', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
  await page.getByRole('button', { name: 'Hauling actions' }).first().click();
  await shot(page, 'ch04-actions', 800);
  await page
    .getByRole('menuitem', { name: /Show multibuy list/ })
    .click()
    .catch(() => console.log('no menu item'));
  await shot(page, 'ch04-list', 2000);
  console.log('LIST', (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(-1500));
});

test('V12 smoke trip', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openV12(page, './market/hauling?spend=1000000000', {
    state: 'haul',
    settings: [MASTODON_CARGO],
  });
  await page.waitForTimeout(9000);
  await page
    .getByRole('checkbox', { name: 'Include Imperial Navy Radio M in the multibuy list' })
    .uncheck();
  await shot(page, 'trip-before-fill', 1500);
  await page.getByRole('button', { name: 'Find items to fill it' }).click();
  await page.waitForTimeout(15000);
  await shot(page, 'trip-fill-found', 500);
  const rail = page.locator('div', { hasText: /^Trip/ }).last();
  console.log(
    'FILLPANEL',
    (await page.getByText('Fill the free space').locator('xpath=..').innerText()).replace(
      /\n+/g,
      ' / '
    )
  );
  await page.getByRole('button', { name: /^Add \d/ }).click();
  await shot(page, 'trip-after-add', 2500);
  console.log(
    'FILLPANEL2',
    (await page.getByText('Fill the free space').locator('xpath=..').innerText()).replace(
      /\n+/g,
      ' / '
    )
  );
  await page.getByRole('button', { name: 'Copy multibuy list' }).first().click();
  console.log('CLIP', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
  void rail;
});

test('V12 smoke evening and tx', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV12(page, './market/orders', { state: 'evening' });
  await shot(page, 'ch05-evening-open', 10000);
  console.log('EVE', (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 900));
  const info = page
    .getByText(/Order slots \d+/)
    .first()
    .locator('xpath=following::*[1]');
  await info.hover();
  await shot(page, 'ch05-slots-tooltip', 1200);
  console.log(
    'SLOTTIP',
    (
      await page
        .getByRole('tooltip')
        .allInnerTexts()
        .catch(() => [])
    ).join(' || ')
  );
});

test('V12 smoke transactions', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV12(page, './market/history', { state: 'morning' });
  await shot(page, 'ch10-transactions', 10000);
  await page.getByRole('button', { name: 'Columns' }).click();
  await shot(page, 'ch10-columns-menu', 1000);
  await page.getByText('Margin %', { exact: true }).last().click();
  await page.waitForTimeout(500);
  if (
    !(await page
      .getByText('Margin %', { exact: true })
      .last()
      .isVisible()
      .catch(() => false))
  )
    await page.getByRole('button', { name: 'Columns' }).click();
  await page.getByText('Margin', { exact: true }).last().click();
  await page.keyboard.press('Escape');
  await shot(page, 'ch10-margins', 1500);
  const cell = page
    .getByRole('row')
    .filter({ hasText: 'Imperial Navy Multifrequency S' })
    .first()
    .locator('[title], span')
    .filter({ hasText: /^\+?[\d,]+$/ })
    .last();
  await cell.hover().catch(() => {});
  await shot(page, 'ch10-margin-hover', 1500);
  console.log('ROW', (await page.getByRole('row').nth(1).innerText()).replace(/\n+/g, ' | '));
  console.log(
    'TIP',
    (
      await page
        .getByRole('tooltip')
        .allInnerTexts()
        .catch(() => [])
    ).join(' || ')
  );
});

test('V12 smoke route safety', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await page.route(/esi\.evetech\.net\/.*universe\/system_kills/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
      body: JSON.stringify([{ system_id: 30002768, ship_kills: 4, pod_kills: 1, npc_kills: 0 }]),
    })
  );
  await page.route(/esi\.evetech\.net\/.*universe\/system_jumps/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
      body: JSON.stringify([
        { system_id: 30002768, ship_jumps: 212 },
        { system_id: 30000142, ship_jumps: 640 },
      ]),
    })
  );
  await page.route('https://zkillboard.com/api/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: '[]',
    })
  );
  await openV12(page, './market/hauling?spend=1000000000', {
    state: 'haul',
    settings: [MASTODON_CARGO],
  });
  await page.waitForTimeout(9000);
  await page.getByText('Imperial Navy Multifrequency M').first().click();
  await page.getByRole('link', { name: 'Route safety' }).first().click();
  await shot(page, 'ch03b-route', 9000);
  console.log(
    'ROUTE',
    page.url(),
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 1800)
  );
  await page
    .getByText(/Uedama/)
    .first()
    .scrollIntoViewIfNeeded()
    .catch(() => console.log('no uedama'));
  await shot(page, 'ch03b-uedama', 1500);
});

test('V12 smoke chase book', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV12(page, './market/orders', { state: 'morning' });
  await page.waitForTimeout(6000);
  await page.getByText(/^All \(8\)/).click();
  await page.getByText('Imperial Navy Ultraviolet S').first().click();
  const dlg = page.getByRole('dialog');
  console.log(
    'LINKS',
    (
      await dlg
        .getByRole('link')
        .evaluateAll((els) =>
          els.map((e) => `${(e.textContent ?? '').trim().slice(0, 40)}=>${e.getAttribute('href')}`)
        )
    ).join(' | ')
  );
  await dlg.getByRole('link').first().click();
  await page.waitForTimeout(3000);
  await page.goto('./market/browser?type=23077&hub=jita');
  await shot(page, 'ch07-book', 7000);
  console.log('BOOKURL', page.url());
  console.log(
    'BOOK',
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 1500)
  );
  await page.getByRole('button', { name: 'Columns' }).first().click();
  await shot(page, 'ch07-book-columns', 800);
  console.log(
    'BOOKCOLS',
    (
      await page
        .getByRole('menu')
        .innerText()
        .catch(() => 'nomenu')
    ).replace(/\n+/g, ' | ')
  );
  await page.getByText('Re-priced', { exact: true }).last().click();
  await page.keyboard.press('Escape');
  await shot(page, 'ch07-book-repriced', 3000);
  console.log(
    'BOOK2',
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 2500)
  );
});

test('V12 smoke work through', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openV12(page, './market/orders', { state: 'morning' });
  await page.waitForTimeout(6000);
  await seedUndercutSamples(page, orderIdOfName('Imperial Navy Gamma S'));
  await page.reload();
  await page.waitForTimeout(7000);
  await page.getByText(/^All \(8\)/).click();
  await page.getByRole('button', { name: /^Work through/ }).click();
  await shot(page, 'ch08-work-1', 3500);
  console.log('W1', (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 1200));
  for (let n = 2; n <= 2; n += 1) {
    const next = page.getByRole('button', { name: 'Next' });
    if (!(await next.isVisible().catch(() => false))) break;
    await next.click();
    await shot(page, `ch08-work-${n}`, 3500);
    console.log(
      `W${n}`,
      (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 900)
    );
  }
  await page
    .getByRole('button', { name: 'Open in EVE' })
    .click()
    .catch(() => console.log('no open in eve'));
  await shot(page, 'ch08-open-in-eve', 1500);
  console.log('POSTS', JSON.stringify(esiPosts));
  await page
    .getByRole('button', { name: /All 2 done/i })
    .click()
    .catch(() => console.log('no all done'));
  await shot(page, 'ch08-after', 2000);
  await page.clock.fastForward(21 * 60 * 1000);
  await page
    .getByRole('button', { name: 'Refresh' })
    .first()
    .click()
    .catch(() => console.log('no refresh'));
  await shot(page, 'ch08-refreshed', 6000);
  console.log(
    'AFTER',
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 1500)
  );
  await page
    .getByRole('row')
    .filter({ hasText: 'Imperial Navy Xray M' })
    .first()
    .click({ button: 'right' });
  await shot(page, 'ch08-context', 800);
  console.log(
    'CTX',
    (
      await page
        .getByRole('menu')
        .innerText()
        .catch(() => 'nomenu')
    ).replace(/\n+/g, ' | ')
  );
  await page
    .getByRole('menuitem', { name: /Copy new price/ })
    .click()
    .catch(() => console.log('no copy new price'));
  await shot(page, 'ch08-copied', 800);
  console.log('CLIP', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
});

const DBMF_M = 'Dark Blood Multifrequency M';
const idOf = (name: string) => {
  const id = orderIdOfName(name);
  return id;
};
void idOf;

test('V12 smoke alert set', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV12(page, './market/hauling', { state: 'morning' });
  await page.waitForTimeout(3000);
  await page.goto('./market/browser?hub=amarr');
  await page.getByPlaceholder(/search item/i).fill(DBMF_M);
  await page.waitForTimeout(2500);
  await shot(page, 'ch09-search', 500);
  await page.getByText(DBMF_M).first().click();
  await shot(page, 'ch09-item', 4000);
  console.log('ITEMURL', page.url());
  await page.getByRole('button', { name: 'Set price alert' }).first().click();
  await shot(page, 'ch09-form', 1500);
  await page.getByRole('combobox', { name: 'Direction' }).click();
  await shot(page, 'ch09-direction', 800);
  await page.getByRole('option', { name: 'At or below' }).click();
  await page.getByLabel('Target price (ISK)').fill('2350000');
  await shot(page, 'ch09-typed', 1200);
  console.log(
    'FORM',
    (
      await page
        .getByRole('dialog')
        .innerText()
        .catch(() => '')
    ).replace(/\n+/g, ' / ')
  );
  await page.getByRole('button', { name: 'Save' }).click();
  await shot(page, 'ch09-saved', 2500);
});

test('V12 smoke alert fired', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  const entry = { typeId: 21286, name: DBMF_M, targetPrice: 2_350_000, direction: 'below' };
  priceDrops.set(21286, 2_331_000);
  await openV12(page, './overview', {
    state: 'morning',
  });
  await page.waitForTimeout(3000);
  await page.evaluate(async (item) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['quickbars', 'settings'], 'readwrite');
      tx.objectStore('settings').put({
        key: 'notifications.pollerState.priceAlert',
        value: {
          90000021: { entries: [{ ...item, price: 2_380_000 }], nowMs: Date.now() - 600_000 },
        },
      });
      tx.objectStore('quickbars').put({
        id: '90000021',
        characterId: 90000021,
        items: [
          {
            typeId: item.typeId,
            name: item.name,
            targetPrice: item.targetPrice,
            targetDirection: item.direction,
          },
        ],
        updatedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, entry);
  await page.reload();
  await page.waitForTimeout(4000);
  await page.clock.runFor(6 * 60 * 1000);
  await shot(page, 'ch09b-overview', 8000);
  console.log(
    'DBG',
    JSON.stringify(
      await page.evaluate(async () => {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('neocom');
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        const get = (store: string, key?: string) =>
          new Promise((resolve) => {
            const r = key
              ? database.transaction(store).objectStore(store).get(key)
              : database.transaction(store).objectStore(store).getAll();
            r.onsuccess = () => resolve(r.result);
            r.onerror = () => resolve('err');
          });
        const out = {
          state: await get('settings', 'notifications.pollerState.priceAlert'),
          feed: await get('notificationFeed'),
          prefs: await get('settings', 'notifications.preferences'),
        };
        database.close();
        return out;
      })
    ).slice(0, 1500)
  );
  console.log(
    'OVER_STALE',
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 10)
  );
  await page.reload();
  await shot(page, 'ch09b-overview-after', 9000);
  console.log(
    'OVER',
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 1500)
  );
  await page
    .getByRole('button', { name: /^Alerts/ })
    .first()
    .click()
    .catch(() => console.log('no bell'));
  await shot(page, 'ch09b-feed', 1500);
  console.log(
    'FEED',
    (await page.locator('body').innerText()).replace(/\n+/g, ' / ').slice(0, 800)
  );
});
