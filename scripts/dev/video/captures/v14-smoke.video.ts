import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { esiLog, openV14 } from '../scenes/v14-second-agent/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/v14-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 2500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};
const watch = (page: Page) => {
  page.on('requestfailed', (r) => {
    if (!/images.evetech|ERR_TUNNEL/.test(r.url() + (r.failure()?.errorText ?? '')))
      console.log('REQFAIL', r.url().slice(0, 140), r.failure()?.errorText);
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !/images.evetech/.test(r.url()))
      console.log('HTTP', r.status(), r.url().slice(0, 160));
  });
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/ERR_TUNNEL|404/.test(m.text()))
      console.log('CONSOLE', m.text().slice(0, 200));
  });
};
const wheel = async (page: Page, notches: number, dy: number) => {
  for (let i = 0; i < notches; i += 1) {
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(250);
  }
};

test('V14 smoke ch02 map', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/pilot', { warm: true, warmAssets: true });
  await shot(page, 'ch02-00-pilot-tab', 3000);
  await page.getByRole('tab', { name: /^map/i }).click();
  await shot(page, 'ch02-01-map-open', 6000);
  await page.mouse.move(800, 450);
  await wheel(page, 16, 400);
  await shot(page, 'ch02-02-new-eden', 2500);
  await page.getByRole('button', { name: 'Go to my location' }).click();
  await shot(page, 'ch02-03-my-location', 3500);
  await page
    .getByRole('button', { name: /^close/i })
    .first()
    .click()
    .catch(() => undefined);
  await page.getByLabel('Color by').click();
  await shot(page, 'ch02-04-colorby-menu', 800);
  await page.getByRole('option', { name: 'Security' }).click();
  await shot(page, 'ch02-05-color-security', 2500);
  await page.getByLabel('Color by').click();
  await page.getByRole('option', { name: 'Ship and pod kills' }).click();
  await shot(page, 'ch02-07-color-kills', 3000);
  await page.mouse.move(344, 737);
  await shot(page, 'ch02-07b-hover-efa', 900);
  await page.mouse.move(700, 300);
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await shot(page, 'ch02-08-view-3d', 4000);
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await shot(page, 'ch02-09-view-2d', 4000);
});

test('V14 smoke ch03 nearest and ch04 hostni', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map', { warm: true, warmAssets: true });
  await shot(page, 'ch03-00-map', 6000);
  await page.getByRole('button', { name: 'Find nearest' }).click();
  await shot(page, 'ch03-01-nearest-open', 3000);
  await page.getByLabel('What to find').click();
  await shot(page, 'ch03-02-kind-menu', 800);
  await page.getByRole('option', { name: 'Mission agent' }).click();
  await shot(page, 'ch03-03-kind-agent', 3000);
  await page.getByLabel('Division').click();
  await shot(page, 'ch03-04-division-menu', 800);
  await page.getByRole('option', { name: 'Security' }).click();
  await page.getByLabel('Level', { exact: true }).click();
  await shot(page, 'ch03-05-level-menu', 800);
  await page.getByRole('option', { name: 'Level 4' }).click();
  await shot(page, 'ch03-06-results', 3000);
  await page.getByRole('list', { name: 'Nearest' }).getByRole('button').nth(0).hover();
  await shot(page, 'ch03-07-hover-here', 600);
  await page.getByRole('list', { name: 'Nearest' }).getByRole('button').nth(1).hover();
  await shot(page, 'ch03-08-hover-hostni', 600);
  await page.getByRole('list', { name: 'Nearest' }).getByRole('button').nth(3).hover();
  await shot(page, 'ch03-09-hover-needs', 600);
  console.log(
    'NEAREST ROWS',
    JSON.stringify(
      await page.getByRole('list', { name: 'Nearest' }).getByRole('button').allInnerTexts()
    )
  );
  console.log('FROM LINE', await page.getByText(/counted with your Travel Settings/).innerText());
  await page.getByRole('list', { name: 'Nearest' }).getByRole('button').nth(1).click();
  await shot(page, 'ch04-01-hostni-flown', 5000);
});

