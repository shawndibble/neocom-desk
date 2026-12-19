import type { Page } from '@playwright/test';
import { test, expect } from '../../../../../e2e/support/testBase';
import { signInAndGoto } from '../../../../../e2e/support/authSeed';
import { CHARACTER_ID } from '../../../../../e2e/support/fixtureData';

const GROUP_ID = 'g1';
const GROUP_NAME = 'Test Group';
const GROUP_MATERIALS_LABEL = 'Everything this group needs';


async function seedGroupWithPlan(page: Page): Promise<void> {
  await page.evaluate(
    async ({ characterId, groupId, groupName }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('neocom');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction(['settings', 'buildPlans'], 'readwrite');
        tx.objectStore('settings').put({
          key: 'sync.industryBuildGroups',
          value: { [characterId]: [{ id: groupId, name: groupName, order: 0, ownedStock: { 34: 250000 } }] },
        });
        tx.objectStore('buildPlans').put({
          id: 'plan-1',
          characterId,
          name: 'Rifter Run',
          blueprintTypeID: 691,
          runs: 20,
          me: 0,
          te: 0,
          facility: 'npcStation',
          rigLevel: 'none',
          security: 'highsec',
          hubId: 'jita',
          buildGroupId: groupId,
          updatedAt: Date.now(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      database.close();
    },
    { characterId: CHARACTER_ID, groupId: GROUP_ID, groupName: GROUP_NAME }
  );
}

const DIR = 'docs/design/mockups/build-group-page/implemented';

for (const [name, size] of [
  ['desktop-1440', { width: 1440, height: 900 }],
  ['phone-390', { width: 390, height: 844 }],
] as const) {
  test(`shot ${name}`, async ({ page }) => {
    await signInAndGoto(page);
    await seedGroupWithPlan(page);
    await page.setViewportSize(size);
    await page.goto(`./industry/groups/${GROUP_ID}`);
    const table = page.locator(`table[aria-label="${GROUP_MATERIALS_LABEL}"]`);
    await expect(table.locator('tr[data-row-key="34"]')).toBeVisible();
    await table.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${DIR}/have-${name}.png` });
    await page.getByRole('button', { name: /Edit Have for Pyerite/ }).click();
    await expect(page.getByRole('textbox', { name: 'Have: Pyerite' })).toBeFocused();
    await page.screenshot({ path: `${DIR}/have-editing-${name}.png` });
  });
}
