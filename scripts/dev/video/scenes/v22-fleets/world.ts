import type { Page } from '@playwright/test';
import { ARDEN } from '../../world/cast';
import { openScene, type Scene, type SceneOptions } from '../../world/scene';
import { CHARACTER_NAME } from '../../../../../e2e/support/fixtureData';
import { fleetOps, installFleetEsi, installRecentLosses } from '../../../sandbox/fleetSeed';

const SWAPS: [string, string][] = [
  ['Ferox Railguns', 'Caracal Missiles'],
  ['Scimitar Shield', 'Osprey Logi'],
  ['Sabre Bubbles', 'Condor Tackle'],
  ['Home defence: Ferox roam', 'Sunday Tama roam'],
  [CHARACTER_NAME, 'Arden Kessil'],
  ['Test Corp', 'Halcyon Forge Industries'],
  ['"shipTypeId":16227', '"shipTypeId":621'],
  ['"shipTypeId":11978', '"shipTypeId":11993'],
  ['"shipTypeId":22456', '"shipTypeId":583'],
  ['1DQ1-A', 'Nourvukaiken'],
];

export function v22Ops() {
  let text = JSON.stringify(fleetOps(SCENE_AT));
  for (const [from, to] of SWAPS) text = text.split(from).join(to);
  return JSON.parse(text) as unknown[];
}

async function putOps(page: Page, ops: unknown[]): Promise<void> {
  await page.evaluate(async (rows) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['fleetOps'], 'readwrite');
      for (const op of rows) tx.objectStore('fleetOps').put(op);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, ops);
}

const CORS_HEADERS = { 'access-control-allow-origin': '*' };

const killEntry = (id: number, daysAgo: number, ship: number) => ({
  killmail_id: 140_000_000 + id,
  killmail_time: new Date(SCENE_AT - daysAgo * 86_400_000).toISOString(),
  solar_system_id: 30002813,
  zkb: { hash: `${'b'.repeat(39)}${id % 10}`, totalValue: 48_000_000 + id * 1_000_000 },
  victim: { ship_type_id: ship, damage_taken: 5000, character_id: 95_000_000 + id },
  attackers: [{ final_blow: true, damage_done: 5000, ship_type_id: 22456 }],
});

async function installStranger(page: Page): Promise<void> {
  await page.route(/zkillboard\.com\/api\/(kills|losses)\/characterID\//, async (route) => {
    const kills = route.request().url().includes('/kills/');
    const rows = kills
      ? Array.from({ length: 11 }, (_, i) => killEntry(i, 3 + i * 7, 621))
      : [killEntry(50, 11, 22456), killEntry(51, 40, 22456)];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: CORS_HEADERS,
      body: JSON.stringify(rows),
    });
  });
  await page.route(
    /esi\.evetech\.net\/(latest\/)?characters\/\d+\/corporationhistory/,
    async (route) => {
      const at = (days: number) => new Date(SCENE_AT - days * 86_400_000).toISOString();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: CORS_HEADERS,
        body: JSON.stringify([
          { record_id: 3, corporation_id: 98_000_101, start_date: at(26) },
          { record_id: 2, corporation_id: 98_000_102, start_date: at(94) },
          { record_id: 1, corporation_id: 98_000_103, start_date: at(150) },
        ]),
      });
    }
  );
}

export const SCENE_AT = Date.parse('2026-12-20T17:00:00Z');

export const scene: Scene = {
  at: SCENE_AT,
  active: ARDEN,
  warm: false,
  install: async (page: Page) => {
    await installFleetEsi(page, { 16227: 621, 11978: 11993, 22456: 583 });
    await installRecentLosses(page);
    await installStranger(page);
  },
  afterOpen: async (page: Page) => {
    await putOps(page, v22Ops());
  },
};

export const openV22 = (page: Page, path: string, options: SceneOptions = {}) =>
  openScene(page, path, scene, options);
