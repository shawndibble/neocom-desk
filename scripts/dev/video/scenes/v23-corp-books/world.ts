import type { Page, Route } from '@playwright/test';
import { CHARACTER_ID } from '../../../../../e2e/support/fixtureData';
import { DAY_MS, HOUR_MS } from '../../../../../src/lib/age';
import { ARDEN, CORPORATION } from '../../world/cast';
import { BASE_PRICE } from '../../world/catalog';
import { openScene, type Scene, type SceneOptions } from '../../world/scene';
import {
  DIVISIONS,
  DIVISION_NAMES,
  FUEL_BLOCK,
  FUEL_BLOCK_PRICE,
  HOME_SYSTEM,
  JOURNAL,
  KILN,
  SCENE_AT,
  STATIONS_V23,
  TRANSACTIONS,
  blocksPerDay,
  servicesOf,
  state,
  when,
} from './data';

BASE_PRICE[FUEL_BLOCK] = FUEL_BLOCK_PRICE;

export const CEO_NAME = 'Arden Kessil';
export const TOVAN = { id: 91_000_001, name: 'Tovan Reyes' };
export const LISK = { id: 91_000_002, name: 'Lisk Tamarin' };

const FIRST = [
  'Ash',
  'Bryn',
  'Cael',
  'Dara',
  'Eryx',
  'Fenn',
  'Gale',
  'Hale',
  'Iven',
  'Jora',
  'Kest',
  'Lyra',
  'Mace',
  'Nova',
  'Orin',
  'Pike',
  'Quin',
  'Rhea',
  'Sable',
  'Teva',
  'Ulan',
  'Vesk',
  'Wren',
  'Xan',
  'Yara',
  'Zeph',
];
const LAST = [
  'Aldren',
  'Brask',
  'Corvane',
  'Dray',
  'Embry',
  'Falke',
  'Garrow',
  'Hollis',
  'Idris',
  'Jaren',
  'Kovik',
  'Larne',
  'Marek',
  'Nolan',
  'Ostry',
  'Pryce',
  'Quill',
  'Rowan',
  'Stroud',
  'Thane',
];

const MEMBER_COUNT = 140;
const memberName = (i: number) =>
  `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]}`;

export interface Member {
  id: number;
  name: string;
  darkDays: number;
}

export const MEMBERS: Member[] = [
  { id: CHARACTER_ID, name: CEO_NAME, darkDays: 0 },
  { id: LISK.id, name: LISK.name, darkDays: 41 },
  ...Array.from({ length: MEMBER_COUNT - 2 }, (_, i) => {
    const dark = i < 30 ? 31 + ((i * 7) % 60) : (i * 3) % 12;
    return { id: 91_100_000 + i, name: memberName(i), darkDays: dark };
  }),
];

const PARTY_IDS = Array.from({ length: 10 }, (_, i) => 90_023_000 + i);
const NAMES = new Map<number, string>([
  [TOVAN.id, TOVAN.name],
  ...MEMBERS.map((m) => [m.id, m.name] as [number, string]),
  ...PARTY_IDS.map(
    (id, i) =>
      [
        id,
        i === 1
          ? 'Vexa Tallin'
          : `${FIRST[(i * 5) % FIRST.length]} ${LAST[(i * 3 + 7) % LAST.length]}`,
      ] as [number, string]
  ),
]);

let openedAt = Date.now();
const json = (route: Route, body: unknown, pages = 1) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': '*',
      'x-pages': String(pages),
      expires: new Date(SCENE_AT + (Date.now() - openedAt) + HOUR_MS).toUTCString(),
    },
    body: JSON.stringify(body),
  });

const track = (m: Member) => ({
  character_id: m.id,
  logon_date: when(m.darkDays + 0.2),
  logoff_date: when(m.darkDays),
  start_date: when(300 + (m.id % 400)),
  ship_type_id: null,
  location_id: null,
});

const rolesBody = () => [
  { character_id: CHARACTER_ID, roles: ['Director', 'Personnel_Manager', 'Station_Manager'] },
  ...(state.liskStripped
    ? []
    : [{ character_id: LISK.id, roles: ['Hangar_Take_3', 'Container_Take_3'] }]),
  ...MEMBERS.slice(40, 43).map((m) => ({ character_id: m.id, roles: ['Accountant'] })),
  ...MEMBERS.slice(43, 46).map((m) => ({ character_id: m.id, roles: ['Hangar_Take_1'] })),
];

const historyBody = () => [
  ...(state.liskStripped
    ? [
        {
          changed_at: when(0.02),
          character_id: LISK.id,
          issuer_id: CHARACTER_ID,
          role_type: 'roles',
          old_roles: ['Hangar_Take_3', 'Container_Take_3'],
          new_roles: [],
        },
      ]
    : []),
  {
    changed_at: when(21),
    character_id: TOVAN.id,
    issuer_id: CHARACTER_ID,
    role_type: 'roles',
    old_roles: ['Director', 'Hangar_Take_3'],
    new_roles: ['Hangar_Take_3'],
  },
];

