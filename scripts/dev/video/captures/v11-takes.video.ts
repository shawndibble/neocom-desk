import { test, type Browser, type Page } from '@playwright/test';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import {
  COMMUNITY_ID,
  FLEET_TEXT,
  P_ARDEN,
  P_JUNO,
  P_SELA,
  SALVAGE_TEXT,
} from '../scenes/v11-communities/data';
import {
  seedArdenMtuRequest,
  seedBrannPledge,
  seedCircle,
  sharePlanAsArden,
} from '../scenes/v11-communities/seed';
import {
  buybackContract,
  dropContractsCache,
  esiLog,
  openV11,
  seedArdenPlan,
} from '../scenes/v11-communities/world';

test.use({ baseURL: 'http://localhost:5191/' });
test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? '/mnt/project-files/deep-dive-video/captures/V11';
const COMMUNITY = `./communities?community=${COMMUNITY_ID}`;

const take = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  await placePointer(page, 720, 520);
  const t = new Take(page, id, `${ROOT}/${id}`);
  await t.begin();
  await body(t).catch(async (e) => {
    await page.screenshot({ path: `/tmp/claude-0/smoke/fail-${id}.png` }).catch(() => undefined);
    throw e;
  });
  const r = await t.finish();
  console.log(
    'TAKE',
    id,
    r ? `${r.seconds.toFixed(1)}s ${r.frames} frames` : 'none',
    'cursorEnd',
    JSON.stringify(t['last'])
  );
};

const insert = (page: Page, text: string) => page.keyboard.insertText(text);

async function selectAllAndType(page: Page, t: Take, text: string, name: string) {
  await page.keyboard.press('Control+a');
  await t.type(text, name);
}

async function seatedPage(browser: Browser, pilot: typeof P_SELA | typeof P_JUNO, path: string) {
  const context = await browser.newContext({
    baseURL: 'http://localhost:5191/',
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1.5,
    colorScheme: 'dark',
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
  const page = await context.newPage();
  await hideSandboxNoise(page);
  await openV11(page, pilot, path);
  return { page, context };
}

async function createPayoutQuick(page: Page) {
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
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
}

async function quoteQuick(page: Page) {
  await page.getByRole('tab', { name: /^requests/i }).click();
  await page.waitForTimeout(2000);
  await page.getByText('All salvage').first().click();
  await page.getByRole('textbox', { name: /paste what you want to sell/i }).fill(SALVAGE_TEXT);
  await page.getByRole('button', { name: 'Get quote' }).click();
  await page.waitForTimeout(4000);
  const total = Number(
    (
      await page
        .getByText(/^[\d,]+ ISK$/)
        .first()
        .innerText()
    ).replace(/[^0-9]/g, '')
  );
  await page.keyboard.press('Escape');
  return total;
}

test('V11 ch01-circle', async ({ page }) => {
  await seedCircle();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, COMMUNITY);
  await page.waitForTimeout(9000);
  await take(page, 'ch01-circle', async (t) => {
    await t.glide(page.getByText('Cold Harbor Circle').first(), 'glide-header');
    t.mark('community-header', 'Cold Harbor Circle, Admin, five Member avatars');
    await t.hold(4500);
    await t.glide(page.getByText(/Arden Kessil, Brann Oakes/), 'glide-members');
    t.mark('five-members', 'avatars and names of the Members');
    await t.hold(4000);
    await t.glide(page.getByRole('tab', { name: /^blueprints/i }), 'glide-blueprints');
    t.mark('tab-blueprints', 'shared blueprint table');
    await t.hold(4000);
    for (const [name, label] of [
      ['fittings', 'Fittings'],
      ['skill plans', 'Skill plans'],
      ['requests', 'Requests'],
      ['payouts', 'Payouts'],
      ['members', 'Members'],
    ] as const) {
      await t.click(page.getByRole('tab', { name: new RegExp(`^${name}`, 'i') }), `click-${label}`);
      t.mark(`tab-${label.toLowerCase().replace(' ', '-')}`, `${label} tab`);
      await t.hold(name === 'members' ? 4500 : 3500);
    }
  });
});

test('V11 ch02-fit', async ({ page }) => {
  await seedCircle();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, './ships/fittings');
  await page.waitForTimeout(9000);
  await take(page, 'ch02-fit', async (t) => {
    await t.glide(page.getByText('Circle Gila').first(), 'glide-gila-row');
    t.mark('gila-in-library', 'Circle Gila, Sela Marrow · Cold Harbor Circle');
    await t.hold(4000);
    const icon = page.getByRole('img', { name: /cold harbor|shared|community/i }).first();
    const sourceTarget =
      (await icon.count()) > 0 ? icon : page.getByText(/Sela Marrow · Cold Harbor Circle/);
    await t.glide(sourceTarget, 'glide-source');
    t.mark('source-hover', 'source of the shared fitting');
    await t.hold(4500);
    await t.glide(page.getByText('You can fly this'), 'glide-can-fly');
    t.mark('can-fly-this', 'Skills: You can fly this, with Arden skills');
    await t.hold(4500);
    await t.click(page.getByRole('button', { name: /open fitting/i }), 'click-open-fitting');
    await page.waitForTimeout(3500);
    t.mark('editor-open', 'Circle Gila in the editor with Arden skills');
    await t.hold(5000);
    await t.glide(page.getByRole('button', { name: /mastery/i }).first(), 'glide-mastery');
    t.mark('skills-check', 'skills indicator');
    await t.hold(4500);
    await t.click(page.getByRole('button', { name: /more save options/i }), 'click-save-options');
    t.mark('save-menu', 'Save to My Fittings / Save to EVE');
    await t.hold(1500);
    await t.click(page.getByRole('menuitem', { name: /save to eve/i }), 'click-save-eve');
    t.mark('save-dialog', 'Save to EVE dialog');
    await t.hold(3500);
    await t.click(
      page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }),
      'click-save'
    );
    t.mark('saved', 'dialog closed, ESI POST answered 201');
    await t.hold(5000);
  });
  console.log('ESI', JSON.stringify(esiLog.map((e) => e.path)));
});

