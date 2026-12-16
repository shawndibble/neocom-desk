import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7499-shots';
mkdirSync(OUT, { recursive: true });

const FIT = [
  '[Gila, Cargo fit]',
  'Drone Damage Amplifier II',
  '',
  'Large Shield Extender II',
  '',
  'Rapid Light Missile Launcher II, Scourge Fury Light Missile',
  '',
  '',
  'Hobgoblin II x5',
  '',
  'Large Shield Extender II x2',
].join('\n');

async function openFit(page: Page, mobile: boolean) {
  await page.getByRole('button', { name: 'Import', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Link or text').fill(FIT);
  await dialog
    .getByRole('button', { name: /^(Load|Open|Import)/ })
    .last()
    .click();
  if (mobile) {
    await page.getByRole('tab', { name: 'Stats' }).click();
    await page.getByRole('button', { name: /^Pilot/ }).waitFor({ timeout: 90_000 });
    await page.getByRole('tab', { name: 'Ring' }).click();
  } else {
    await page.getByRole('button', { name: /^Pilot/ }).waitFor({ timeout: 90_000 });
  }
  await page.waitForTimeout(4000);
}

for (const [suffix, size] of [
  ['desktop', { width: 1440, height: 960 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`cargo menu (${suffix})`, async ({ page }) => {
    const shot = async (name: string) => {
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${OUT}/${name}-${suffix}.png`, scale: 'css' });
    };
    await page.setViewportSize(size);
    await hideSandboxNoise(page);
    await openWorld(page, './ships/fittings', { warm: false });
    await openFit(page, suffix === 'mobile');
    await page
      .getByRole('button', { name: /Large Shield Extender II/ })
      .filter({ hasText: /2/ })
      .first()
      .click();
    await shot('ring-menu');
    await page.keyboard.press('Escape');
    await page
      .getByRole(suffix === 'mobile' ? 'tab' : 'button', { name: 'List', exact: true })
      .click();
    await page
      .getByRole('button', { name: /More actions for Large Shield Extender II/ })
      .last()
      .click();
    await shot('list-menu');
    await page.getByRole('menuitem', { name: 'Fit into' }).hover();
    await shot('list-fit-into');
  });
}
