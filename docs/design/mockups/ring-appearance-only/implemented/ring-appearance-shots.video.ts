import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hideSandboxNoise } from '../../../../../scripts/dev/video/kit/recorder';
import { openWorld } from '../../../../../scripts/dev/video/world/world';

test.setTimeout(420_000);
test.use({
  launchOptions: {
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  },
});
const OUT = process.env.VIDEO_OUT ?? 'test-results/appearance-only';
mkdirSync(OUT, { recursive: true });
const SHIPS = process.env.HOLOGRAM_LOCAL ?? '';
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

const MEGATHRON = [
  '[Megathron, Appearance test]',
  '',
  '',
  '',
  ...Array(7).fill('Neutron Blaster Cannon II'),
].join('\n');

for (const [suffix, size, touch] of [
  ['desktop', { width: 1440, height: 960 }, false],
  ['mobile', { width: 390, height: 844 }, true],
] as const) {
  test(`ring Appearance (${suffix})`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: size,
      hasTouch: touch,
      isMobile: touch,
      deviceScaleFactor: 1,
      colorScheme: 'dark',
    });
    const page: Page = await context.newPage();
    const shot = async (name: string, settle = 2500) => {
      await page.waitForTimeout(settle);
      const dismiss = page.getByRole('button', { name: 'Dismiss', exact: true });
      if (await dismiss.isVisible()) await dismiss.dispatchEvent('click');
      await page.mouse.move(2, 2);
      await page.screenshot({ path: `${OUT}/${name}-${suffix}.png`, scale: 'css', timeout: 60_000 });
    };
    await hideSandboxNoise(page);
    await openWorld(page, './ships/fittings', { warm: false, before: localHologram });
    await page.getByRole('button', { name: 'Import', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Link or text').fill(MEGATHRON);
    await dialog.getByRole('button', { name: /^(Load|Open|Import)/ }).last().click();
    if (touch) await page.getByRole('tab', { name: 'Ring' }).click();
    const appearance = page.getByRole('button', { name: 'Appearance', exact: true });
    await appearance.waitFor({ state: 'attached', timeout: 180_000 });
    await appearance.scrollIntoViewIfNeeded();
    if (!touch) {
      const box = await page.getByRole('button', { name: 'Expand the 3D ship' }).boundingBox();
      if (box) await page.mouse.move(box.x, box.y - 60);
    }
    await shot('ring-rest', 8000);
    await appearance.click();
    await page.getByRole('radiogroup', { name: 'SKIN' }).waitFor();
    await shot('ring-panel', 2000);
    await page.keyboard.press('Escape');
    await context.close();
  });
}
