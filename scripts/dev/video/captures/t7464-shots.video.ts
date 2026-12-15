import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(420_000);
test.use({
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7464-shots';
mkdirSync(OUT, { recursive: true });

const FIT = [
  '[Gila, Expand test]',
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
].join('\n');

const realHologram = async (page: Page) => {
  await page.route('https://data.neocomdesk.com/hologram-skins/**', async (route) => {
    const response = await route.fetch({ headers: {} });
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'access-control-allow-origin': '*' },
    });
  });
};

for (const [suffix, size] of [
  ['desktop', { width: 1440, height: 960 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`expand the Ring ship (${suffix})`, async ({ page }) => {
    const shot = async (name: string) => {
      await page.waitForTimeout(2500);
      await page.screenshot({
        path: `${OUT}/${name}-${suffix}.png`,
        scale: 'css',
        timeout: 60_000,
      });
    };
    await page.setViewportSize(size);
    await hideSandboxNoise(page);
    await openWorld(page, './ships/fittings', { warm: false, before: realHologram });
    await page.getByRole('button', { name: 'Import', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Link or text').fill(FIT);
    await dialog
      .getByRole('button', { name: /^(Load|Open|Import)/ })
      .last()
      .click();
    if (suffix === 'mobile') await page.getByRole('tab', { name: 'Ring' }).click();
    const expand = page.getByRole('button', { name: 'Expand the 3D ship' });
    await expand.waitFor({ timeout: 120_000 });
    await expand.scrollIntoViewIfNeeded();
    await page.waitForTimeout(3000);
    await shot('ring');
    await expand.click();
    await page.getByRole('dialog', { name: 'Gila' }).waitFor();
    await page.waitForTimeout(3000);
    await shot('expanded');
    await page.keyboard.press('Escape');
    await expand.waitFor();
    await shot('closed');
  });
}
