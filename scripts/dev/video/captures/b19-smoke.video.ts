import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openV12 } from '../scenes/v12-trader-run/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/b19-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 2500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};

test('B19 smoke', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openV12(page, './market/hauling', { state: 'haul' });
  await shot(page, 'b19-01-open', 12000);
  console.log(
    'BTNS',
    (
      await page
        .locator('main button, main [role=combobox], main label')
        .evaluateAll((els) =>
          els.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30))
        )
    ).join(' | ')
  );
});
