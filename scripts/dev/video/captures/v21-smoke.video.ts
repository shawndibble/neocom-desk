import { mkdirSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { NEXUS_FREENET, SYS, openV21 } from '../scenes/v21-winter-nexus/world';

test.setTimeout(600_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });
const OUT = process.env.VIDEO_OUT ?? 'test-results/v21-smoke';
mkdirSync(OUT, { recursive: true });
const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}.png` });

test('storm map', async ({ page }) => {
  await openV21(page, `./travel/map?colorBy=npcKills&area=${SYS.kaimon}`, SYS.nourvukaiken);
  await page
    .getByText(/^Marked area: 2 jumps around Kaimon/)
    .first()
    .waitFor({ timeout: 90_000 });
  await page.waitForTimeout(2500);
  await shot(page, 'map-npc');
  await page.getByRole('combobox', { name: 'Color by' }).click();
  await page.getByRole('option', { name: 'Jumps', exact: true }).click();
  await page.waitForTimeout(1500);
  await shot(page, 'map-jumps');
  await page.getByRole('combobox', { name: 'Color by' }).click();
  await page
    .getByRole('option', { name: /Ship kills/ })
    .first()
    .click();
  await page.waitForTimeout(1500);
  await shot(page, 'map-ships');
});

test('storm map, plain', async ({ page }) => {
  await openV21(page, `./travel/map?colorBy=npcKills`, SYS.nourvukaiken);
  await page.getByRole('combobox', { name: 'Color by' }).waitFor({ timeout: 90_000 });
  await page.waitForTimeout(3000);
  await shot(page, 'map-plain');
});

test('event store', async ({ page }) => {
  await openV21(page, `./wallet/lp-store/${NEXUS_FREENET}`, SYS.kausaaja);
  await page
    .getByRole('button', { name: 'Worth / item', exact: true })
    .first()
    .waitFor({ timeout: 90_000 });
  await page.waitForTimeout(2500);
  await shot(page, 'store');
  await page
    .getByRole('row', { name: /Shadow Blueprint/ })
    .first()
    .click();
  await page.waitForTimeout(1500);
  await shot(page, 'store-shadow');
});

test('event store, holdings', async ({ page }) => {
  await page.setViewportSize({
    width: Number(process.env.VW ?? 1440),
    height: Number(process.env.VH ?? 960),
  });
  await openV21(page, `./wallet/lp-store/${NEXUS_FREENET}`, SYS.kausaaja);
  await page
    .getByText(/Perseverance/)
    .first()
    .waitFor({ timeout: 90_000 });
  await page.waitForTimeout(4000);
  await shot(page, `store-costs-${process.env.VW ?? 1440}`);
});

test('event store, column picker', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await openV21(page, `./wallet/lp-store/${NEXUS_FREENET}`, SYS.kausaaja);
  await page
    .getByText(/Perseverance/)
    .first()
    .waitFor({ timeout: 90_000 });
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: 'Columns' }).last().click();
  await page.waitForTimeout(600);
  await shot(page, 'picker-open');
  await page.getByRole('menuitemcheckbox', { name: /Still needed/ }).click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1200);
  await shot(page, 'picker-on');
});
