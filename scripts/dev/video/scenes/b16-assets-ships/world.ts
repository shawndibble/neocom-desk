import type { Page } from '@playwright/test';
import { openWorld, type WorldOptions } from '../../world/world';
import { installExtraAssets } from '../b15-assets-items/world';

export async function openB16(page: Page, path: string, options: WorldOptions = {}): Promise<void> {
  await openWorld(page, path, { ...options, before: installExtraAssets });
}