test('V11 ch03-plan-arden', async ({ page }) => {
  await seedCircle();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, COMMUNITY);
  await seedArdenPlan(page, COMMUNITY);
  await page.waitForTimeout(9000);
  await take(page, 'ch03-plan-arden', async (t) => {
    await t.click(page.getByRole('tab', { name: /^skill plans/i }), 'click-skill-plans');
    t.mark('skill-plans-tab', 'Community Skill plans, nothing shared yet');
    await t.hold(4000);
    await t.click(page.getByRole('button', { name: /my sharing/i }), 'click-my-sharing');
    t.mark('my-sharing', 'My sharing panel');
    await t.hold(3500);
    await t.click(page.getByRole('button', { name: /add skill plans/i }), 'click-add');
    t.mark('add-dialog', 'Into a Gila, 14 skills');
    await t.hold(4000);
    await t.click(
      page.getByRole('dialog').getByRole('button', { name: 'Share', exact: true }),
      'click-share'
    );
    t.mark('shared', 'Into a Gila shared');
    await t.hold(4000);
    await t.click(
      page.getByRole('dialog').getByRole('button', { name: /close/i }).first(),
      'close-dialog'
    );
    await t.hold(2000);
    await t.click(page.getByRole('button', { name: /^close/i }).first(), 'close-panel');
    await t.hold(3500);
    t.mark('plan-listed', 'Into a Gila listed under the Community plans');
  });
});

test('V11 ch03-plan-juno', async ({ browser }) => {
  await seedCircle();
  await sharePlanAsArden();
  const { page, context } = await seatedPage(browser, P_JUNO, './skills/plans');
  await page.waitForTimeout(9000);
  await take(page, 'ch03-plan-juno', async (t) => {
    t.mark('juno-plans', 'Juno Kade, no Skill Plans yet');
    await t.hold(3500);
    await t.glide(page.getByRole('button', { name: /^new plan$/i }), 'glide-new-plan');
    await t.hold(600);
    await t.click(page.locator('button:has-text("New plan") + button').first(), 'click-chevron');
    t.mark('new-plan-menu', 'New plan split button menu');
    await t.hold(2500);
    await t.click(page.getByRole('menuitem', { name: /community plan/i }), 'click-community-plan');
    t.mark('community-dialog', 'Into a Gila, Arden Kessil · Cold Harbor Circle');
    await t.hold(4500);
    await t.click(page.getByRole('button', { name: /copy to my plans/i }), 'click-copy');
    await page.waitForTimeout(2500);
    t.mark('plan-copied', 'her new plan Into a Gila opens');
    await t.hold(5000);
  });
  await context.close();
});

