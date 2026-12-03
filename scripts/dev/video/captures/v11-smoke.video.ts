import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import {
  COMMUNITY_ID,
  P_ARDEN,
  P_JUNO,
  P_SELA,
  SALVAGE_TEXT,
  FLEET_TEXT,
} from '../scenes/v11-communities/data';
import { seedArdenMtuRequest, seedBrannPledge, seedCircle } from '../scenes/v11-communities/seed';
import {
  buybackContract,
  dropContractsCache,
  esiLog,
  openV11,
  seedArdenPlan,
} from '../scenes/v11-communities/world';

test.use({ baseURL: 'http://localhost:5191/' });
test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? '/mnt/project-files/deep-dive-video/captures/V11-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 3000) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png` });
};

test('V11 smoke', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200));
  });
  page.on('requestfailed', (r) =>
    console.log('REQFAIL', r.url().slice(0, 140), r.failure()?.errorText)
  );
  page.on('response', (r) => {
    if (r.status() >= 400 && /127\.0\.0\.1|localhost:(8080|9099|5001)/.test(r.url()))
      console.log('HTTP', r.status(), r.url().slice(0, 140));
  });
  await seedCircle();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, `./communities?community=${COMMUNITY_ID}`);
  await shot(page, 'ch01-circle', 8000);
  for (const tab of ['Fittings', 'Skill plans', 'Requests', 'Payouts', 'Members']) {
    await page.getByRole('tab', { name: new RegExp(`^${tab}`, 'i') }).click();
    await shot(page, `ch01-tab-${tab.toLowerCase().replace(' ', '-')}`, 2500);
  }
  await page.goto('./ships/fittings');
  await shot(page, 'ch02-fittings-library', 6000);
  await page.getByText('Circle Gila').first().click();
  await shot(page, 'ch02-fit-selected', 2500);
  await page.getByRole('button', { name: 'More actions for Circle Gila' }).click();
  await page.getByRole('menuitem', { name: 'Save a copy' }).click();
  await shot(page, 'ch02-fit-copy-saved', 2500);
  await page.getByText('Circle Gila copy').first().click();
  await page.waitForTimeout(1500);
  await shot(page, 'ch02-fit-editor', 6000);
  await page.getByRole('button', { name: 'More save options' }).click();
  await shot(page, 'ch02-fit-savemenu', 1200);
  await page.getByRole('menuitem', { name: 'Save to EVE' }).click();
  await shot(page, 'ch02-fit-saveeve-dialog', 2000);
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await shot(page, 'ch02-fit-saved-to-eve', 1500);
  console.log('ESI POSTS', JSON.stringify(esiLog.map((e) => e.path)));
});

test('V11 smoke ch03a', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await seedCircle();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, `./communities?community=${COMMUNITY_ID}&tab=plans`);
  await seedArdenPlan(page, `./communities?community=${COMMUNITY_ID}`);
  await page.getByRole('tab', { name: /^skill plans/i }).click();
  await shot(page, 'ch03a-plans-tab', 3000);
  await page.getByRole('button', { name: /my sharing/i }).click();
  await shot(page, 'ch03a-my-sharing', 2500);
  await page.getByRole('button', { name: /add skill plans/i }).click();
  await shot(page, 'ch03a-add-dialog', 2500);
  await page.getByRole('dialog').getByRole('button', { name: 'Share', exact: true }).click();
  await shot(page, 'ch03a-shared', 2500);
  await page
    .getByRole('button', { name: /close/i })
    .last()
    .click()
    .catch(() => undefined);
  await page.keyboard.press('Escape');
  await shot(page, 'ch03a-plans-everyone', 2500);
});

