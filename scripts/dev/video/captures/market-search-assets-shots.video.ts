import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { T, typeName } from '../world/catalog';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/market-search-assets-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 960 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });

    test(`find in assets ${size}`, async ({ page }) => {
      await hideSandboxNoise(page);
      await openWorld(page, `./market/browser?type=${T.tritanium}`);
      const more = page.locator('main').getByRole('button', { name: 'More actions', exact: true });
      await more.waitFor({ timeout: 90_000 });
      await page.waitForTimeout(2500);
      await more.click();
      const item = page.getByRole('menuitem', { name: 'Find in Assets' });
      await item.waitFor();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${OUT}/menu-${size}.png`, scale: 'css' });
      await item.click();
      await page.locator('main').getByText(typeName(T.tritanium)).first().waitFor();
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${OUT}/results-${size}.png`, scale: 'css' });
    });
  });
}