test('V11 ch04-blueprint', async ({ page }) => {
  await seedCircle();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, COMMUNITY);
  await page.waitForTimeout(9000);
  await take(page, 'ch04-blueprint', async (t) => {
    t.mark('blueprints-tab', 'Community blueprints');
    await t.hold(3500);
    await t.click(page.getByLabel('Show blueprints'), 'click-filter');
    await t.hold(1500);
    await t.click(page.getByRole('option', { name: /missing from me/i }), 'click-missing');
    t.mark(
      'missing-from-me',
      'Missing from me, one blueprint: Mobile Tractor Unit, BPO under Brann'
    );
    await t.hold(4500);
    await t.click(page.getByLabel('Show blueprints'), 'click-filter-2');
    await t.hold(1200);
    await t.click(page.getByRole('option', { name: /shared in the community/i }), 'click-shared');
    await t.hold(2000);
    await t.click(page.getByPlaceholder('Search blueprints'), 'click-search');
    await t.type('Mobile Tractor', 'type-search');
    t.mark('mtu-row', 'Mobile Tractor Unit Blueprint, Brann Oakes, Hykkota, Jumps 4, ME/TE 10/20');
    await t.hold(5000);
    await t.click(
      page.getByRole('button', { name: /More actions for Mobile Tractor Unit Blueprint/ }),
      'click-row-menu'
    );
    t.mark('row-menu', 'row menu');
    await t.hold(2500);
    await t.click(
      page.getByRole('menuitem', { name: /open in bpc sourcing/i }),
      'click-open-sourcing'
    );
    await page.waitForTimeout(4000);
    t.mark('bpc-sourcing', 'Community offer at 0 ISK, ask Brann Oakes to copy');
    await t.hold(5000);
    await t.click(
      page
        .getByRole('button', { name: /ask Brann Oakes to copy/i })
        .or(page.getByRole('link', { name: /ask Brann Oakes to copy/i }))
        .first(),
      'click-ask'
    );
    t.mark('request-dialog', 'New Request prefilled, one copy');
    await t.hold(4500);
    await t.glide(page.getByRole('dialog').getByLabel('In the app'), 'glide-in-app');
    t.mark('notify-in-app', 'Tell me when someone Pledges: In the app');
    await t.hold(3500);
    await t.click(page.getByRole('button', { name: 'Post request' }), 'click-post');
    t.mark('posted', 'Request posted');
    await t.hold(3500);
    await t.click(page.getByRole('link', { name: /^communities$/i }).first(), 'click-communities');
    await page.waitForTimeout(2500);
    await t.click(page.getByText('Cold Harbor Circle').first(), 'click-community');
    await page.waitForTimeout(2500);
    await t.click(page.getByRole('tab', { name: /^requests/i }), 'click-requests');
    t.mark('board-shows-request', 'Mobile Tractor Unit Blueprint on the board, Open');
    await t.hold(5000);
  });
});

test('V11 ch05-bell', async ({ page }) => {
  await seedCircle();
  await seedArdenMtuRequest();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, './');
  await page.waitForTimeout(16000);
  await seedBrannPledge(false);
  await page.reload();
  await page.waitForTimeout(17000);
  await take(page, 'ch05-bell', async (t) => {
    t.mark('overview-bell-lit', 'bell with a 1 badge');
    await t.hold(3000);
    await t.click(page.getByRole('button', { name: /alerts/i }).first(), 'click-bell');
    t.mark(
      'bell-open',
      'Brann Oakes Pledged on your Request for Mobile Tractor Unit Blueprint in Cold Harbor Circle'
    );
    await t.hold(4500);
    await t.click(
      page.getByText('Brann Oakes Pledged on your Request').filter({ visible: true }).first(),
      'click-alert'
    );
    await page.waitForTimeout(2500);
    t.mark('communities-list', 'Communities page');
    await t.hold(3000);
    await t.click(page.getByText('Cold Harbor Circle').first(), 'click-community');
    await page.waitForTimeout(2500);
    await t.click(page.getByRole('tab', { name: /^requests/i }), 'click-requests');
    await t.hold(3000);
    await t.click(page.getByText('Mobile Tractor Unit Blueprint').first(), 'click-request');
    t.mark('request-panel', 'Request panel, 0 delivered 1 pledged, Brann Oakes pledge');
    await t.hold(5000);
  });
});