const structuresBody = () =>
  STATIONS_V23.map((s) => ({
    structure_id: s.id,
    corporation_id: CORPORATION.id,
    system_id: HOME_SYSTEM,
    type_id: s.typeId,
    profile_id: 1,
    name: s.name,
    fuel_expires: new Date(
      SCENE_AT + ((s.blocksPerDay * s.fuelDaysLeft) / blocksPerDay(s)) * DAY_MS
    ).toISOString(),
    reinforce_hour: 18,
    state: 'shield_vulnerable',
    services: servicesOf(s).map(([name, st]) => ({ name, state: st })),
  }));

const jobs = () => {
  const rows: object[] = [];
  const engineering = STATIONS_V23.filter((s) => s.kind === 'engineering');
  for (let i = 0; i < 90; i++) {
    const s = engineering[i % engineering.length]!;
    rows.push({
      job_id: 8_300_000 + i,
      installer_id: MEMBERS[2 + (i % 20)]!.id,
      activity_id: i % 9 === 0 ? 8 : 1,
      blueprint_id: i,
      blueprint_type_id: 1000 + (i % 12),
      blueprint_location_id: s.id,
      output_location_id: s.id,
      facility_id: s.id,
      location_id: s.id,
      runs: 4,
      start_date: when((i * 29) / 90 + 0.2),
      end_date: when((i * 29) / 90 - 0.3),
      status: 'delivered',
      product_type_id: 24692,
    });
  }
  for (let i = 0; i < 14; i++) {
    const s = engineering[i % engineering.length]!;
    rows.push({
      job_id: 8_310_000 + i,
      installer_id: MEMBERS[40 + (i % 8)]!.id,
      activity_id: i % 5 === 0 ? 8 : 1,
      blueprint_id: 500 + i,
      blueprint_type_id: 1000 + (i % 12),
      blueprint_location_id: s.id,
      output_location_id: s.id,
      facility_id: s.id,
      location_id: s.id,
      runs: 6,
      start_date: when(0.3 + (i % 4) * 0.2),
      end_date: new Date(SCENE_AT + (6 + i * 5) * HOUR_MS).toISOString(),
      status: 'active',
      product_type_id: 24692,
    });
  }
  return rows;
};

const FUEL_HANGAR_FOLDER = 9_230_000_001;
const bayAssets = () =>
  STATIONS_V23.map((s, i) => ({
    item_id: 9_230_100_000 + i,
    type_id: FUEL_BLOCK,
    location_id: s.id,
    location_flag: 'StructureFuel',
    location_type: 'item',
    quantity: Math.round(s.blocksPerDay * s.fuelDaysLeft),
    is_singleton: false,
  }));
const assets = () => [
  ...bayAssets(),
  {
    item_id: FUEL_HANGAR_FOLDER,
    type_id: 27,
    location_id: STATIONS_V23[0]!.id,
    location_flag: 'OfficeFolder',
    location_type: 'item',
    quantity: 1,
    is_singleton: true,
  },
  {
    item_id: 9_230_000_002,
    type_id: FUEL_BLOCK,
    location_id: FUEL_HANGAR_FOLDER,
    location_flag: 'CorpSAG3',
    location_type: 'item',
    quantity: 64_000,
    is_singleton: false,
  },
];

const customs = () =>
  Array.from({ length: 8 }, (_, i) => ({
    office_id: 1_041_000_000_000 + i,
    system_id: HOME_SYSTEM,
    reinforce_exit_start: 18,
    reinforce_exit_end: 19,
    allow_alliance_access: true,
    allow_access_with_standings: true,
    standing_level: 'neutral',
    corporation_tax_rate: 0.02,
    alliance_tax_rate: 0.04,
    excellent_standing_tax_rate: 0.05,
    good_standing_tax_rate: 0.06,
    neutral_standing_tax_rate: 0.08,
    bad_standing_tax_rate: 0.1,
    terrible_standing_tax_rate: 0.12,
  }));

