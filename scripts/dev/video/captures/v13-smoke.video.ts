import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { overviewLayoutSetting } from '../../../../e2e/support/authSeed';
import { hideSandboxNoise } from '../kit/recorder';
import { BOARD_START, openV13 } from '../scenes/v13-payday/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/v13-smoke';
mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string, ms = 2500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/${name}.png` });
};
const watch = (page: Page) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200));
  });
};
const TUESDAY = '2026-11-24';

test('V13 smoke wallet and journal', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV13(page, './wallet');
  await page.getByRole('button', { name: '90d' }).click();
  await shot(page, '01-worth-arden-90d', 4000);
  await page.getByRole('button', { name: /layers/i }).click();
  await shot(page, '02-layers-menu', 1000);
  await page.keyboard.press('Escape');
  await page.mouse.move(1000, 480);
  await shot(page, '03-worth-hover', 800);
  await page.getByRole('button', { name: '30d' }).click();
  await page.mouse.move(1130, 80);
  await page
    .getByRole('button', { name: /^(Arden|Select|Characters|All)/i })
    .first()
    .click()
    .catch(() => undefined);
  await shot(page, '04-scope-picker', 1200);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.scrollTo(0, 600));
  await shot(page, '05-flow-waiting-goals', 1500);

  await page.goto(`./wallet/journal?journal.start=${TUESDAY}&journal.end=${TUESDAY}`);
  await shot(page, '06-journal-tuesday', 5000);
  await page.getByRole('button', { name: 'View loss' }).first().click();
  await shot(page, '07-insured-loss', 4000);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.scrollTo(0, 99999));
  await shot(page, '08-journal-tuesday-buys', 1500);
});

test('V13 smoke all characters', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV13(page, './wallet?char=all');
  await shot(page, '10-worth-all-characters', 6000);
  await page.evaluate(() => window.scrollTo(0, 700));
  await shot(page, '11-all-flow-waiting', 1500);
  await page.evaluate(() => window.scrollTo(0, 99999));
  await shot(page, '12-all-goals', 800);
  await page.goto('./wallet/journal?char=all');
  await shot(page, '13-journal-all', 6000);
  await page
    .getByRole('button', { name: /where the isk went/i })
    .first()
    .click()
    .catch(() => undefined);
  await shot(page, '14-where-by-type', 2500);
  await page.getByText('By party', { exact: true }).click();
  await shot(page, '15-where-by-party', 2000);
});

test('V13 smoke goal', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV13(page, './market');
  await page.waitForTimeout(4000);
  await page
    .getByRole('link', { name: /^wallet$/i })
    .first()
    .click();
  await page.waitForTimeout(6000);
  await page.getByRole('button', { name: /add goal/i }).click();
  await page
    .getByRole('radio', { name: /fitting price/i })
    .click()
    .catch(async () => {
      await page.getByText('Fitting price').click();
    });
  await page.getByRole('combobox', { name: /fitting/i }).click();
  await shot(page, '20-goal-dialog-picker', 1200);
  await page.getByRole('option', { name: 'Raven L3 Missions' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(6000);
  await page.evaluate(() => window.scrollTo(0, 99999));
  await shot(page, '21-goal-saved', 1500);
});

test('V13 smoke showinfo assets standings', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV13(page, `./wallet/journal?journal.start=${TUESDAY}&journal.end=${TUESDAY}`);
  await page.waitForTimeout(5000);
  await page.getByRole('link', { name: /Drake/ }).first().click();
  await shot(page, '30-showinfo-drake', 1500);
  await page.getByRole('button', { name: /apply my skills/i }).click();
  await shot(page, '30b-showinfo-skilled', 3000);
  await page.getByRole('link', { name: /find in assets/i }).click();
  await shot(page, '31-assets-find', 5000);
  await page.goto('./contacts/standings');
  await shot(page, '32-standings', 6000);
});

test('V13 smoke overview start', async ({ page }) => {
  watch(page);
  await hideSandboxNoise(page);
  await openV13(page, './overview');
  await shot(page, '40-overview-start', 3000);
});

for (const [kind, size] of [
  ['wallet', 'S'],
  ['wallet', 'M'],
  ['wallet', 'L'],
  ['wallet', 'F'],
  ['netWorth', 'F'],
  ['omega', 'F'],
] as const) {
  test(`V13 smoke widget ${kind} ${size}`, async ({ page }) => {
    watch(page);
    await hideSandboxNoise(page);
    const layout = overviewLayoutSetting([
      { kind, size, view: 'chart' },
      ...BOARD_START.slice(0, 2),
    ]);
    const widgets = (layout.value as { widgets: { kind: string; scope: string }[] }).widgets;
    for (const widget of widgets)
      if (widget.kind === 'netWorth' || widget.kind === 'wallet') widget.scope = 'all';
    await openV13(page, './overview', { overview: false, settings: [layout] });
    await shot(page, `41-widget-${kind}-${size}`, 6000);
  });
}
