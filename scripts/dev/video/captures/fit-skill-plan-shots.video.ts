import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';
import { ARDEN, TOBIN } from '../world/cast';
import { putRows } from '../world/seed';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/fit-plan-shots';
mkdirSync(OUT, { recursive: true });

const FIT = [
  '[Gila, Plan test]',
  'Drone Damage Amplifier II',
  'Drone Damage Amplifier II',
  '',
  'Large Shield Extender II',
  'Large Shield Extender II',
  '',
  'Rapid Light Missile Launcher II, Scourge Fury Light Missile',
  '',
  '',
  'Hobgoblin II x5',
  'Hammerhead II x5',
].join('\n');

const plan = (
  id: string,
  name: string,
  entries: [number, number][],
  characterId: number = ARDEN.id
) => ({
  id,
  characterId,
  name,
  entries: entries.map(([skillTypeID, targetLevel]) => ({ skillTypeID, targetLevel })),
  remapCount: 0,
  updatedAt: Date.now(),
});

for (const [suffix, size] of [
  ['desktop', { width: 1440, height: 960 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`apply a Skill Plan (${suffix})`, async ({ page }) => {
    const shot = async (name: string) => {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${OUT}/${name}-${suffix}.png`, scale: 'css' });
    };
    await page.setViewportSize(size);
    await hideSandboxNoise(page);
    await openWorld(page, './ships/fittings', { warm: false });
    await putRows(page, 'skillPlans', [
      plan('drones', 'Drone V', [
        [3442, 5],
        [3436, 5],
        [33699, 5],
      ]),
      plan('gunnery', 'Gunnery support', [[3300, 5]]),
    ]);
    await page.getByRole('button', { name: 'Import', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Link or text').fill(FIT);
    await dialog
      .getByRole('button', { name: /^(Load|Open|Import)/ })
      .last()
      .click();
    if (suffix === 'mobile') await page.getByRole('tab', { name: 'Stats' }).click();
    const pilot = page.getByRole('button', { name: /^Pilot/ });
    await pilot.waitFor({ timeout: 90_000 });
    await page.waitForTimeout(4000);
    await shot('own');
    await pilot.click();
    await page.getByRole('combobox', { name: 'Skills' }).click();
    await page.getByRole('option', { name: /Drone V/ }).waitFor();
    await shot('menu');
    await page.getByRole('option', { name: /Drone V/ }).click();
    await page.getByRole('link', { name: 'Open plan' }).waitFor();
    await shot('applied');
    await page.getByRole('button', { name: 'Close' }).last().click();
    await shot('closed');
  });
}

for (const [suffix, size] of [
  ['desktop', { width: 1440, height: 960 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`a Skill Plan covering missing skills (${suffix})`, async ({ page }) => {
    await page.setViewportSize(size);
    await hideSandboxNoise(page);
    await openWorld(page, './ships/fittings', { active: 'tobin', warm: false });
    await putRows(page, 'skillPlans', [
      plan(
        'gila',
        'Fly the Gila',
        [
          [3334, 3],
          [3332, 3],
          [3436, 5],
        ],
        TOBIN.id
      ),
    ]);
    await page.getByRole('button', { name: 'Import', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Link or text').fill(FIT);
    await dialog
      .getByRole('button', { name: /^(Load|Open|Import)/ })
      .last()
      .click();
    if (suffix === 'mobile') await page.getByRole('tab', { name: 'Stats' }).click();
    const pilot = page.getByRole('button', { name: /^Pilot/ });
    await pilot.waitFor({ timeout: 90_000 });
    await page.waitForTimeout(4000);
    await pilot.click();
    await page.getByRole('combobox', { name: 'Skills' }).click();
    await page.getByRole('option', { name: /Fly the Gila/ }).click();
    await page.getByRole('link', { name: 'Open plan' }).waitFor();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/missing-${suffix}.png`, scale: 'css' });
  });
}
