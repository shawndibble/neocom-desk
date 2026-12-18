import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { installDomCursor } from '../kit/domCursor';
import { Take } from '../kit/take';
import { openV22 } from '../scenes/v22-fleets/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v22';
const ONLY = process.env.V22_ONLY;
mkdirSync(ROOT, { recursive: true });

const record = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  if (ONLY && ONLY !== id) return;
  await placePointer(page, 1100, 560);
  const t = new Take(page, id, `${ROOT}/${id}`);
  await t.begin();
  try {
    await body(t);
  } catch (e) {
    await page.screenshot({ path: `${ROOT}/fail-${id}.png`, scale: 'css' }).catch(() => undefined);
    throw e;
  }
  const r = await t.finish();
  console.log('TAKE', id, r ? `${r.seconds.toFixed(1)}s ${r.frames} frames` : 'none');
};

test('V22 takes', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await installDomCursor(page);
  await openV22(page, './fleets');
  await page.waitForTimeout(3000);

  await record(page, 'ch02-plan', async (t) => {
    t.mark('l1', 'New fleet op');
    await t.hold(900, 'start');
    await t.click(page.getByRole('button', { name: 'New fleet op' }), 'new-op', 1000);
    await t.hold(1200, 'dialog');
    await t.click(page.getByLabel('Name'), 'name-field', 800);
    await t.type('Sunday Tama roam', 'type-name');
    await t.hold(800, 'named');
    await t.glide(page.getByText('Roles: DPS'), 'to-roles', 900);
    await t.hold(1500, 'roles');
    await t.glide(page.getByText('Use EVE time'), 'to-time', 900);
    await t.hold(2500, 'time');
    await t.click(page.getByLabel('Form up'), 'formup', 800);
    await t.hold(1500, 'formup-hold');
    await t.click(page.getByRole('radio', { name: /Anyone with the link/ }), 'link', 900);
    await t.hold(1800, 'link-hold');
    await t.glide(page.getByLabel('Pilot limit'), 'to-limit', 800);
    await t.hold(1500, 'limit');
  });
});
