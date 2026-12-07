import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openV10, TOBIN_ROUTE_SETTINGS } from '../scenes/v10-moving-house/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7191-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;

async function shot(page: Page, state: string, wait = 1500) {
  await page.waitForTimeout(wait);
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/${state}-${name}.png`, scale: 'css' });
  }
  await page.setViewportSize(SIZES.desktop);
  await page.waitForTimeout(500);
}

async function openMap(page: Page, query = '') {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openV10(page, `./travel/map${query}`, {
    active: 'tobin',
    settings: TOBIN_ROUTE_SETTINGS,
    warmAssets: false,
  });
  await page.waitForTimeout(6000);
}

async function pickSystem(page: Page, name: string) {
  await page.getByPlaceholder(/find a system/i).click();
  await page.keyboard.type(name, { delay: 60 });
  await page.waitForTimeout(1000);
  await page
    .getByRole('option', { name: new RegExp(`^${name}`) })
    .first()
    .click();
  await page.waitForTimeout(2500);
}

async function startRange(page: Page, name: string) {
  await pickSystem(page, name);
  await page
    .getByRole('button', { name: /more actions|more/i })
    .first()
    .click();
  await page.getByRole('menuitemcheckbox', { name: /Jump Drive Range from here/ }).click();
  await page.waitForTimeout(3500);
}

async function jumpTo(page: Page, name: string) {
  await pickSystem(page, name);
  await page.getByRole('button', { name: `Jump to ${name}` }).click();
  await page.waitForTimeout(3000);
}

test('t7191 chain', async ({ page }) => {
  await openMap(page);
  await startRange(page, 'Old Man Star');
  await shot(page, '01-range-from-old-man-star', 1000);
  await pickSystem(page, 'Villore');
  await page.mouse.click(632, 513, { button: 'right' });
  await shot(page, '04-jump-here-disabled-unlit', 800);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await jumpTo(page, 'Brarel');
  await jumpTo(page, 'Avaux');
  await page
    .getByRole('button', { name: 'Close' })
    .first()
    .click()
    .catch(() => undefined);
  await shot(page, '02-two-hops-2d', 1500);
  await shot(page, '03-plan-list', 300);
  console.log(
    'PLAN',
    (await page.getByRole('list', { name: 'Jump plan' }).innerText()).replace(/\n+/g, ' | ')
  );
  await page.getByRole('button', { name: '3D' }).click();
  await shot(page, '03b-chain-3d', 5000);
  await page.getByRole('button', { name: '2D' }).click();
  await page.waitForTimeout(1500);
  await page.getByRole('combobox', { name: 'Ship class' }).click();
  await page.getByRole('option', { name: /Carrier, dread/ }).click();
  await page.mouse.move(400, 300);
  await page.getByRole('button', { name: 'Send to Route Safety' }).hover({ force: true });
  await shot(page, '05-send-disabled-class', 800);
  await page.getByRole('combobox', { name: 'Ship class' }).click();
  await page.getByRole('option', { name: /Your Thanatos/ }).click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Send to Route Safety' }).click();
  await page.waitForTimeout(2500);
  await shot(page, '06a-map-after-send', 3000);
  await page.getByRole('link', { name: /Edit on Route/i }).click();
  await page.waitForTimeout(9000);
  await shot(page, '06-route-safety-after-send', 1500);
});