export async function installKilnCorp(page: Page): Promise<void> {
  openedAt = Date.now();
  await page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/(latest|dev|v\d+)\//, '/').replace(/\/$/, '');
    const corp = `/corporations/${CORPORATION.id}`;
    if (path === '/universe/names' && request.method() === 'POST') {
      const ids = JSON.parse(request.postData() ?? '[]') as number[];
      if (ids.some((id) => NAMES.has(id) || id === CORPORATION.id))
        return json(
          route,
          ids.map((id) =>
            id === CORPORATION.id
              ? { id, name: KILN.name, category: 'corporation' }
              : { id, name: NAMES.get(id) ?? `Pilot ${id}`, category: 'character' }
          )
        );
      return route.fallback();
    }
    if (path === corp)
      return json(route, {
        name: KILN.name,
        ticker: KILN.ticker,
        ceo_id: CHARACTER_ID,
        creator_id: CHARACTER_ID,
        member_count: MEMBERS.length,
        tax_rate: 0.1,
        date_founded: when(900),
        home_station_id: 60008494,
        description: '',
      });
    if (path === `/characters/${CHARACTER_ID}`) return route.fallback();
    if (path === `/characters/${CHARACTER_ID}/roles`)
      return json(route, { roles: ['Director', 'Personnel_Manager', 'Station_Manager'] });
    if (path === `${corp}/members`)
      return json(
        route,
        MEMBERS.map((m) => m.id)
      );
    if (path === `${corp}/membertracking`) return json(route, MEMBERS.map(track));
    if (path === `${corp}/roles`) return json(route, rolesBody());
    if (path === `${corp}/roles/history`) return json(route, historyBody());
    if (path === `${corp}/titles` || path === `${corp}/members/titles`) return json(route, []);
    if (path === `${corp}/structures`) return json(route, structuresBody());
    if (path === `${corp}/industry/jobs`) return json(route, jobs());
    if (path === `${corp}/wallets`) return json(route, DIVISIONS);
    if (path === `${corp}/divisions`) return json(route, DIVISION_NAMES);
    if (path === `${corp}/wallets/1/journal`) return json(route, JOURNAL);
    if (path === `${corp}/wallets/1/transactions`) return json(route, TRANSACTIONS);
    if (/\/wallets\/\d\/(journal|transactions)$/.test(path.replace(corp, '')))
      return json(route, []);
    if (path === `${corp}/assets`) return json(route, assets());
    if (path === `${corp}/assets/names`) return json(route, []);
    if (path === `${corp}/customs_offices`) return json(route, customs());
    if (path === `${corp}/orders`) return json(route, []);
    if (path === `${corp}/contracts`) return json(route, []);
    if (path === `${corp}/blueprints`) return json(route, []);
    if (path === `${corp}/starbases`) return json(route, []);
    if (path === `${corp}/structures/skyhooks`) return json(route, { skyhooks: [] });
    if (path === `${corp}/structures/sovereignty-hubs`)
      return json(route, { sovereignty_hubs: [] });
    if (path === '/sovereignty/systems') return json(route, { solar_systems: [] });
    if (path === `/corporation/${CORPORATION.id}/mining/extractions`)
      return json(
        route,
        STATIONS_V23.filter((s) => s.kind === 'refinery').map((s, i) => ({
          structure_id: s.id,
          moon_id: 40_000_000 + i,
          extraction_start_time: when(10 + i * 9),
          chunk_arrival_time: new Date(SCENE_AT + (18 - i * 9) * DAY_MS).toISOString(),
          natural_decay_time: new Date(
            SCENE_AT + (18 - i * 9) * DAY_MS + 3 * HOUR_MS
          ).toISOString(),
        }))
      );
    if (path === `/corporation/${CORPORATION.id}/mining/observers`) return json(route, []);
    return route.fallback();
  });
}

export const KILN_SCENE: Scene = {
  at: SCENE_AT,
  active: ARDEN,
  overview: false,
  warm: false,
  install: installKilnCorp,
};

export async function openKiln(
  page: Page,
  path: string,
  options: SceneOptions & { players?: boolean } = {}
): Promise<void> {
  const { players, ...rest } = options;
  if (!players) return openScene(page, path, KILN_SCENE, rest);
  const { installEmulatorPorts, installMint } = await import('../../world/firebaseRoutes');
  const { emulatorPorts } = await import('../../world/firebase');
  const { installTaxBookCall, seedKilnBook } = await import('./seed');
  await seedKilnBook();
  await installEmulatorPorts(page, emulatorPorts(process.env));
  await installMint(page, { [ARDEN.id]: ARDEN.ownerHash });
  await installTaxBookCall(page);
  return openScene(page, path, KILN_SCENE, rest);
}

export const takeResearchOffline = () => {
  state.researchOffline = true;
};

export const stripLisk = () => {
  state.liskStripped = true;
};

export { HOUR_MS, blocksPerDay };

export const boardLayout = (
  widgets: { kind: string; size: 'S' | 'M' | 'L' | 'F'; view?: string; show?: string }[]
) => ({
  key: 'sync.corpOverviewLayout',
  value: {
    version: 1,
    widgets: widgets.map((w, i) => ({
      id: `w${i}`,
      scope: 'header',
      view: w.view ?? 'table',
      ...w,
    })),
  },
});

export const MONEY_BOARD = boardLayout([
  { kind: 'corpWallet', size: 'L', view: 'chart', show: 'flow' },
  { kind: 'corpWallet', size: 'L', view: 'chart', show: 'sources' },
  { kind: 'corpCustomsOffices', size: 'F' },
  { kind: 'corpJobs', size: 'F' },
]);

export const STOCK_TARGET = {
  key: 'sync.corpStockTargets',
  value: { [CORPORATION.id]: { [FUEL_BLOCK]: 120_000 } },
};

export const JOBS_BOARD = boardLayout([{ kind: 'corpJobs', size: 'F' }]);
