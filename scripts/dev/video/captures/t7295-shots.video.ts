import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { CHARACTER_ID } from '../../../../e2e/support/fixtureData';
import { mockPlannerColonies } from '../../../../e2e/support/piColonies';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7295-shots';
mkdirSync(OUT, { recursive: true });

const INCOMPLETE_PLANET = 40000005;

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
};

async function openColonies(page: Page) {
  await hideSandboxNoise(page);
  await openWorld(page, './planetary-industry/colonies', {
    warm: false,
    before: async (p) => {
      await mockPlannerColonies(p);
      await p.route(
        `https://esi.evetech.net/characters/${CHARACTER_ID}/planets/${INCOMPLETE_PLANET}**`,
        (route) =>
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ pins: [], links: [], routes: [] }),
          })
      );
    },
  });
  await expect(page.locator('[data-colony-status]')).toHaveCount(4, { timeout: 60_000 });
  await page.waitForTimeout(4000);
}

async function openMenu(page: Page, planet: RegExp) {
  const gotIt = page.getByRole('button', { name: 'Got it' });
  if (await gotIt.isVisible().catch(() => false)) await gotIt.click();
  const row = page.locator('[data-colony-status]').filter({ has: page.getByText(planet) });
  await row.getByRole('button', { name: /^More actions/ }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.waitForTimeout(400);
}

for (const [size, viewport] of Object.entries(SIZES)) {
  test(`colony template, ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openColonies(page);
    const shot = (name: string) =>
      page.screenshot({ path: `${OUT}/${name}-${size}.png`, scale: 'css' });

    await openMenu(page, /^Jita I$/);
    await shot('menu');
    await page.getByRole('menuitem', { name: 'Copy template' }).click();
    await expect(page.getByText('Template copied').first()).toBeVisible();
    await page.waitForTimeout(400);
    await shot('copied');

    const download = page.waitForEvent('download');
    await openMenu(page, /^Jita I$/);
    await page.getByRole('menuitem', { name: 'Download template' }).click();
    const file = await download;
    await file.saveAs(`${OUT}/${file.suggestedFilename()}`);

    await expect(page.getByText('Template copied')).toHaveCount(0, { timeout: 20_000 });
    await openMenu(page, /^Tanoo II$/);
    await expect(page.getByRole('menuitem', { name: 'Copy template' })).toHaveCount(0);
    await shot('incomplete');
  });
}
