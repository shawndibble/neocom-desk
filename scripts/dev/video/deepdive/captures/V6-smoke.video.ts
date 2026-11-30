/**
 * V6 smoke: opens the pages the Skills video needs, on the V6 mock (mocks/V6-skills.ts), and saves a PNG of each.
 *
 *   VIDEO_OUT=/mnt/project-files/deep-dive-video/captures/V6-smoke npx playwright test \
 *     -c scripts/dev/video/video.config.ts V6-smoke
 */
import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../../recorder';
import { addQueueEntries, openV6 } from '../mocks/V6-skills';

const OUT = process.env.VIDEO_OUT ?? 'test-results/V6-smoke';
mkdirSync(OUT, { recursive: true });

const settle = (page: Page, ms = 4_000) => page.waitForTimeout(ms);
const shoot = async (page: Page, name: string, ms = 3_000) => {
  await settle(page, ms);
  await page.screenshot({ path: `${OUT}/${name}.png` });
};

test('V6 smoke', async ({ page }) => {
  test.setTimeout(300_000);
  await hideSandboxNoise(page);
  await openV6(page, './skills/plans');
  await page.getByText('Optimize queue').first().waitFor({ timeout: 40_000 });
  await shoot(page, '01-plans-queue', 6_000);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await shoot(page, '01b-plans-queue-scrolled');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: /optimize queue/i }).click();
  await settle(page, 1_500);
  await page.screenshot({ path: `${OUT}/02-optimize-queue-toast.png` });
  await page.waitForURL(/skills\/plans\/.+/, { timeout: 20_000 }).catch(() => undefined);
  await shoot(page, '02b-optimize-queue-plan', 4_000);
  await page.getByRole('button', { name: /^optimize$/i }).first().click();
  await settle(page, 800);
  await page.screenshot({ path: `${OUT}/03a-optimize-menu.png` });
  await page.getByRole('menuitem', { name: /optimize for me/i }).click();
  await shoot(page, '03b-optimize-for-me-compare', 4_000);
  await page.getByRole('button', { name: /^reject$/i }).click();
  await page.goto('./skills/plans/v6-gila-fly-it');
  await page.getByText(/Trains first in game/i).first().waitFor({ timeout: 30_000 });
  await shoot(page, '04-gila-plan', 5_000);
  await page.getByRole('button', { name: /assumptions/i }).first().click();
  await shoot(page, '04b-gila-assumptions', 2_000);

  await page.goto('./skills/certificates');
  await page.getByText(/needs \d+ skill level/i).first().waitFor({ timeout: 30_000 });
  await shoot(page, '05-certificates-default', 2_000);
  await page.getByText('Jump Drive', { exact: true }).first().scrollIntoViewIfNeeded().catch(() => undefined);
  await shoot(page, '05a-certificates-jump-drive-unsorted', 1_000);
  await page.getByRole('combobox', { name: /sort certificates/i }).click();
  await settle(page, 600);
  await page.screenshot({ path: `${OUT}/05b-certificates-sort-menu.png` });
  await page.getByRole('option', { name: /soonest next grade/i }).click();
  await shoot(page, '05c-certificates-soonest', 2_000);
  await page.getByText('Jump Drive', { exact: true }).first().scrollIntoViewIfNeeded();
  await shoot(page, '05d-certificates-jump-drive', 1_500);

  await page.goto('./ships/tree');
  await shoot(page, '06-ship-tree', 6_000);
  await page.getByPlaceholder(/search hulls/i).fill('Gila');
  await shoot(page, '06b-ship-tree-gila-search', 2_500);
  await page.getByText('Gila', { exact: true }).first().click();
  await shoot(page, '06c-ship-tree-gila-tile', 3_000);
  await page.locator('[data-ship="17715"]').first().click();
  await shoot(page, '07-gila-info', 4_000);
  await page.getByRole('tab', { name: /skills & mastery/i }).click();
  await shoot(page, '07b-gila-skills-mastery', 4_000);

  await addQueueEntries(page);
  await page.goto('./skills/plans');
  await page.getByText('Optimize queue').first().waitFor({ timeout: 40_000 });
  await shoot(page, '08-queue-after-addQueueEntries', 4_000);

  await page.goto('./skills/plans/v6-gila-fly-it');
  await page.getByText(/Trains first in game/i).first().waitFor({ timeout: 30_000 });
  await page.getByRole('button', { name: /assumptions/i }).first().click();
  await page.getByRole('combobox', { name: /what-if implants/i }).click();
  await settle(page, 600);
  await page.getByRole('option', { name: /jump clone/i }).first().click();
  await page.getByText(/saves/i).first().waitFor({ timeout: 15_000 }).catch(() => undefined);
  await shoot(page, '09-gila-whatif-jump-clone', 3_000);
  await addQueueEntries(page);
  await page.getByRole('button', { name: /^import/i }).click();
  await page.getByRole('menuitem', { name: /from skill queue/i }).click();
  await shoot(page, '10-import-from-queue-dialog', 4_000);
});
