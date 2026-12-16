import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7513-shots';
mkdirSync(OUT, { recursive: true });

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

test('visitor shell', async ({ page }) => {
  await openWorld(page, './market', { warm: false });
  await signOut(page);
  await page.goto('./market');
  await page.getByText('Market (test visitor route)').waitFor();
  await hideSandboxNoise(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/desktop-shell.png` });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/mobile-shell.png` });
  await page.getByRole('button', { name: 'More' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/mobile-more.png` });
});
