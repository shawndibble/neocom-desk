import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(420_000);
test.use({
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7465-shots';
const SHIPS = process.env.HOLOGRAM_LOCAL;
if (!SHIPS) throw new Error('Set HOLOGRAM_LOCAL to a folder built by eve-ship-hologram');
mkdirSync(OUT, { recursive: true });

const FIT = ['[Retriever, Warp test]', '', '', '', 'Strip Miner I', 'Strip Miner I'].join('\n');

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

for (const [suffix, size] of [
  ['desktop', { width: 1440, height: 960 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`warp the Ring ship (${suffix})`, async ({ page }) => {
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
    await dialog.getByLabel('Link or text').fill(FIT);
    await dialog
      .getByRole('button', { name: /^(Load|Open|Import)/ })
      .last()
      .click();
    if (suffix === 'mobile') await page.getByRole('tab', { name: 'Ring' }).click();
    const warp = page.getByRole('button', { name: 'Warp pose' });
    await warp.waitFor({ timeout: 120_000 });
    await warp.scrollIntoViewIfNeeded();
    await shot('rest', 4000);
    await warp.click();
    await shot('entering', 1200);
    await shot('warp', 4000);
    await page.getByRole('button', { name: 'Expand the 3D ship' }).click();
    await page.getByRole('dialog', { name: 'Retriever' }).waitFor();
    await shot('expanded-warp', 3000);
    await page.getByRole('dialog').getByRole('button', { name: 'Warp pose' }).click();
    await shot('expanded-rest', 5000);
  });
}
