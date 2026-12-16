import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { pasteText } from '../kit/paste';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7519-shots';
mkdirSync(OUT, { recursive: true });

const LOOT = ['Tritanium 100000', 'Pyerite 20000', 'Hobgoblin II 5'].join('\n');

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

for (const [suffix, size] of [
  ['desktop', { width: 1440, height: 960 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`visitor entry points (${suffix})`, async ({ page }) => {
    const shot = async (name: string) => {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${OUT}/${name}-${suffix}.png`, scale: 'css' });
    };
    await page.setViewportSize(size);
    await hideSandboxNoise(page);
    await openWorld(page, './market', { warm: false });
    await signOut(page);
    await page.goto('./login');
    await page
      .getByRole('link', { name: 'Look around first' })
      .first()
      .waitFor({ timeout: 60_000 });
    await shot('login');
    await pasteText(page, LOOT);
    await page.getByRole('link', { name: 'Open Neocom Desk' }).waitFor({ timeout: 60_000 });
    await shot('appraisal-share');
  });
}
