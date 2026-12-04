import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

const OUT = process.env.VIDEO_OUT ?? 'test-results/pageclips-smoke';
mkdirSync(OUT, { recursive: true });

const PAGES: { name: string; path: string }[] = [
  { name: 'contracts-history', path: './contracts/history' },
  { name: 'assets-items', path: './assets/items' },
  { name: 'assets-ships', path: './assets/ships' },
  { name: 'wallet-journal', path: './wallet/journal' },
  { name: 'market-stock', path: './market/stock' },
  { name: 'market-hauling', path: './market/hauling' },
  { name: 'travel-pilot', path: './travel/pilot' },
  { name: 'ships-tree', path: './ships/tree' },
];

async function shoot(page: Page, name: string) {
  await page.waitForTimeout(12_000);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

for (const entry of PAGES) {
  test(`pageclips: ${entry.name}`, async ({ page }) => {
    await hideSandboxNoise(page);
    await openWorld(page, entry.path);
    await shoot(page, entry.name);
  });
}
