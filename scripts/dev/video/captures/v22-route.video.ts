import { test } from '@playwright/test';
import { mkdirSync, rmSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { installDomCursor } from '../kit/domCursor';
import { Take } from '../kit/take';
import { openV15 } from '../scenes/v15-war-declared/world';

test.setTimeout(600_000);
test.describe.configure({ retries: 4 });
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v22';
mkdirSync(ROOT, { recursive: true });

test('V22 route safety', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await installDomCursor(page);
  await openV15(page, './travel/route?stops=30002187', { phase: 'route' });
  await page.getByText(/min warp/).waitFor({ timeout: 30_000 });
  const line = page.getByText(/The same 6 pilots/);
  await line.waitFor({ timeout: 30_000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  await placePointer(page, 760, 300);
  rmSync(`${ROOT}/ch04-route`, { recursive: true, force: true });
  const t = new Take(page, 'ch04-route', `${ROOT}/ch04-route`);
  await t.begin();
  await t.hold(1500, 'start');
  await t.glide(line, 'to-gang', 1200);
  await t.hold(9000, 'gang-hold');
  const r = await t.finish();
  console.log('TAKE ch04-route', r ? `${r.seconds.toFixed(1)}s ${r.frames} frames` : 'none');
});
