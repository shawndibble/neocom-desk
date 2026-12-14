import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(420_000);
test.use({
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7467-shots';
const SHIPS = process.env.HOLOGRAM_LOCAL;
if (!SHIPS) throw new Error('Set HOLOGRAM_LOCAL to a folder built by eve-ship-hologram');
const SHIP = process.env.SHIP ?? 'Perseverance';
const VIEWS = (process.env.VIEWS ?? '').split(',').filter(Boolean);
mkdirSync(OUT, { recursive: true });

const FIT = [`[${SHIP}, Lamps]`, '', '', '', ''].join('\n');

const TYPES: Record<string, string> = {
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.hull': 'application/octet-stream',
};

const localHologram = async (page: Page) => {
  await page.route('https://data.neocomdesk.com/hologram-skins/v4/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/hologram-skins/v4/', '');
    try {
      await route.fulfill({
        body: readFileSync(join(SHIPS, path)),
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
  test(`light the ship (${suffix})`, async ({ page }) => {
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
    const expand = page.getByRole('button', { name: 'Expand the 3D ship' });
    await expand.waitFor({ timeout: 120_000 });
    await expand.scrollIntoViewIfNeeded();
    await shot('ring', 6000);
    await expand.click();
    const view = page.getByRole('dialog', { name: SHIP });
    await view.waitFor();
    await shot('expanded', 4000);
    const box = await view.locator('canvas').first().boundingBox();
    if (!box) throw new Error('no canvas');
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    let at = [0, 0];
    for (const step of VIEWS) {
      const [name = 'view', dx = '0', dy = '0', wheel] = step.split(':');
      const scale = box.width / 1440;
      const to = [Number(dx) * scale, Number(dy) * scale];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + to[0]! - at[0]!, y + to[1]! - at[1]!, { steps: 12 });
      await page.mouse.up();
      at = to;
      if (wheel) {
        await page.mouse.move(x, y);
        await page.mouse.wheel(0, Number(wheel));
      }
      await shot(name, 3000);
    }
  });
}
