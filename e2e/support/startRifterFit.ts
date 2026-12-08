import type { Page } from '@playwright/test';

const PREVIEW_PANE_MIN_WIDTH = 1024;

export async function startRifterFit(page: Page) {
  await page.getByRole('searchbox', { name: 'Search fittings' }).fill('Rifter');
  await page.locator('[data-row-id="hull:587"]').click();
  if ((page.viewportSize()?.width ?? 0) < PREVIEW_PANE_MIN_WIDTH) {
    await page.getByRole('button', { name: 'Start empty fit' }).click();
  }
}