test('V11 smoke ch03b juno', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await seedCircle({ arden: { planShared: true } });
  await hideSandboxNoise(page);
  await openV11(page, P_JUNO, './skills/plans');
  await shot(page, 'ch03b-juno-plans', 6000);
  await page
    .getByRole('button')
    .filter({ has: page.locator('svg') })
    .nth(0)
    .waitFor();
  await page
    .locator('button:has-text("NEW PLAN") + button, button:has-text("New plan") + button')
    .first()
    .click();
  await shot(page, 'ch03b-newplan-menu', 1500);
  await page.getByRole('menuitem', { name: /community plan/i }).click();
  await shot(page, 'ch03b-community-dialog', 3500);
  await page.getByRole('button', { name: /copy to my plans/i }).click();
  await shot(page, 'ch03b-plan-copied', 4000);
});

test('V11 smoke ch04', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await seedCircle();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, `./communities?community=${COMMUNITY_ID}`);
  await shot(page, 'ch04-blueprints', 7000);
  console.log(
    'CONTROLS',
    (
      await page
        .locator('main button, main [role=radio], main [role=tab], main input')
        .evaluateAll((els) =>
          els.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40))
        )
    ).join(' | ')
  );
  await page.getByLabel('Show blueprints').click();
  await shot(page, 'ch04-filter-menu', 800);
  await page.getByRole('option', { name: /missing from me/i }).click();
  await shot(page, 'ch04-missing', 1500);
  await page.getByPlaceholder('Search blueprints').fill('Mobile Tractor Unit');
  await shot(page, 'ch04-mtu-row', 2000);
  await page
    .getByRole('img', { name: /shares the original/i })
    .first()
    .hover();
  await shot(page, 'ch04-bpo-tooltip', 1200);
  await page.getByLabel('Show blueprints').click();
  await page.getByRole('option', { name: /shared in the community/i }).click();
  await shot(page, 'ch04-mtu-table', 2000);
  await page
    .getByRole('button', { name: /More actions for Mobile Tractor Unit Blueprint/ })
    .click();
  await shot(page, 'ch04-row-menu', 1000);
  console.log('MENU', (await page.getByRole('menuitem').allInnerTexts()).join(' | '));
  await page.getByRole('menuitem', { name: /open in bpc sourcing/i }).click();
  await shot(page, 'ch04-sourcing', 9000);
  await page
    .getByRole('button', { name: /ask Brann Oakes to copy/i })
    .or(page.getByRole('link', { name: /ask Brann Oakes to copy/i }))
    .first()
    .click();
  await shot(page, 'ch04-request-dialog', 3000);
  console.log('DLG', (await page.getByRole('dialog').innerText()).replace(/\n+/g, ' / '));
  const notify = page.getByRole('dialog').getByLabel('In the app');
  if (!(await notify.isChecked())) await notify.check();
  await shot(page, 'ch04-request-notify', 1500);
  await page.getByRole('button', { name: 'Post request' }).click();
  await shot(page, 'ch04-posted', 4000);
  await page.goto(`./communities?community=${COMMUNITY_ID}`);
  await page.getByRole('tab', { name: /^requests/i }).click();
  await shot(page, 'ch04-board', 16000);
  await seedBrannPledge(false);
  await page.reload();
  await page.waitForTimeout(16000);
  await page.getByRole('button', { name: /alerts/i }).click();
  await shot(page, 'ch05-bell', 3000);
  await page.getByText('Brann Oakes Pledged on your Request').first().click({ force: true });
  await shot(page, 'ch05-request-panel', 4000);
  await page.getByText('Cold Harbor Circle').first().click();
  await page.getByRole('tab', { name: /^requests/i }).click();
  await shot(page, 'ch05-board-pledged', 2500);
  await page.getByText('Mobile Tractor Unit Blueprint').first().click();
  await shot(page, 'ch05-request-panel', 3500);
  console.log(
    'PANEL',
    (
      await page
        .getByRole('dialog')
        .innerText()
        .catch(() => 'nodialog')
    )
      .replace(/\n+/g, ' / ')
      .slice(0, 600)
  );
});

