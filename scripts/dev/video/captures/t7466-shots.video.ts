import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(420_000);
test.use({
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7466-shots';
const SHIPS = process.env.HOLOGRAM_LOCAL;
if (!SHIPS) throw new Error('Set HOLOGRAM_LOCAL to a folder built by eve-ship-hologram');
mkdirSync(OUT, { recursive: true });

const TYPES: Record<string, string> = {
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.hull': 'application/octet-stream',
};

const localHologram = async (page: Page) => {
  await page.route('https://data.neocomdesk.com/hologram-skins/v4/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/hologram-skins/v4/', '');
    const file = join(SHIPS, path);
    try {
      await route.fulfill({
        body: readFileSync(file),
        headers: {
          'content-type': TYPES[path.slice(path.lastIndexOf('.'))] ?? 'application/octet-stream',
          'access-control-allow-origin': '*',
        },
      });
    } catch {
      await route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } });
    }
  });
};

const eft = (ship: string, high: string[]) =>
  ['[' + ship + ', Turret test]', '', '', '', ...high].join('\n');
const SHIPS_TO_SHOOT = [
  ['megathron', 'Megathron', eft('Megathron', Array(7).fill('Neutron Blaster Cannon II'))],
  ['raven', 'Raven', eft('Raven', Array(6).fill('Cruise Missile Launcher II'))],
  [
    'rifter',
    'Rifter',
    eft('Rifter', ['200mm AutoCannon I', '200mm AutoCannon I', '200mm AutoCannon I']),
  ],
  ['megathron-bare', 'Megathron', eft('Megathron', [])],
  ['raven-bare', 'Raven', eft('Raven', [])],
  ['rifter-bare', 'Rifter', eft('Rifter', [])],
  ['hulk', 'Hulk', eft('Hulk', ['Modulated Strip Miner II', 'Modulated Strip Miner II'])],
  ['hulk-bare', 'Hulk', eft('Hulk', [])],
] as const;
const SHOWN = process.env.SHIPS_SHOWN?.split(',');

for (const [suffix, size] of [
  ['desktop', { width: 1440, height: 960 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  for (const [file, ship, eft] of SHIPS_TO_SHOOT.filter(([f]) => !SHOWN || SHOWN.includes(f))) {
    test(`turrets: ${file} (${suffix})`, async ({ page }) => {
      const shot = async (name: string, settle = 2500) => {
        await page.waitForTimeout(settle);
        await page.screenshot({
          path: `${OUT}/${name}-${suffix}.png`,
          scale: 'css',
          timeout: 60_000,
        });
      };
      await page.setViewportSize(size);
      await hideSandboxNoise(page);
      await openWorld(page, './ships/fittings', { warm: false, before: localHologram });
      await page.getByRole('button', { name: 'Import', exact: true }).first().click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Link or text').fill(eft);
      await dialog
        .getByRole('button', { name: /^(Load|Open|Import)/ })
        .last()
        .click();
      if (suffix === 'mobile') await page.getByRole('tab', { name: 'Ring' }).click();
      const expand = page.getByRole('button', { name: 'Expand the 3D ship' });
      await expand.waitFor({ timeout: 120_000 });
      await expand.scrollIntoViewIfNeeded();
      await shot(`${file}-ring`, 6000);
      await expand.click();
      const view = page.getByRole('dialog', { name: ship });
      await view.waitFor();
      await shot(`${file}-expanded`, 5000);
      const warp = view.getByRole('button', { name: 'Warp pose' });
      if (await warp.isVisible()) {
        await warp.click();
        await shot(`${file}-warp`, 4000);
        await warp.click();
      }
      const { width, height } = size;
      await page.mouse.move(width / 2, height / 2);
      await page.mouse.down();
      await page.mouse.move(width / 2 + width * 0.45, height / 2, { steps: 20 });
      await page.mouse.up();
      await page.mouse.wheel(0, -600);
      await shot(`${file}-turned`, 4000);
      if (await warp.isVisible()) {
        await warp.click();
        await shot(`${file}-turned-warp`, 4000);
      }
    });
  }
}
