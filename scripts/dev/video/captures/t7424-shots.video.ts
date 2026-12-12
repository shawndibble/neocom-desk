import { test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { ITEMS } from '../scenes/v12-trader-run/data';
import { openV12 } from '../scenes/v12-trader-run/world';
import { setSetting } from '../world/seed';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7424-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 960 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

async function shot(page: Page, name: string) {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

const ticks = (page: Page) => page.getByRole('checkbox', { name: /^Include .* in the multibuy/ });

async function firstItem(page: Page) {
  await ticks(page).first().waitFor({ timeout: 90_000 });
  const label = await ticks(page).first().getAttribute('aria-label');
  return label!.replace(/^Include (.*) in the multibuy list$/, '$1');
}

type Press = (target: Locator) => Promise<void>;

async function openItemMenu(page: Page, name: string, press: Press) {
  await press(page.locator('main').getByText(name, { exact: true }).first());
  await press(page.getByRole('button', { name: `More actions for ${name}` }));
  await page.getByRole('menuitem', { name: "Don't suggest this item" }).waitFor();
}

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });

    test(`hauling hide item ${size}`, async ({ page }) => {
      const press: Press = (target) => (hasTouch ? target.tap() : target.click());
      await hideSandboxNoise(page);
      await openV12(page, './market/hauling', { state: 'haul' });

      let name = await firstItem(page);
      await openItemMenu(page, name, press);
      await shot(page, `1-menu-${size}`);
      await press(page.getByRole('menuitem', { name: "Don't suggest this item" }));

      name = await firstItem(page);
      await openItemMenu(page, name, press);
      await press(page.getByRole('menuitem', { name: "Don't suggest this item" }));
      await page.waitForTimeout(500);
      const note = page.getByText('2 hidden by you');
      await note.scrollIntoViewIfNeeded();
      await shot(page, `2-footer-${size}`);

      await press(page.getByRole('button', { name: 'Show hidden items' }));
      await shot(page, `3-list-${size}`);
      await page.keyboard.press('Escape');

      await setSetting(
        page,
        'haulingHiddenItems',
        ITEMS.map((item) => ({ typeId: item.id, name: item.name }))
      );
      await page.reload();
      await page.getByText(/hidden by you/).waitFor({ timeout: 90_000 });
      await page.getByText(/hidden by you/).scrollIntoViewIfNeeded();
      await shot(page, `4-all-hidden-${size}`);
    });
  });
}
