import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';
import { putRows } from '../world/seed';
import { bookAt } from '../world/market';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t-minerals-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = { desktop: { width: 1440, height: 1200 }, mobile: { width: 390, height: 844 } };
const HURRICANE_BLUEPRINT = 24703;

async function deepBooks(page: Page) {
  await page.route(/\/markets\/10000002\/orders/, async (route) => {
    const typeId = Number(new URL(route.request().url()).searchParams.get('type_id'));
    const orders = bookAt(60003760, typeId).map((order) => ({
      ...order,
      volume_remain: 500_000_000,
    }));
    await route.fulfill({ json: orders, headers: { 'x-pages': '1' } });
  });
}

async function openDialog(page: Page, id: string, characterId: number, runs: number) {
  await putRows(page, 'buildPlans', [
    {
      id,
      characterId,
      name: 'Hurricane',
      blueprintTypeID: HURRICANE_BLUEPRINT,
      runs,
      me: 10,
      te: 20,
      facility: 'npcStation',
      rigLevel: 'none',
      security: 'highsec',
      hubId: 'jita',
      materialSourcing: {},
      updatedAt: Date.now(),
    },
  ]);
  await page.goto(`./industry/plans/${id}`);
  await page.getByRole('button', { name: 'Get minerals from ore' }).click();
  await page.getByRole('dialog').getByRole('heading', { name: 'Reprocess ore you own' }).waitFor();
  await page.waitForTimeout(3000);
}

async function shoot(page: Page, name: string): Promise<void> {
  for (const [label, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/${label}-${name}.png`, fullPage: false });
  }
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('heading', { name: 'Buy the rest' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/mobile-${name}-buy.png` });
  await dialog
    .getByRole('button', { name: /buy list|reprocess list|How this/ })
    .last()
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/mobile-${name}-end.png` });
  await page.setViewportSize(SIZES.desktop);
}

test('owner of ore', async ({ page }) => {
  await openWorld(page, './industry/plans', { active: 'mira', warm: true, before: deepBooks });
  await hideSandboxNoise(page);
  await page.setViewportSize(SIZES.desktop);
  await openDialog(page, 'ore-own', 90000011, 1);
  await shoot(page, 'own-ore');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^Minerals/ }).click();
  await shoot(page, 'as-minerals');
  await dialog.getByRole('button', { name: /^Compressed ore/ }).click();
  for (const box of await dialog.getByRole('checkbox').all()) await box.uncheck();
  await page.waitForTimeout(3000);
  await shoot(page, 'unticked');
});
