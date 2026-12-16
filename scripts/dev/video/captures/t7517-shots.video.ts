import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7517-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };

async function signOut(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['characters', 'tokens', 'settings'], 'readwrite');
      for (const store of ['characters', 'tokens', 'settings']) tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
    localStorage.clear();
  });
}

async function shoot(page: Page, name: string): Promise<void> {
  for (const [label, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/${label}-${name}.png`, fullPage: false });
  }
}

test('signed in', async ({ page }) => {
  await openWorld(page, './industry/plans', { warm: false });
  await hideSandboxNoise(page);
  await page.getByRole('searchbox', { name: 'Add Build Plan' }).waitFor();
  await shoot(page, 'signedin-plans');
  await page.goto('./industry/opportunities');
  await page.waitForTimeout(3000);
  await shoot(page, 'signedin-opportunities');
});

test('visitor', async ({ page }) => {
  await openWorld(page, './industry/plans', { warm: false });
  await signOut(page);
  await page.goto('./industry/plans');
  await hideSandboxNoise(page);
  const search = page.getByRole('searchbox', { name: 'Add Build Plan' });
  await search.waitFor();
  await search.fill('Rifter');
  await page.getByRole('button', { name: 'Rifter Manufacturing' }).click();
  await page.waitForTimeout(1500);
  await shoot(page, 'visitor-plans');
  await page.getByText('Rifter', { exact: true }).first().click();
  await page.waitForURL(/\/industry\/plans\/.+/);
  await page.waitForTimeout(2500);
  await shoot(page, 'visitor-build');
  await page.getByRole('button', { name: 'Owned materials' }).click();
  await page.waitForTimeout(600);
  await shoot(page, 'visitor-owned-materials');
  await page.keyboard.press('Escape');
  await page.goto('./industry/opportunities');
  await page.waitForTimeout(3000);
  await shoot(page, 'visitor-opportunities');
  await page.goto('./industry/logs');
  await page.waitForTimeout(1500);
  await shoot(page, 'visitor-logs');
});
