import { test, type Page, type Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { REGIONS, STATIONS } from '../world/cast';
import { T } from '../world/catalog';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7518-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const ORIGIN = 'https://data.neocomdesk.com';

const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(body),
  });

function offers() {
  const places = [
    [STATIONS.jita, REGIONS.forge],
    [STATIONS.amarr, REGIONS.domain],
    [STATIONS.dodixie, REGIONS.sinqLaison],
    [STATIONS.rens, REGIONS.heimatar],
  ];
  return places.map(([locationId, regionId], i) => ({
    contractId: 770_000 + i,
    regionId,
    locationId,
    typeId: T.rifter,
    price: 480_000 + i * 35_000,
    isAuction: false,
    quantity: 1,
    dateExpired: Date.now() + (3 + i) * 86_400_000,
  }));
}

async function mockPublicContracts(page: Page): Promise<void> {
  await page.route(`${ORIGIN}/**`, (route) => {
    const url = route.request().url();
    if (url.endsWith('/contract-offers/index.json')) {
      return json(route, {
        lastSyncedAt: Date.now() - 600_000,
        regionIds: [REGIONS.forge, REGIONS.domain, REGIONS.sinqLaison, REGIONS.heimatar],
        types: {
          [T.rifter]: {
            count: 4,
            cheapest: 480_000,
            objects: [`contract-offers/types/${T.rifter}.json`],
          },
        },
      });
    }
    if (url.includes('/contract-offers/types/')) return json(route, offers());
    return route.continue();
  });
}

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

async function shoot(page: Page, name: string): Promise<void> {
  for (const [label, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/${label}-${name}.png` });
  }
}

async function searchRifter(page: Page): Promise<void> {
  const box = page.getByRole('searchbox').first();
  await box.fill('Rifter');
  await page
    .getByRole('option', { name: /^Rifter/ })
    .first()
    .click()
    .catch(async () => {
      await page
        .getByRole('button', { name: /^Rifter/ })
        .first()
        .click();
    });
  await page.waitForTimeout(2500);
}

test('signed in', async ({ page }) => {
  await openWorld(page, './contracts/history', { warm: false });
  await mockPublicContracts(page);
  await hideSandboxNoise(page);
  await page.waitForTimeout(2500);
  await shoot(page, 'signedin-contracts');
  await page.goto('./planetary-industry/plan');
  await page.waitForTimeout(3500);
  await shoot(page, 'signedin-pi-plan');
});

test('visitor', async ({ page }) => {
  await openWorld(page, './contracts/search/items', { warm: false });
  await mockPublicContracts(page);
  await signOut(page);
  await page.goto('./contracts/search/items');
  await hideSandboxNoise(page);
  await page.waitForTimeout(1500);
  await searchRifter(page);
  await shoot(page, 'visitor-contract-search');
  await page.goto('./contracts/history');
  await page.waitForTimeout(1500);
  await shoot(page, 'visitor-my-contracts');
  await page.goto('./bpc-contracts');
  await page.waitForTimeout(3000);
  await shoot(page, 'visitor-bpc-contracts');
  await page.goto('./planetary-industry/plan');
  await page.waitForTimeout(4000);
  await shoot(page, 'visitor-pi-plan');
  await page.goto('./planetary-industry/colonies');
  await page.waitForTimeout(2000);
  await shoot(page, 'visitor-pi-colonies');
});
