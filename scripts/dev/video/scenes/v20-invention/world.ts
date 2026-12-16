import type { Page, Route } from '@playwright/test';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../../../src/lib/age';
import { ARDEN, CAST, MIRA, STATIONS, SYSTEMS } from '../../world/cast';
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

export type Phase = 'plan' | 'running' | 'delivered';
let phase: Phase = 'plan';
export const setPhase = (next: Phase) => {
  phase = next;
};

const INVENT_SECONDS = (1 * 24 + 21) * 3600 + 32 * 60;
const iso = (ms: number) => new Date(ms).toISOString();

interface ScienceSpec {
  activity: number;
  blueprint: number;
  product?: number;
  runs: number;
  startH: number;
  endH: number;
  status: 'active' | 'ready' | 'delivered';
  successful?: number;
}

function scienceJobs(owner: number, base: number, specs: ScienceSpec[]) {
  return specs.map((spec, index) => ({
    job_id: base + index,
    installer_id: owner,
    activity_id: spec.activity,
    blueprint_id: 3_100_000_000 + base + index,
    blueprint_type_id: spec.blueprint,
    facility_id: STATIONS.tunttaras,
    station_id: STATIONS.tunttaras,
    output_location_id: STATIONS.tunttaras,
    runs: spec.runs,
    start_date: iso(NOW + spec.startH * HOUR_MS),
    end_date: iso(NOW + spec.endH * HOUR_MS),
    status: spec.status,
    cost: 180_000 + index * 9_000,
    licensed_runs: spec.runs,
    ...(spec.product === undefined ? {} : { product_type_id: spec.product }),
    ...(spec.successful === undefined ? {} : { successful_runs: spec.successful }),
  }));
}

const RESEARCH_BPS = [24703, 691, 17479, 3842, 2739, 11288, 2467, 1406];
const research = (count: number, offset: number): ScienceSpec[] =>
  Array.from({ length: count }, (_, i) => ({
    activity: i % 2 === 0 ? 4 : 3,
    blueprint: RESEARCH_BPS[(i + offset) % RESEARCH_BPS.length]!,
    runs: 1,
    startH: -20 - i * 3,
    endH: 60 + i * 9,
    status: 'active' as const,
  }));

const inventStatus = (): 'active' | 'delivered' => (phase === 'delivered' ? 'delivered' : 'active');
const inventEnd = 0.5 + INVENT_SECONDS / 3600;

function inventions(count: number, succeeded: number): ScienceSpec[] {
  return Array.from({ length: count }, (_, i) => ({
    activity: 8,
    blueprint: TT.vexorBlueprint,
    product: TT.ishtarBlueprint,
    runs: 1,
    startH: 0.5,
    endH: inventEnd + i * 0.01,
    status: inventStatus(),
    ...(phase === 'delivered' ? { successful: i < succeeded ? 1 : 0 } : {}),
  }));
}

function extraJobs(characterId: number) {
  if (characterId === MIRA.id) {
    const specs = research(7, 0);
    if (phase !== 'plan') {
      specs.push({
        activity: 5,
        blueprint: TT.vexorBlueprint,
        runs: 9,
        startH: -2.5,
        endH: 0.3,
        status: 'delivered',
      });
      specs.push(...inventions(4, 1));
    }
    return scienceJobs(MIRA.id, 830_000, specs);
  }
  if (characterId === ARDEN.id) {
    const specs = research(6, 3);
    if (phase !== 'plan') specs.push(...inventions(5, 3));
    return scienceJobs(ARDEN.id, 840_000, specs);
  }
  return [];
}

async function installJobs(page: Page) {
  await page.route(/characters\/(\d+)\/industry\/jobs/, (route) => {
    const id = Number(/characters\/(\d+)\//.exec(route.request().url())![1]);
    if (id !== MIRA.id && id !== ARDEN.id) return route.fallback();
    return json(route, extraJobs(id));
  });
}

export async function installV20(page: Page): Promise<void> {
  registerPrices();
  await installBlueprints(page);
  await installJobs(page);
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