test('V14 smoke ch04 panel and ch05 why', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map?system=30001690', { warm: true, warmAssets: true });
  await shot(page, 'ch04-02-hostni-panel', 6000);
  await page.getByRole('button', { name: /^stations/i }).click();
  await shot(page, 'ch04-03-stations-open', 1500);
  await page
    .getByRole('button', { name: /clone bay/i })
    .first()
    .click();
  await shot(page, 'ch04-04-chip-clone', 1200);
  await page
    .getByRole('button', { name: /clone bay/i })
    .first()
    .click();
  await page
    .getByRole('button', { name: /^repair/i })
    .first()
    .click();
  await shot(page, 'ch04-05-chip-repair', 1200);
  await page
    .getByRole('button', { name: /^repair/i })
    .first()
    .click();
  await page.getByText('Hostni 7 - Moon 11 - Theology Council Tribunal', { exact: true }).click();
  await shot(page, 'ch05-01-placeinfo', 3500);
  await page.getByRole('link', { name: 'Theology Council', exact: true }).click();
  await shot(page, 'ch05-02-corp-modal', 3500);
  await page.mouse.move(700, 500);
  for (let i = 0; i < 12; i += 1) {
    await page.mouse.wheel(0, 150);
    await page.waitForTimeout(200);
  }
  await shot(page, 'ch05-03-corp-modal-scrolled', 1000);
  await page.mouse.move(700, 500);
  for (let i = 0; i < 30; i += 1) {
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(60);
  }
  await page.getByText('L4', { exact: true }).first().hover();
  await shot(page, 'ch05-04-pips-hover-l4', 1200);
  for (let i = 0; i < 20; i += 1) {
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(100);
  }
  await shot(page, 'ch06-01-corp-modal-bottom', 1000);
  await page.getByRole('link', { name: 'Kohaskhach Rales' }).first().click();
  await shot(page, 'ch06-02-agent-modal', 3500);
  await page.getByRole('button', { name: /^back/i }).click();
  await shot(page, 'ch06-03-back-to-corp', 3000);
});

test('V14 smoke ch07 route', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map?system=30001690', { warm: true, warmAssets: true });
  await shot(page, 'ch07-00-hostni-selected', 5000);
  await page.getByRole('button', { name: 'Add Hostni as a stop' }).click();
  await shot(page, 'ch07-01-add-stop-hostni', 4000);
  await page
    .getByRole('link', { name: /edit on route/i })
    .click()
    .catch(async () => {
      await page.getByRole('button', { name: /edit on route/i }).click();
    });
  await shot(page, 'ch07-02-route-safety', 6000);
  console.log('ROUTE URL', page.url());
  await page.getByRole('tab', { name: /^map/i }).click();
  await shot(page, 'ch07-03-back-map', 4000);
  await page.getByPlaceholder(/find a system/i).fill('Amarr');
  await shot(page, 'ch07-04-search-amarr', 1500);
  await page
    .getByRole('option', { name: /^Amarr/ })
    .first()
    .click();
  await shot(page, 'ch07-05-amarr-selected', 4000);
  await page.getByRole('button', { name: 'Add Amarr as a stop' }).click();
  await shot(page, 'ch07-06-two-legs', 4500);
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await shot(page, 'ch07-07-fit', 3500);
});

test('V14 smoke ch08 undock', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map?from=30003863&stops=30001690,30002187', {
    phase: 'later',
    warm: true,
    warmAssets: true,
  });
  await shot(page, 'ch08-00-map-later', 6000);
  await page.getByPlaceholder(/find a system/i).fill('Hostni');
  await page
    .getByRole('option', { name: /^Hostni/ })
    .first()
    .click();
  await shot(page, 'ch08-01-hostni-selected', 3500);
  await page.getByRole('button', { name: /set destination in game: hostni/i }).click();
  await shot(page, 'ch08-02-waypoint', 2500);
  console.log('ESI LOG', JSON.stringify(esiLog));
  await page
    .getByRole('button', { name: /^close/i })
    .first()
    .click()
    .catch(() => undefined);
  await page.getByLabel('Follow').click();
  await shot(page, 'ch08-03-follow-menu', 800);
  await page.getByRole('option', { name: 'Arden Kessil' }).click();
  await shot(page, 'ch08-04-follow-on', 7000);
  console.log('STRIP', await page.getByRole('status').allInnerTexts());
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await shot(page, 'ch08-05-fit-characters', 4000);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await shot(page, 'ch08-06-zoom-in', 2500);
  await page
    .getByRole('button', { name: /resume following/i })
    .click()
    .catch(() => undefined);
  await shot(page, 'ch08-07-resumed', 5000);
});

test('V14 smoke ch09 close and route ship', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV14(page, './travel/map?stops=30001690,30002187&system=30001690', {
    warm: true,
    warmAssets: true,
  });
  await shot(page, 'ch09-01-close', 6000);
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await shot(page, 'ch09-02-close-fit', 4000);
  await page.goto('./travel/route?stops=30001690');
  await shot(page, 'ch07-08-route-safety-again', 5000);
  await page.mouse.move(1250, 600);
  for (let i = 0; i < 10; i += 1) {
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(150);
  }
  await shot(page, 'ch07-09-route-ship', 1500);
  await page.getByText(/kihtaled → mimime/i).click();
  await shot(page, 'ch07-10-quiet-expanded', 2000);
  await page.getByRole('button', { name: /more route options/i }).click();
  await page.mouse.move(1250, 600);
  for (let i = 0; i < 10; i += 1) {
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(150);
  }
  await shot(page, 'ch07-11-more-route-options', 1500);
  await page.getByText('≈', { exact: true }).first().hover();
  await shot(page, 'ch07-12-trip-time-hint', 1200);
});
