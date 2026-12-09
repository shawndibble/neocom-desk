import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/navcolors-shots';
mkdirSync(OUT, { recursive: true });

const DESKTOP = { width: 1440, height: 960 };
const PHONE = { width: 390, height: 844 };

const NAV_COLORS = {
  '/skills': 'violet',
  '/industry': 'orange',
  '/market': 'teal',
  '/wallet': 'lime',
  '/assets': 'gold',
  '/mail': 'pink',
  '/travel': 'blue',
  '/mining': 'green',
};

const NOTES = {
  30000142: {
    text: 'Gate camp seen at 4-4 most evenings',
    updatedAt: Date.now() - 86_400_000,
    color: 'pink',
  },
  30002187: {
    text: 'Safe undock, quiet since reset',
    updatedAt: Date.now() - 86_400_000 * 3,
    color: 'teal',
  },
  30000144: { text: 'Buy minerals here', updatedAt: Date.now() - 86_400_000 * 9 },
  30001376: { text: 'Home', updatedAt: Date.now() - 86_400_000 * 12, color: 'gold' },
};

async function open(page: Page, path: string, size: { width: number; height: number }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.setViewportSize(size);
  await hideSandboxNoise(page);
  await openWorld(page, path, {
    warm: false,
    settings: [
      { key: 'sync.navColors', value: NAV_COLORS },
      { key: 'sync.systemNotes', value: NOTES },
    ],
  });
  await page.waitForTimeout(7000);
}

async function shot(page: Page, name: string, ms = 700) {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

test('rail desktop', async ({ page }) => {
  await open(page, './overview', DESKTOP);
  await shot(page, '01-rail-colored-desktop');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Customize' })
    .click();
  await shot(page, '02-rail-customize-desktop');
  await page.getByRole('button', { name: 'Color for Market' }).click();
  await shot(page, '03-rail-picker-desktop');
});

test('rail phone', async ({ page }) => {
  await open(page, './overview', PHONE);
  await shot(page, '04-tabbar-phone');
  await page.getByRole('button', { name: /^More/ }).last().click();
  await shot(page, '05-more-sheet-phone', 1000);
  await page.getByRole('button', { name: 'Hide or color pages' }).click();
  await shot(page, '06-more-customize-phone', 1000);
  await page.getByRole('button', { name: 'Color for Market' }).click();
  await shot(page, '07-more-picker-phone');
});

test('notes map desktop', async ({ page }) => {
  await open(page, './travel/map', DESKTOP);
  await page.getByPlaceholder(/find a system/i).click();
  await page.keyboard.type('Jita', { delay: 60 });
  await page.waitForTimeout(1000);
  await page.getByRole('option', { name: /^Jita/ }).first().click();
  await shot(page, '08-note-map-desktop', 3500);
  await page.getByRole('button', { name: 'Edit note' }).first().click();
  await shot(page, '09-note-editor-desktop', 1000);
});

test('notes map phone', async ({ page }) => {
  await open(page, './travel/map', PHONE);
  await shot(page, '10-note-map-phone', 3000);
});
