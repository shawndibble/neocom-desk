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
        tx.objectStore('buildPlans').put({
          id: 'plan-2',
          characterId,
          name: 'Merlin Run',
          blueprintTypeID: 950,
          runs: 5,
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
  ['desktop-1440', { width: 1440, height: 1000 }],
  ['phone-390', { width: 390, height: 844 }],
  ['tablet-850', { width: 850, height: 1000 }],
  ['laptop-1024', { width: 1024, height: 900 }],
] as const) {
  test(`shell ${name}`, async ({ page }) => {
    await signInAndGoto(page);
    await page.route('https://market.fuzzwork.co.uk/**', async (route) => {
      const types = (new URL(route.request().url()).searchParams.get('types') ?? '').split(',');
      const price: Record<string, number> = { '34': 5, '35': 12, '36': 60, '37': 150, '587': 9000, '603': 90000, '691': 3000000, '950': 200000 };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify(
          Object.fromEntries(
            types.map((id) => {
              const p = price[id] ?? 1000;
              const side = { weightedAverage: p, max: p, min: p, stddev: 0, median: p, volume: 1e9, orderCount: 50, percentile: p };
              return [id, { buy: side, sell: side }];
            })
          )
        ),
      });
    });
    await seedGroupWithPlan(page);
    await page.setViewportSize(size);
    await page.goto(`./industry/groups/${GROUP_ID}`);
    const table = page.locator(`table[aria-label="${GROUP_MATERIALS_LABEL}"]`);
    await expect(table.locator('tr[data-row-key="34"]')).toBeVisible();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${DIR}/shell-${name}.png`, fullPage: name !== 'phone-390' });
    if (name === 'phone-390' || name === 'desktop-1440') {
      for (const [view, slug] of [['By product', 'byproduct'], ['Run order', 'runorder']]) {
        if (name === 'phone-390') {
          await page.getByRole('combobox', { name: 'View' }).click();
          await page.getByRole('option', { name: view, exact: true }).click();
          await page.getByRole('combobox', { name: 'View' }).scrollIntoViewIfNeeded();
        } else {
          await page.getByRole('button', { name: view, exact: true }).click();
        }
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${DIR}/${slug}-${name}.png`, fullPage: name !== 'phone-390' });
      }
      if (name === 'phone-390') {
        await page.getByRole('combobox', { name: 'View' }).click();
        await page.getByRole('option', { name: 'Shopping', exact: true }).click();
      } else {
        await page.getByRole('button', { name: 'Shopping', exact: true }).click();
      }
      await page.getByRole('button', { name: /^Change tier:/ }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${DIR}/tier-${name}.png` });
      await page.keyboard.press('Escape');
    }
    if (name === 'phone-390') {
      await page.getByRole('button', { name: 'Breakdown' }).click();
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${DIR}/shell-sheet-${name}.png` });
    }
  });
}
