import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openKiln } from '../scenes/v23-corp-books/world';

test.setTimeout(600_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/v23-smoke';
mkdirSync(OUT, { recursive: true });

const PAGES: [string, string][] = [
  ['01-board', './corp'],
  ['02-structures', './corp/structures'],
  ['03-wallet', './corp/wallet'],
  ['04-roles', './corp/members/roles'],
  ['05-members', './corp/members'],
  ['06-assets', './corp/assets'],
];

for (const [name, path] of PAGES) {
  test(name, async ({ page }) => {
    await hideSandboxNoise(page);
    page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await openKiln(page, path);
    await page.waitForTimeout(12_000);
    await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
  });
}
