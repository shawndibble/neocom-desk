/** Small take helpers for the B3/B6/B8 clip specs: real right-click at a glided point, quick smooth wheel scroll. */
import type { Locator, Page } from '@playwright/test';
import { rmSync } from 'node:fs';
import type { TakeContext } from './D4-kit';

export async function centre(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const b = (await target.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

export async function rightClick(page: Page, t: TakeContext, target: Locator, dx = 0) {
  const { x, y } = await centre(target);
  await t.hoverPoint(x + dx, y, 900);
  await page.waitForTimeout(350);
  await page.mouse.click(x + dx, y, { button: 'right' });
}

export async function glideScroll(page: Page, dy: number) {
  const steps = Math.max(1, Math.round(Math.abs(dy) / 65));
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, Math.sign(dy) * 65);
    await page.waitForTimeout(35);
  }
  await page.waitForTimeout(350);
}

export function clearTake(dir: string) {
  rmSync(dir, { recursive: true, force: true });
}
