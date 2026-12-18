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

const SHIP_SWAPS: [string, string][] = [
  ['"ship_type_id":16227', '"ship_type_id":621'],
  ['"ship_type_id":11978', '"ship_type_id":11993'],
  ['"ship_type_id":22456', '"ship_type_id":583'],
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

export const SCENE_AT = Date.parse('2026-12-20T17:00:00Z');

export const scene: Scene = {
  at: SCENE_AT,
  active: ARDEN,
  warm: false,
  install: async (page: Page) => {
    await installFleetEsi(page);
    await installRecentLosses(page);
    await page.route(/esi\.evetech\.net\/(latest\/)?fleets\/\d+\/members/, async (route) => {
      const response = await route.fetch();
      let text = await response.text();
      for (const [from, to] of SHIP_SWAPS) text = text.split(from).join(to);
      await route.fulfill({ response, body: text });
    });
  },
  afterOpen: async (page: Page) => {
    await putOps(page, v22Ops());
  },
};

export const openV22 = (page: Page, path: string, options: SceneOptions = {}) =>
  openScene(page, path, scene, options);