test('V11 ch06-buyback', async ({ page }) => {
  await seedCircle();
  await seedArdenMtuRequest();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, `${COMMUNITY}&tab=requests`);
  await page.waitForTimeout(9000);
  await take(page, 'ch06-buyback', async (t) => {
    t.mark('requests-board', 'Requests board with the standing buyback');
    await t.hold(3500);
    await t.click(page.getByText('All salvage').first(), 'click-buyback');
    t.mark(
      'buyback-panel',
      '90% of Jita buy, Contracts to Brann Oakes, All salvage, Open until closed'
    );
    await t.hold(5000);
    await t.click(
      page.getByRole('textbox', { name: /paste what you want to sell/i }),
      'click-paste-box'
    );
    await insert(page, SALVAGE_TEXT);
    t.mark('salvage-pasted', 'salvage pasted');
    await t.hold(4000);
    await t.click(page.getByRole('button', { name: 'Get quote' }), 'click-quote');
    await page.waitForTimeout(2500);
    t.mark('quote', 'quote lines and total, Held until');
    await t.hold(4500);
    await t.glide(page.getByText(/Make an item exchange contract/), 'glide-contract-line');
    t.mark('contract-line', 'Make an item exchange contract to Brann Oakes for X ISK');
    await t.hold(5500);
  });
});

test('V11 ch06b-buyback-contract', async ({ page }) => {
  await seedCircle();
  await seedArdenMtuRequest();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, `${COMMUNITY}&tab=requests`);
  await page.waitForTimeout(6000);
  const total = await quoteQuick(page);
  buybackContract.mode = 'outstanding';
  buybackContract.price = total;
  buybackContract.issuedAt = Date.now();
  await dropContractsCache(page);
  await page.goto(`${COMMUNITY}&tab=requests`);
  await page.waitForTimeout(9000);
  await take(page, 'ch06b-buyback-contract', async (t) => {
    await t.click(page.getByText('All salvage').first(), 'click-buyback');
    await page.waitForTimeout(3000);
    t.mark('quote-held', 'held quote');
    await t.hold(3500);
    await t.glide(page.getByText(/outstanding/i).first(), 'glide-outstanding');
    t.mark('contract-outstanding', 'Contract Outstanding with price and Issued');
    await t.hold(5500);
  });
  console.log('QUOTE-TOTAL', total);
});

test('V11 ch07-payout', async ({ page }) => {
  await seedCircle();
  await seedArdenMtuRequest();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, COMMUNITY);
  await page.waitForTimeout(8000);
  await page.getByRole('tab', { name: /^payouts/i }).click();
  await page.waitForTimeout(2500);
  await take(page, 'ch07-payout', async (t) => {
    t.mark('payouts-tab', 'Payouts tab');
    await t.hold(3000);
    await t.click(page.getByRole('button', { name: /new payout/i }), 'click-new-payout');
    t.mark('payout-form', 'New payout form');
    await t.hold(2500);
    const dlg = page.getByRole('dialog');
    await t.click(dlg.getByLabel('Name'), 'click-name');
    await selectAllAndType(page, t, 'Saturday Guristas fleet', 'type-name');
    t.mark('name-typed', 'Saturday Guristas fleet');
    await t.hold(2000);
    await t.click(dlg.getByLabel(/paste the fleet list/i), 'click-fleet');
    await insert(page, FLEET_TEXT);
    t.mark('fleet-pasted', 'fleet list pasted');
    await t.hold(1500);
    t.mark('checking-pilots', 'Checking pilots...');
    await page.waitForTimeout(3000);
    await t.hold(3500);
    await t.click(dlg.getByLabel(/paste the loot/i), 'click-loot');
    await insert(page, SALVAGE_TEXT);
    t.mark('loot-pasted', 'salvage pasted');
    await t.hold(3500);
    await t.glide(dlg.getByLabel(/price at/i), 'glide-price-at');
    t.mark('price-at-jita', 'Price at Jita');
    await t.hold(2500);
    await t.click(dlg.getByLabel(/price % of market/i), 'click-percent');
    await selectAllAndType(page, t, '90', 'type-90');
    t.mark('percent-90', 'Price % of market 90');
    await t.hold(2500);
    await t.click(dlg.getByRole('button', { name: 'Buy orders' }), 'click-buy-orders');
    t.mark('buy-orders', 'Value at Buy orders');
    await page.waitForTimeout(2500);
    await t.hold(3500);
    t.mark('loot-value', 'Loot value');
    await t.click(dlg.getByRole('button', { name: 'Equal' }), 'click-equal');
    t.mark('split-equal', 'Split Equal');
    await t.hold(2500);
    await t.click(dlg.getByLabel(/hold back/i), 'click-hold-back');
    await selectAllAndType(page, t, '10', 'type-10');
    t.mark('hold-back-10', 'Hold back 10');
    await t.hold(2500);
    await t.glide(dlg.getByText('Each pilot gets'), 'glide-each');
    await dlg.getByText('Each pilot gets').scrollIntoViewIfNeeded();
    t.mark('each-pilot-gets', 'preview rows with Member pills, Vex without');
    await t.scrollBy(300, 'scroll-preview');
    await t.hold(5000);
    await t.click(dlg.getByRole('button', { name: 'Create payout' }), 'click-create');
    await page.waitForTimeout(2500);
    t.mark('payout-created', 'Saturday Guristas fleet row and detail');
    await t.hold(5000);
  });
});

