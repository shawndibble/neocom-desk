import type { Page } from '@playwright/test';
import { test, expect, PHONE, DESKTOP } from './support/testBase';
import { signInAndGoto } from './support/authSeed';
import { CHARACTER_ID } from './support/fixtureData';
import { expectNoPageOverflow } from './support/overflow';

const GROUP_ID = 'g1';
const GROUP_NAME = 'Test Group';
const GROUP_MATERIALS_LABEL = 'Everything this group needs';

const TRITANIUM = 34;
const PYERITE = 35;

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
          value: { [characterId]: [{ id: groupId, name: groupName, order: 0 }] },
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

interface CellBox {
  label: string;
  top: number;
  left: number;
  width: number;
  text: string;
  overflows: boolean;
}

async function readRow(page: Page, typeId: number): Promise<{ display: string; cells: CellBox[] }> {
  const row = page.locator(
    `table[aria-label="${GROUP_MATERIALS_LABEL}"] tr[data-row-key="${typeId}"]`
  );
  await expect(row).toBeVisible();
  return page.evaluate(
    ({ key, label }) => {
      const table = [...document.querySelectorAll('table')].find(
        (t) => t.getAttribute('aria-label') === label
      )!;
      const row = table.querySelector(`tbody tr[data-row-key="${key}"]`) as HTMLElement;
      const style = getComputedStyle(row);
      const cells = [...row.querySelectorAll(':scope > td')].map((td) => {
        const box = td.getBoundingClientRect();
        return {
          label: td.getAttribute('data-label') ?? '',
          top: box.top,
          left: box.left,
          width: box.width,
          text: (td.textContent ?? '').trim(),
          overflows: td.scrollWidth > td.clientWidth + 1 || td.scrollHeight > td.clientHeight + 1,
        };
      });
      return { display: style.display, cells };
    },
    { key: typeId, label: GROUP_MATERIALS_LABEL }
  );
}

function cellFor(cells: CellBox[], label: string): CellBox {
  const cell = cells.find((c) => c.label === label);
  expect(cell).toBeDefined();
  return cell!;
}

test.describe('Build Group detail — buy-materials table on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await signInAndGoto(page);
    await seedGroupWithPlan(page);
  });

  test('is a dense two-line card at 390px: Need, Have and Buy shown, Volume dropped', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.goto(`./industry/groups/${GROUP_ID}`);

    const { display, cells } = await readRow(page, TRITANIUM);
    expect(display).toBe('flex');
    const visible = cells
      .filter((cell) => cell.width > 0)
      .map((cell) => cell.label)
      .sort();
    expect(visible).toEqual(['', 'Buy', 'Have', 'Material', 'Need', 'Used by']);

    const qty = cellFor(cells, 'Need');
    expect(qty.text).toContain('640,000');
    expect(qty.overflows).toBe(false);

    await expectNoPageOverflow(page);
  });

  test('shows the unpriced warning on an unpriced material at 390px', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto(`./industry/groups/${GROUP_ID}`);

    const { cells } = await readRow(page, PYERITE);
    const row = page.locator(
      `table[aria-label="${GROUP_MATERIALS_LABEL}"] tr[data-row-key="${PYERITE}"]`
    );
    await expect(row.getByText('No price')).toBeVisible();

    const stillToBuy = cellFor(cells, 'Buy');
    expect(stillToBuy.text).toContain('No price');
    expect(stillToBuy.overflows).toBe(false);
  });

  test('still renders one real table row per material at 1280px', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(`./industry/groups/${GROUP_ID}`);

    const { display, cells } = await readRow(page, TRITANIUM);
    expect(display).toBe('table-row');
    expect(cells.map((cell) => cell.label)).toEqual([
      'Material',
      'Used by',
      'Need',
      'Volume',
      'Have',
      'Buy',
      'Cost',
      '',
    ]);
  });
});
