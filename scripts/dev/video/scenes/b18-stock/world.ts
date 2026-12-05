import type { Page } from '@playwright/test';
import { worldNow } from '../../world/clock';
import { putRows } from '../../world/seed';
import { openWorld } from '../../world/world';
import { STOCK_SETTINGS, stockAlertRows } from './data';

export async function openB18(
  page: Page,
  path: string,
  options: { alerts?: boolean } = {}
): Promise<void> {
  await openWorld(page, path, { settings: STOCK_SETTINGS });
  if (options.alerts) {
    await putRows(page, 'notificationFeed', stockAlertRows(worldNow()));
    await page.reload();
  }
}