test('V11 ch08-sela-arden', async ({ page, browser }) => {
  await seedCircle();
  await seedArdenMtuRequest();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, COMMUNITY);
  await page.waitForTimeout(6000);
  await createPayoutQuick(page);
  const { page: sela, context } = await seatedPage(browser, P_SELA, COMMUNITY);
  await sela.waitForTimeout(9000);
  await take(sela, 'ch08-sela', async (t) => {
    await t.click(sela.getByRole('tab', { name: /^payouts/i }), 'click-payouts');
    t.mark('sela-payouts', 'payout row, Boss: Arden Kessil');
    await t.hold(4000);
    await t.click(sela.getByText('Saturday Guristas fleet').first(), 'click-payout');
    t.mark('sela-share', 'only her share, Not paid yet');
    await t.hold(5500);
  });
  await context.close();
  await page.goto(COMMUNITY);
  await page.waitForTimeout(8000);
  await take(page, 'ch08-arden', async (t) => {
    await t.click(page.getByRole('tab', { name: /^payouts/i }), 'click-payouts');
    t.mark('arden-payouts', 'payout row, You');
    await t.hold(3500);
    await t.click(page.getByText('Saturday Guristas fleet').first(), 'click-payout');
    t.mark('arden-lines', 'all six lines, Vex without Member pill');
    await t.hold(6000);
  });
});

test('V11 ch09-morning', async ({ page }) => {
  await seedCircle();
  await seedArdenMtuRequest();
  await hideSandboxNoise(page);
  await openV11(page, P_ARDEN, COMMUNITY);
  await page.waitForTimeout(6000);
  await createPayoutQuick(page);
  const total = await quoteQuick(page);
  buybackContract.mode = 'finished';
  buybackContract.price = total;
  buybackContract.issuedAt = Date.now() - 600_000;
  await seedBrannPledge(true);
  await dropContractsCache(page);
  await page.goto(`${COMMUNITY}&tab=requests`);
  await page.waitForTimeout(9000);
  await take(page, 'ch09-morning', async (t) => {
    t.mark('requests-board', 'Requests board');
    await t.hold(3000);
    await t.click(page.getByText('All salvage').first(), 'click-buyback');
    await page.waitForTimeout(3000);
    t.mark('contract-finished', 'Contract Finished');
    await t.hold(5000);
    await t.key('Escape', 'close-panel');
    await t.hold(1500);
    await t.click(page.getByRole('tab', { name: /^payouts/i }), 'click-payouts');
    await t.click(page.getByText('Saturday Guristas fleet').first(), 'click-payout');
    t.mark('payout-open', 'payout, 0 of 6 paid');
    await t.hold(3500);
    const boxes = page.getByRole('dialog').or(page.locator('aside')).last().getByRole('checkbox');
    const n = await boxes.count();
    for (let i = 0; i < n; i += 1) {
      await t.click(boxes.nth(i), `tick-${i + 1}`, 900, 300);
      t.mark(`paid-${i + 1}`, `${i + 1} of ${n} paid`);
      await t.hold(1100);
    }
    await t.hold(3500);
    t.mark('all-paid-panel', '6 of 6 paid');
    await t.key('Escape', 'close-panel-2');
    await t.hold(3500);
    t.mark('all-paid-row', 'ALL PAID badge on the row');
    await t.click(page.getByRole('tab', { name: /^requests/i }), 'click-requests');
    await t.hold(3500);
    t.mark('mtu-delivered-row', 'Mobile Tractor Unit Blueprint, 1 delivered, Delivered');
    await t.click(page.getByText('Mobile Tractor Unit Blueprint').first(), 'click-mtu');
    t.mark('mtu-panel', 'Brann pledge delivered 1 of 1');
    await t.hold(5000);
  });
});
