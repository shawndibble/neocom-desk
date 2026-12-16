import { test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openV20 } from '../scenes/v20-invention/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/v20-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 2500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};
const dump = async (page: Page, name: string) => {
  writeFileSync(`${OUT}/${name}.txt`, await page.locator('body').ariaSnapshot());
};
const watch = (page: Page) => {
  page.on('response', (r) => {
    if (r.status() >= 400 && !/images.evetech/.test(r.url()))
      console.log('HTTP', r.status(), r.url().slice(0, 160));
  });
  page.on('request', (r) => {
    if (/neocomdesk|industry\/systems/.test(r.url())) console.log('REQ', r.url().slice(0, 140));
  });
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
};

test('V20 smoke plans', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV20(page, './industry');
  await shot(page, '01-industry', 4000);
  await dump(page, '01-industry');
  await page.getByRole('searchbox', { name: 'Add Build Plan' }).fill('Ishtar');
  await shot(page, '02-search', 2500);
  await dump(page, '02-search');
  await page.getByText('Ishtar', { exact: true }).first().click();
  await shot(page, '03-plan', 6000);
  await dump(page, '03-plan');
  console.log('URL', page.url());
  await page.getByRole('searchbox', { name: 'Add Build Plan' }).fill('Ishtar');
  await page.waitForTimeout(1500);
  await page.getByText('Ishtar Blueprint copy', { exact: true }).first().click();
  await shot(page, '04-invention', 7000);
  console.log('DEBUG', await page.evaluate(async () => {
    try {
      const m = await import('/src/features/contractSearch/r2OfferSnapshot.ts');
      const idx = await m.loadR2OfferIndex();
      const rows = idx ? await m.loadR2BlueprintRows(idx.data, [12006]) : 'noidx';
      const s = await import('/src/features/bpcContracts/syncedContracts.ts');
      const snap = await s.loadPublicBpcContracts();
      return JSON.stringify({ idx: idx && Object.keys(idx.data.types), rows: Array.isArray(rows) ? rows.length : rows, snap: snap && snap.data && snap.data.rows.length });
    } catch (e) { return 'ERR ' + String(e); }
  }));
  await dump(page, '04-invention');
  console.log('URL', page.url());
  await page.getByRole('button', { name: 'Selling', exact: true }).click().catch(async () => page.getByRole('radio', { name: 'Selling' }).click());
  await page.waitForTimeout(1500);
  await page.getByText('Decryptor', { exact: true }).first().scrollIntoViewIfNeeded();
  await shot(page, '06-selling', 1500);
  await page.mouse.wheel(0, -3000);
  const copies = page.getByLabel('Copies wanted');
  await copies.fill('4');
  await copies.press('Enter');
  await shot(page, '07-four', 2500);
  await page.mouse.wheel(0, 900);
  await shot(page, '08-four-scrolled', 1500);
  await page.mouse.wheel(0, 900);
  await shot(page, '09-four-bottom', 1500);
  await dump(page, '08-parity');
});
