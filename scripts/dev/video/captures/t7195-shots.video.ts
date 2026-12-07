import { test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openRatting, setBounties, type ShotWidget } from '../scenes/t7195-ratting/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7195-shots';
mkdirSync(OUT, { recursive: true });

const DESKTOP = { width: 1440, height: 960 };
const PHONE = { width: 390, height: 844 };
const SIZES = ['S', 'M', 'L', 'F'] as const;
const VIEWS = ['number', 'chart', 'table'] as const;

const widgetsOf = (view: ShotWidget['view'], range?: ShotWidget['range']): ShotWidget[] =>
  SIZES.map((size) => ({ size, view, range }));

const cards = (page: Page) => page.getByRole('region', { name: 'Ratting' });

async function settle(page: Page, ms = 4000) {
  await page.waitForTimeout(ms);
}

async function snap(target: Locator, file: string) {
  await target.scrollIntoViewIfNeeded();
  await target.page().waitForTimeout(400);
  await target.screenshot({ path: `${OUT}/${file}.png`, scale: 'css' });
}

async function open(page: Page, widgets: ShotWidget[]) {
  await page.setViewportSize(DESKTOP);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openRatting(page, './overview', widgets);
  await settle(page);
}

for (const view of VIEWS) {
  test(`ratting ${view} at every size`, async ({ page }) => {
    await open(page, widgetsOf(view, 30));
    for (const [index, size] of SIZES.entries()) {
      await snap(cards(page).nth(index), `${view}-${size}-desktop`);
    }
    await page.setViewportSize(PHONE);
    await settle(page, 1500);
    await snap(cards(page).nth(1), `${view}-mobile`);
  });
}

test('ratting chart tooltip', async ({ page }) => {
  await open(page, [{ size: 'L', view: 'chart', range: 30 }]);
  const card = cards(page).first();
  const plot = (await card.locator('.touch-pan-y').first().boundingBox())!;
  await page.mouse.move(plot.x + plot.width * 0.3, plot.y + plot.height * 0.5);
  await page.mouse.move(plot.x + plot.width * 0.52, plot.y + plot.height * 0.6, { steps: 4 });
  await page.waitForTimeout(800);
  const box = (await card.boundingBox())!;
  await page.screenshot({
    path: `${OUT}/chart-tooltip-L-desktop.png`,
    clip: {
      x: Math.max(0, box.x - 8),
      y: Math.max(0, box.y - 170),
      width: box.width + 16,
      height: box.height + 180,
    },
    scale: 'css',
  });
});

test('ratting empty state', async ({ page }) => {
  setBounties(false);
  await open(page, [{ size: 'M', view: 'number', range: 30 }]);
  await snap(cards(page).first(), 'empty-M-desktop');
  await page.setViewportSize(PHONE);
  await settle(page, 1500);
  await snap(cards(page).first(), 'empty-mobile');
  setBounties(true);
});

test('ratting partial coverage', async ({ page }) => {
  await open(page, [
    { size: 'M', view: 'number', range: 90 },
    { size: 'L', view: 'chart', range: 90 },
  ]);
  await snap(cards(page).nth(0), 'partial-M-desktop');
  await snap(cards(page).nth(1), 'partial-L-desktop');
  await page.setViewportSize(PHONE);
  await settle(page, 1500);
  await snap(cards(page).nth(0), 'partial-mobile');
});

test('ratting columns picker', async ({ page }) => {
  await open(page, [{ size: 'L', view: 'table', range: 30 }]);
  const card = cards(page).first();
  await card
    .getByRole('button', { name: /more|options|settings|⋯/i })
    .first()
    .click();
  await page.getByRole('menuitem', { name: 'Columns' }).hover();
  await page.getByRole('menuitem', { name: 'Columns' }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/columns-menu-desktop.png`, scale: 'css' });
});

test('ratting in the gallery', async ({ page }) => {
  await open(page, [{ size: 'M', view: 'number', range: 30 }]);
  await page.getByRole('button', { name: 'Customize', exact: true }).last().click();
  await page.waitForTimeout(800);
  await page
    .getByRole('button', { name: /add widget/i })
    .first()
    .click();
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /not on your board/i }).click();
  await page
    .getByPlaceholder(/search/i)
    .first()
    .fill('Ratting');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT}/gallery-desktop.png`, scale: 'css' });
  await page.setViewportSize(PHONE);
  await page.waitForTimeout(1200);
  await page
    .getByPlaceholder(/search/i)
    .first()
    .fill('Ratting');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${OUT}/gallery-mobile.png`, scale: 'css' });
});
