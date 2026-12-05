import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { Take } from '../kit/take';
import { dscanText, localText } from '../scenes/b20-pilot-lookup/data';
import { openB20 } from '../scenes/b20-pilot-lookup/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/b20';
mkdirSync(ROOT, { recursive: true });

const record = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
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

test('B20 take1 lookup', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openB20(page, './travel/pilot', { warm: true });
  await page.waitForTimeout(4000);
  await record(page, 'take1', async (t) => {
    t.mark('l1', 'empty name box');
    await t.hold(1200, 'start');
    await t.glide(page.getByRole('combobox'), 'to-box', 1000);
    await t.hold(2600, 'l1-hold');
    t.mark('l2', 'type a name');
    await t.click(page.getByRole('combobox'), 'box-click', 700);
    await t.type('Vex Hal', 'type-name');
    await t.hold(1000, 'suggestions');
    await t.click(page.getByRole('option', { name: /Vex Halloran/ }), 'pick', 800);
    t.mark('profile', 'profile open');
    await t.hold(1500, 'profile-settle');
    await t.glide(page.getByText('Dangerous', { exact: true }).first(), 'to-threat', 900);
    await t.hold(1800, 'threat-hold');
    t.mark('l3', 'where they kill');
    await t.glide(page.getByText(/kills per month/i), 'to-chart', 900);
    await t.hold(1800, 'chart-hold');
    await t.glide(page.getByText('Last 30 days'), 'to-30d', 700);
    await t.hold(900, 'last30-hold');
    await t.glidePoint(700, 520, 'to-scroll', 700);
    await t.scrollBy(330, 'scroll-ships');
    await t.hold(2200, 'ships-hold');
    t.mark('kills', 'latest kills and losses');
    await t.scrollBy(520, 'scroll-kills');
    await t.hold(1800, 'kills-hold');
    t.mark('l4', 'open a kill');
    await t.click(page.getByRole('button', { name: /Kill.*Caracal/ }).first(), 'expand-kill', 900);
    await t.hold(2200, 'fit-settle');
    t.mark('fit', 'fit shown');
    await t.glide(page.getByRole('button', { name: 'Open in Fittings' }).first(), 'to-open', 900);
    t.mark('open-in-fittings', 'hover Open in Fittings');
    await t.hold(3000, 'open-hold');
  });
});

test('B20 take2 paste', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openB20(page, './overview', { warm: true });
  await page.waitForTimeout(5000);
  await record(page, 'take2', async (t) => {
    t.mark('l5', 'Local paste on Overview');
    await t.hold(4800, 'overview-hold');
    await t.glidePoint(900, 520, 'drift', 900);
    await t.hold(800, 'before-paste');
    t.mark('paste-local', 'Ctrl V');
    await t.paste(localText(), 'paste-local');
    await page
      .getByText(/killed in highsec/i)
      .first()
      .waitFor({ timeout: 20_000 });
    await t.hold(2200, 'local-settle');
    t.mark('local-result', 'grouped Local list');
    await t.glide(page.getByText('Vex Halloran').first(), 'to-vex', 900);
    await t.hold(2000, 'vex-hold');
    await t.glidePoint(700, 560, 'to-scroll', 700);
    await t.scrollBy(330, 'scroll-groups');
    await t.hold(2200, 'groups-hold');
    t.mark('l6', 'D-Scan from Assets');
    await t.click(
      page.getByRole('link', { name: 'Assets', exact: true }).first(),
      'nav-assets',
      900
    );
    await t.hold(2500, 'assets-hold');
    await t.glidePoint(900, 520, 'drift-assets', 700);
    t.mark('paste-dscan', 'Ctrl V');
    await t.paste(dscanText(), 'paste-dscan');
    await page
      .getByText(/can hurt you/i)
      .first()
      .waitFor({ timeout: 20_000 });
    await t.hold(1500, 'dscan-settle');
    t.mark('danger-read', 'Danger read');
    await t.glide(page.getByText('Watch these, most dangerous first'), 'to-watch', 1000);
    await t.hold(2600, 'watch-hold');
    await t.click(page.getByRole('button', { name: /^Full scan/ }), 'full-scan', 900);
    t.mark('full-scan', 'Full scan open');
    await t.hold(900, 'full-open');
    await t.glidePoint(800, 560, 'to-scroll-2', 700);
    await t.scrollBy(330, 'scroll-full');
    await t.hold(3200, 'full-hold');
  });
});