test('V11 smoke ch06', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await seedCircle();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, `./communities?community=${COMMUNITY_ID}`);
  await page.getByRole('tab', { name: /^requests/i }).click();
  await page.waitForTimeout(2500);
  await page.getByText('All salvage').first().click();
  await shot(page, 'ch06-buyback-panel', 3000);
  console.log(
    'PANEL',
    (
      await page
        .getByRole('dialog')
        .innerText()
        .catch(() => 'nodialog')
    )
      .replace(/\n+/g, ' / ')
      .slice(0, 900)
  );
  await page.getByRole('textbox', { name: /paste what you want to sell/i }).fill(SALVAGE_TEXT);
  await shot(page, 'ch06-pasted', 1500);
  await page.getByRole('button', { name: 'Get quote' }).click();
  await shot(page, 'ch06-quote', 5000);
  const total = Number((await page.getByText(/ISK$/).first().innerText()).replace(/[^0-9]/g, ''));
  console.log('QUOTETOTAL', total);
  page.on('request', (r) => {
    if (/contracts/.test(r.url())) console.log('REQ', r.url().slice(0, 140));
  });
  buybackContract.mode = 'outstanding';
  buybackContract.price = total;
  buybackContract.issuedAt = Date.now();
  await dropContractsCache(page);
  await page.goto(`./communities?community=${COMMUNITY_ID}&tab=requests`);
  await page.waitForTimeout(3000);
  await page.getByText('All salvage').first().click();
  await shot(page, 'ch06-quote-contract-outstanding', 6000);
  console.log(
    'QUOTE2',
    (await page.locator('aside, [role=dialog]').last().innerText())
      .replace(/\n+/g, ' / ')
      .slice(0, 700)
  );
});

test('V11 smoke ch07', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await seedCircle();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, `./communities?community=${COMMUNITY_ID}`);
  await page.getByRole('tab', { name: /^payouts/i }).click();
  await shot(page, 'ch07-payouts-empty', 3000);
  await page.getByRole('button', { name: /new payout/i }).click();
  await shot(page, 'ch07-new-payout', 2500);
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Name').fill('Saturday Guristas fleet');
  await dlg.getByLabel(/paste the fleet list/i).fill(FLEET_TEXT);
  await shot(page, 'ch07-fleet-pasted', 3500);
  await dlg.getByLabel(/paste the loot/i).fill(SALVAGE_TEXT);
  await dlg.getByLabel(/price % of market/i).fill('90');
  await dlg.getByRole('button', { name: 'Buy orders' }).click();
  await dlg.getByRole('button', { name: 'Equal' }).click();
  await dlg.getByLabel(/hold back/i).fill('10');
  await shot(page, 'ch07-form-filled', 5000);
  console.log('FORM', (await dlg.innerText()).replace(/\n+/g, ' / ').slice(0, 2500));
  await dlg.getByRole('button', { name: 'Create payout' }).click();
  await shot(page, 'ch07-created', 5000);
  console.log(
    'AFTER',
    (await page.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 1500)
  );
});

test('V11 smoke ch08', async ({ page, browser }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await seedCircle();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, `./communities?community=${COMMUNITY_ID}`);
  await page.getByRole('tab', { name: /^payouts/i }).click();
  await page.getByRole('button', { name: /new payout/i }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Name').fill('Saturday Guristas fleet');
  await dlg.getByLabel(/paste the fleet list/i).fill(FLEET_TEXT);
  await dlg.getByLabel(/paste the loot/i).fill(SALVAGE_TEXT);
  await dlg.getByLabel(/price % of market/i).fill('90');
  await dlg.getByLabel(/hold back/i).fill('10');
  await page.waitForTimeout(4000);
  await dlg.getByRole('button', { name: 'Create payout' }).click();
  await page.waitForTimeout(3000);

  const context = await browser.newContext({
    baseURL: 'http://localhost:5191/',
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1.5,
  });
  const sela = await context.newPage();
  sela.on('pageerror', (e) => console.log('SELA PAGEERROR', e.message));
  await hideSandboxNoise(sela);
  await openV11(sela, P_SELA, `./communities?community=${COMMUNITY_ID}`);
  await sela.getByRole('tab', { name: /^payouts/i }).click();
  await shot(sela, 'ch08-sela-payouts', 3500);
  await sela.getByText('Saturday Guristas fleet').first().click();
  await shot(sela, 'ch08-sela-payout-open', 3500);
  console.log(
    'SELA',
    (await sela.locator('aside, [role=dialog]').last().innerText()).replace(/\n+/g, ' / ')
  );
  await page.getByText('Saturday Guristas fleet').first().click();
  await shot(page, 'ch08-arden-payout-open', 3000);
  console.log(
    'ARDEN',
    (await page.locator('aside, [role=dialog]').last().innerText()).replace(/\n+/g, ' / ')
  );
  await context.close();
});

