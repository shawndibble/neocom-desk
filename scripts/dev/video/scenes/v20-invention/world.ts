import type { Page, Route } from '@playwright/test';
import { DAY_MS, MINUTE_MS } from '../../../../../src/lib/age';
import { CAST, MIRA, STATIONS, SYSTEMS } from '../../world/cast';
import { worldNow } from '../../world/clock';
import { blueprints } from '../../world/industry';
import { openScene, type Scene, type SceneOptions } from '../../world/scene';
import { ISHTAR_ASKS, NOW, TT, registerPrices } from './data';

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };
const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { ...ACAO, 'x-pages': '1' },
    body: JSON.stringify(body),
  });

const INDEX_BY_SYSTEM: Record<number, number> = {};
const costIndex = (systemId: number) => INDEX_BY_SYSTEM[systemId] ?? 0.035 + (systemId % 9) * 0.004;

async function installIndustrySystems(page: Page) {
  await page.route(/esi\.evetech\.net\/(latest\/)?industry\/systems/, (route) => {
    const systems = Object.values(SYSTEMS).map((id) => ({
      solar_system_id: id,
      cost_indices: [
        { activity: 'manufacturing', cost_index: costIndex(id) },
        { activity: 'reaction', cost_index: costIndex(id) * 0.6 },
        { activity: 'copying', cost_index: costIndex(id) * 0.9 },
        { activity: 'invention', cost_index: costIndex(id) * 1.4 },
        { activity: 'researching_material_efficiency', cost_index: costIndex(id) * 0.7 },
        { activity: 'researching_time_efficiency', cost_index: costIndex(id) * 0.7 },
      ],
    }));
    return json(route, systems);
  });
}

async function installAsks(page: Page) {
  const rows = ISHTAR_ASKS.map((row, index) => ({
    ...row,
    dateExpired: worldNow() + (4 + (index % 20)) * DAY_MS,
  }));
  const index = {
    lastSyncedAt: worldNow() - 14 * MINUTE_MS,
    regionIds: [...new Set(rows.map((row) => row.regionId))],
    types: {
      [TT.ishtarBlueprint]: {
        count: rows.length,
        cheapest: Math.min(...rows.map((row) => row.price)),
        objects: [`contract-offers/types/${TT.ishtarBlueprint}.json`],
      },
    },
  };
  await page.route('https://data.neocomdesk.com/contract-offers/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('index.json')) return json(route, index);
    const typeId = Number(/types\/(\d+)\.json/.exec(url)?.[1]);
    return json(route, typeId === TT.ishtarBlueprint ? rows : []);
  });
}

async function installBlueprints(page: Page) {
  await page.route(new RegExp(`characters/${MIRA.id}/blueprints`), (route) =>
    json(route, [
      ...blueprints(MIRA.id),
      {
        item_id: 3_000_000_999,
        type_id: TT.vexorBlueprint,
        runs: -1,
        material_efficiency: 10,
        time_efficiency: 20,
        quantity: -1,
        location_id: STATIONS.tunttaras,
        location_flag: 'Hangar',
      },
    ])
  );
}

export async function installV20(page: Page): Promise<void> {
  registerPrices();
  await installBlueprints(page);
  await installIndustrySystems(page);
  await installAsks(page);
}

const V20_SCENE: Scene = {
  at: NOW,
  active: 'mira',
  location: { systemId: SYSTEMS.tunttaras, stationId: STATIONS.tunttaras },
  warm: true,
  install: installV20,
  settings: [
    { key: 'sync.marketHub', value: 'jita' },
    {
      key: 'sync.marketHubByCharacter',
      value: Object.fromEntries(CAST.map((c) => [c.id, 'jita'])),
    },
  ],
};

export async function openV20(page: Page, path: string, options: SceneOptions = {}) {
  await openScene(page, path, V20_SCENE, options);
}

export const ACTIVE = MIRA;
