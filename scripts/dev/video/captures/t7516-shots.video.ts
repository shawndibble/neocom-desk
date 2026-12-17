import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7516-shots';
mkdirSync(OUT, { recursive: true });

const FIT = [
  '[Gila, Plan test]',
  'Drone Damage Amplifier II',
  'Drone Damage Amplifier II',
  '',
  'Large Shield Extender II',
  'Large Shield Extender II',
  '',
  'Rapid Light Missile Launcher II, Scourge Fury Light Missile',
  '',
  '',
  'Hobgoblin II x5',
  'Hammerhead II x5',
].join('\n');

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
  test(`visitor ships (${suffix})`, async ({ page }) => {
    const shot = async (name: string) => {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${OUT}/${name}-${suffix}.png`, scale: 'css' });
    };
    await page.setViewportSize(size);
    await hideSandboxNoise(page);
    await openWorld(page, './ships/fittings', { warm: false });
    await signOut(page);
    await page.goto('./ships/fittings');
    await page
      .getByRole('button', { name: 'Import', exact: true })
      .first()
      .waitFor({ timeout: 60_000 });
    await shot('start');
    await page.getByRole('button', { name: 'Import', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Link or text').fill(FIT);
    await dialog
      .getByRole('button', { name: /^(Load|Open|Import)/ })
      .last()
      .click();
    if (suffix === 'mobile') await page.getByRole('tab', { name: 'Stats' }).click();
    await page.getByRole('button', { name: /^Pilot/ }).waitFor({ timeout: 90_000 });
    await page.waitForTimeout(4000);
    await shot('editor');
    await page.getByRole('button', { name: /^Pilot/ }).click();
    await shot('pilot-panel');
    await page.goto('./ships/tree');
    await page.waitForTimeout(3000);
    await shot('tree');
  });
}