test('V11 smoke ch09', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await seedCircle();
  await seedArdenMtuRequest();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, `./communities?community=${COMMUNITY_ID}`);
  await page.getByRole('tab', { name: /^payouts/i }).click();
  await page.getByRole('button', { name: /new payout/i }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Name').fill('Saturday Guristas fleet');
  await dlg.getByLabel(/paste the fleet list/i).fill(FLEET_TEXT);
  await dlg.getByLabel(/paste the loot/i).fill(SALVAGE_TEXT);
  await dlg.getByLabel(/price % of market/i).fill('90');
  await dlg.getByLabel(/hold back/i).fill('10');
  await page.waitForTimeout(4000);
  await dlg.getByRole('button', { name: 'Create payout' }).click();
  await page.waitForTimeout(2500);
  await page.getByRole('tab', { name: /^requests/i }).click();
  await page.waitForTimeout(2000);
  await page.getByText('All salvage').first().click();
  await page.getByRole('textbox', { name: /paste what you want to sell/i }).fill(SALVAGE_TEXT);
  await page.getByRole('button', { name: 'Get quote' }).click();
  await page.waitForTimeout(4000);
  const total = Number((await page.getByText(/ISK$/).first().innerText()).replace(/[^0-9]/g, ''));
  buybackContract.mode = 'finished';
  buybackContract.price = total;
  buybackContract.issuedAt = Date.now() - 600_000;
  await seedBrannPledge(true);
  await dropContractsCache(page);
  await page.goto(`./communities?community=${COMMUNITY_ID}&tab=requests`);
  await page.waitForTimeout(3000);
  await page.getByText('All salvage').first().click();
  await shot(page, 'ch09-buyback-finished', 6000);
  console.log(
    'FIN',
    (await page.locator('aside, [role=dialog]').last().innerText())
      .replace(/\n+/g, ' / ')
      .slice(-500)
  );
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: /^payouts/i }).click();
  await page.getByText('Saturday Guristas fleet').first().click();
  await shot(page, 'ch09-payout-before', 2500);
  const boxes = page.locator('aside, [role=dialog]').last().getByRole('checkbox');
  const n = await boxes.count();
  for (let i = 0; i < n; i += 1) {
    await boxes.nth(i).click();
    await page.waitForTimeout(1200);
    if (i === 2) await shot(page, 'ch09-payout-mid', 500);
  }
  await shot(page, 'ch09-payout-allpaid', 3000);
  console.log(
    'PAID',
    (await page.locator('aside, [role=dialog]').last().innerText()).replace(/\n+/g, ' / ')
  );
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: /^requests/i }).click();
  await page.waitForTimeout(2000);
  await shot(page, 'ch09-board', 1500);
  await page.getByText('Mobile Tractor Unit Blueprint').first().click();
  await shot(page, 'ch09-mtu-delivered', 4000);
  console.log(
    'MTU',
    (await page.locator('aside, [role=dialog]').last().innerText()).replace(/\n+/g, ' / ')
  );
});
