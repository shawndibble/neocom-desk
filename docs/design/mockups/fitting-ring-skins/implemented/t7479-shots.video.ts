import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(420_000);
test.use({
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7479-shots';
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
  '[Megathron, SKIN test]',
  '',
  '',
  '',
  ...Array(7).fill('Neutron Blaster Cannon II'),
].join('\n');
const PATTERNED = 'Abyssal Firestorm';
const RIFTER = ['[Rifter, SKIN test]', '', '', '', ...Array(3).fill('200mm AutoCannon I')].join(
  '\n'
);

for (const [suffix, size, touch] of [
  ['desktop', { width: 1440, height: 960 }, false],
  ['mobile', { width: 390, height: 844 }, true],
] as const) {
  test.describe(suffix, () => {
    test.use({ viewport: size, hasTouch: touch, isMobile: touch });

    const open = async (page: Page, eft: string) => {
      const dismissBanner = async () => {
        const dismiss = page.getByRole('button', { name: 'Dismiss', exact: true });
        if (await dismiss.isVisible()) {
          await dismiss.dispatchEvent('click');
          await page.waitForTimeout(500);
        }
      };
      const shot = async (name: string, settle = 2500, hover?: { x: number; y: number }) => {
        await page.waitForTimeout(settle);
        await dismissBanner();
        await page.mouse.move(hover?.x ?? 2, hover?.y ?? 2);
        if (hover) await page.waitForTimeout(400);
        await page.screenshot({
          path: `${OUT}/${name}-${suffix}.png`,
          scale: 'css',
          timeout: 60_000,
        });
      };
      await hideSandboxNoise(page);
      await openWorld(page, './ships/fittings', { warm: false, before: localHologram });
      await page.getByRole('button', { name: 'Import', exact: true }).first().click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Link or text').fill(eft);
      await dialog
        .getByRole('button', { name: /^(Load|Open|Import)/ })
        .last()
        .click();
      if (touch) await page.getByRole('tab', { name: 'Ring' }).click();
      const expand = page.getByRole('button', { name: 'Expand the 3D ship' });
      const skin = page.getByRole('button', { name: 'SKIN', exact: true });
      await skin.waitFor({ state: 'attached', timeout: 120_000 });
      await expand.scrollIntoViewIfNeeded();
      const list = page.getByRole('radiogroup', { name: 'SKIN' });
      return { shot, expand, skin, list };
    };

    test(`SKIN picker (${suffix})`, async ({ page }) => {
      const { shot, expand, skin, list } = await open(page, MEGATHRON);
      await shot('ring-rest', 6000);
      const box = await expand.boundingBox();
      if (!touch && box) await shot('ring-hover', 800, { x: box.x, y: box.y - 80 });
      await skin.click();
      await list.waitFor();
      await shot('ring-panel', 1500);
      await list.getByRole('radio', { name: PATTERNED }).click();
      await shot('ring-patterned', 6000);
      await expand.click();
      const view = page.getByRole('dialog', { name: 'Megathron' });
      await view.waitFor();
      await expect(list).toBeHidden();
      await view.getByRole('button', { name: 'SKIN', exact: true }).click();
      await list.waitFor();
      await shot('expanded-panel', 4000);
      await view.getByRole('button', { name: 'Close' }).first().click({ trial: true });
      await page.keyboard.press('Escape');
      await expect(list).toBeHidden();
      await expect(view).toBeVisible();
    });

    test(`SKIN, warp and expand together (${suffix})`, async ({ page }) => {
      const { shot, expand } = await open(page, RIFTER);
      await page.getByRole('button', { name: 'Warp pose' }).waitFor({ state: 'attached' });
      const box = await expand.boundingBox();
      await shot('rifter-ring', 6000, touch || !box ? undefined : { x: box.x, y: box.y - 60 });
      await expand.click();
      const view = page.getByRole('dialog', { name: 'Rifter' });
      await view.waitFor();
      await shot(
        'rifter-expanded',
        4000,
        touch ? undefined : { x: size.width / 2, y: size.height / 2 }
      );
    });
  });
}
