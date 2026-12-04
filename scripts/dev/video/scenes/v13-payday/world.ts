import { readFileSync } from 'node:fs';
import type { Page, Route } from '@playwright/test';
import type { SeededWidget } from '../../../../../e2e/support/authSeed';
import { DAY_MS } from '../../../../../src/lib/age';
import * as social from '../../../sandbox/socialEsi';
import { ARDEN, CAST, CORPORATION, ALLIANCE, NPC } from '../../world/cast';
import { characterSkills, characterSkillQueue } from '../../world/skills';
import { aggregate, bookAt, fairPrice, type BookOrder, tick4 } from '../../world/market';
import { openScene, type Scene, type SceneOptions } from '../../world/scene';
import { putRows } from '../../world/seed';
import { buildBooks } from './books';
import {
  AGENT,
  AMARR,
  CAST_IDS,
  EMPEROR_ID,
  FACTION,
  KHANID_CORP_ID,
  KHANID_PRIME,
  NOW,
  NPC_CORP,
  NPC_SHIP_TYPES,
  SCC_ID,
  TT,
  TUESDAY,
  WALLET_NOW,
  CONCORD_ID,
  dayStartMs,
  nameOfType,
  registerPrices,
} from './data';
import {
  CONTRACT,
  DRAKE_FIT,
  NEEDS_YOU_TYPE,
  NEEDS_YOU_UNDERCUT,
  ORDER_SPECS,
  assetNameRows,
  characterAssetRows,
  characterOrderRows,
  orderPrice,
} from './holdings';
import { snapshotRows } from './snapshots';
import { LOSS_AT, PAYOUT_AT } from './books';
import { ARDEN_SHIPS } from './data';

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };
const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { ...ACAO, 'x-pages': '1' },
    body: JSON.stringify(body),
  });

const data = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(`../../../../../public/data/${file}`, import.meta.url), 'utf8'));
const GROUP_NAMES = data<Record<string, string>>('groupNames.json');
const TYPE_ROWS =
  data<Record<string, { name: string; groupID: number; volume?: number }>>('types.json');
const STATION_ROWS = new Map(
  data<{ id: number; name: string }[]>('market/stations.json').map((row) => [row.id, row.name])
);
const SYSTEM_ROWS = new Map(
  data<{ id: number; name: string }[]>('market/systems.json').map((row) => [row.id, row.name])
);

const FIXED_NAMES = new Map<number, { name: string; category: string }>([
  [AGENT.ahtamaa.id, { name: AGENT.ahtamaa.name, category: 'character' }],
  [AGENT.katitera.id, { name: AGENT.katitera.name, category: 'character' }],
  [AGENT.palephia.id, { name: AGENT.palephia.name, category: 'character' }],
  [CONCORD_ID, { name: NPC.concord.name, category: 'corporation' }],
  [SCC_ID, { name: NPC.scc.name, category: 'corporation' }],
  [EMPEROR_ID, { name: 'Emperor Family', category: 'corporation' }],
  [KHANID_CORP_ID, { name: NPC_CORP.khanidInnovation.name, category: 'corporation' }],
  [NPC_CORP.bloodRaiders.id, { name: NPC_CORP.bloodRaiders.name, category: 'corporation' }],
  [FACTION.amarr.id, { name: FACTION.amarr.name, category: 'faction' }],
  [FACTION.khanid.id, { name: FACTION.khanid.name, category: 'faction' }],
  [FACTION.bloodRaider.id, { name: FACTION.bloodRaider.name, category: 'faction' }],
]);

function nameOf(id: number): { name: string; category: string } {
  const fixed = FIXED_NAMES.get(id);
  if (fixed) return fixed;
  const cast = CAST.find((member) => member.id === id);
  if (cast) return { name: cast.name, category: 'character' };
  if (id === CORPORATION.id) return { name: CORPORATION.name, category: 'corporation' };
  if (id === ALLIANCE.id) return { name: ALLIANCE.name, category: 'alliance' };
  const station = STATION_ROWS.get(id);
  if (station) return { name: station, category: 'station' };
  const system = SYSTEM_ROWS.get(id);
  if (system) return { name: system, category: 'solar_system' };
  const fromSocial = social.nameFor(id);
  if (fromSocial) return fromSocial;
  const type = TYPE_ROWS[String(id)];
  if (type && id < 200_000) return { name: type.name, category: 'inventory_type' };
  return { name: `Unknown ${id}`, category: 'character' };
}

export const RAVEN_FIT = {
  fitting_id: 880_100_201,
  name: 'Raven L3 Missions',
  description: '',
  ship_type_id: TT.raven,
  items: [
    ...Array.from({ length: 6 }, (_, i) => ({ flag: `HiSlot${i}`, quantity: 1, type_id: TT.cml2 })),
    ...Array.from({ length: 2 }, (_, i) => ({
      flag: `MedSlot${i}`,
      quantity: 1,
      type_id: TT.lse2,
    })),
    ...Array.from({ length: 2 }, (_, i) => ({
      flag: `MedSlot${i + 2}`,
      quantity: 1,
      type_id: TT.mshII,
    })),
    { flag: 'MedSlot4', quantity: 1, type_id: TT.sensorBooster2 },
    { flag: 'MedSlot5', quantity: 1, type_id: TT.warpScrambler2 },
    ...Array.from({ length: 3 }, (_, i) => ({ flag: `LoSlot${i}`, quantity: 1, type_id: TT.bcs2 })),
    { flag: 'LoSlot3', quantity: 1, type_id: TT.dcu2 },
    { flag: 'LoSlot4', quantity: 1, type_id: TT.nanofiber2 },
    ...Array.from({ length: 2 }, (_, i) => ({
      flag: `RigSlot${i}`,
      quantity: 1,
      type_id: TT.lcdfe2,
    })),
    { flag: 'RigSlot2', quantity: 1, type_id: TT.lcdfp2 },
    { flag: 'Cargo', quantity: 1500, type_id: TT.scourgeFuryCM },
  ],
};

export const DRAKE_FITTING = {
  fitting_id: 880_100_202,
  name: 'Drake L3 Missions',
  description: '',
  ship_type_id: TT.drake,
  items: [
    ...DRAKE_FIT.map(([type_id, flag]) => ({ flag, quantity: 1, type_id })),
    { flag: 'Cargo', quantity: 2400, type_id: TT.scourgeFuryHM },
  ],
};

export const STANDINGS = [
  { from_id: NPC_CORP.khanidInnovation.id, from_type: 'npc_corp', standing: 4.92 },
  { from_id: FACTION.amarr.id, from_type: 'faction', standing: 2.38 },
  { from_id: FACTION.khanid.id, from_type: 'faction', standing: 3.17 },
  { from_id: FACTION.bloodRaider.id, from_type: 'faction', standing: -4.06 },
  { from_id: NPC_CORP.bloodRaiders.id, from_type: 'npc_corp', standing: -3.21 },
  { from_id: AGENT.ahtamaa.id, from_type: 'agent', standing: 5.43 },
  { from_id: AGENT.palephia.id, from_type: 'agent', standing: 1.12 },
];

const WITHOUT_SOCIAL = new Set([3359, 3357, 3361, 3355]);

const lossItems = DRAKE_FIT.map(([typeId, flag], index) => {
  const bases: Record<string, number> = { HiSlot: 27, MedSlot: 19, LoSlot: 11, RigSlot: 92 };
  const match = /^([A-Za-z]+)(\d+)$/.exec(flag)!;
  const dropped = index % 4 === 1 ? 1 : 0;
  return {
    item_type_id: typeId,
    flag: bases[match[1]!]! + Number(match[2]),
    quantity_destroyed: 1 - dropped,
    quantity_dropped: dropped,
    singleton: 0,
  };
});

export const LOSS_KILLMAIL = {
  killmail_id: 128_640_117,
  killmail_time: new Date(LOSS_AT).toISOString().replace('.000Z', 'Z'),
  solar_system_id: KHANID_PRIME.systemId,
  zkb: { hash: '5d3a9b1e7c40f268ab13d77e90c2f4aa8e10b6c3', totalValue: 53_880_000.0 },
  victim: {
    character_id: ARDEN.id,
    corporation_id: CORPORATION.id,
    alliance_id: ALLIANCE.id,
    ship_type_id: TT.drake,
    damage_taken: 31_204,
    items: [
      ...lossItems,
      { item_type_id: TT.scourgeFuryHM, flag: 5, quantity_destroyed: 640, singleton: 0 },
    ],
  },
  attackers: [
    {
      character_id: 0,
      corporation_id: NPC_CORP.bloodRaiders.id,
      faction_id: FACTION.bloodRaider.id,
      ship_type_id: NPC_SHIP_TYPES[2].id,
      damage_done: 31_204,
      final_blow: true,
      security_status: 0,
    },
  ],
};

async function installSde(page: Page): Promise<void> {
  await page.route('https://sde.evetech.net/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const cors = { 'access-control-allow-origin': '*' };
    const reply = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(body),
      });
    if (pathname === '/tranquility/latest/') return reply({ release: '20261101T000000Z' });
    const match = /^\/tranquility\/[^/]+\/(\w+)\/(\d+)\.json$/.exec(pathname);
    if (!match) return reply({ error: 'Not found' }, 404);
    const id = Number(match[2]);
    switch (match[1]) {
      case 'types': {
        const npc = NPC_SHIP_TYPES.find((entry) => entry.id === id);
        if (npc)
          return reply({
            typeID: id,
            name: { en: npc.name },
            description: { en: '' },
            groupID: npc.groupId,
            published: true,
          });
        const row = TYPE_ROWS[String(id)];
        if (!row) return reply({ error: 'Not found' }, 404);
        return reply({
          typeID: id,
          name: { en: row.name },
          description: { en: '' },
          groupID: row.groupID,
          published: true,
          volume: row.volume,
        });
      }
      case 'typeDogma':
        return reply({ typeID: id, dogmaAttributes: [], dogmaEffects: [] });
      case 'groups': {
        const name = GROUP_NAMES[String(id)];
        if (!name) return reply({ error: 'Not found' }, 404);
        return reply({ groupID: id, name: { en: name }, categoryID: 11, published: true });
      }
      case 'mapSolarSystems': {
        const name = SYSTEM_ROWS.get(id);
        return name
          ? reply({ solarSystemID: id, name: { en: name } })
          : reply({ error: 'Not found' }, 404);
      }
      default:
        return reply({ error: 'Not found' }, 404);
    }
  });
}

async function installZkill(page: Page): Promise<void> {
  await page.route('https://zkillboard.com/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const cors = { 'access-control-allow-origin': '*' };
    const reply = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(body),
      });
    const losses = /^\/api\/losses\/characterID\/(\d+)\/?$/.exec(pathname);
    if (losses) return reply(Number(losses[1]) === ARDEN.id ? [LOSS_KILLMAIL] : []);
    if (/^\/api\/kills\/characterID\/\d+\/?$/.test(pathname)) return reply([]);
    return reply([]);
  });
}

export function bookV13(stationId: number, typeId: number): BookOrder[] {
  const book = bookAt(stationId, typeId);
  if (stationId === AMARR.stationId && typeId === NEEDS_YOU_TYPE) {
    const mine = ORDER_SPECS.find((spec) => spec.typeId === typeId && !spec.buy)!;
    const base = book[0]!;
    book.push({
      ...base,
      order_id: 7_100_000_777,
      is_buy_order: false,
      price: tick4(orderPrice(mine) * NEEDS_YOU_UNDERCUT),
      volume_total: 400,
      volume_remain: 310,
    });
  }
  return book;
}

async function installMarket(page: Page): Promise<void> {
  await page.route('https://market.fuzzwork.co.uk/**', async (route) => {
    const url = new URL(route.request().url());
    const station = Number(url.searchParams.get('station'));
    const types = (url.searchParams.get('types') ?? '').split(',').map(Number).filter(Boolean);
    if (station !== AMARR.stationId || !types.includes(NEEDS_YOU_TYPE)) return route.fallback();
    const out: Record<string, unknown> = {};
    for (const typeId of types) out[String(typeId)] = aggregate(bookV13(station, typeId));
    return json(route, out);
  });
  await page.route(
    /https:\/\/esi\.evetech\.net\/[^?]*\/markets\/10000043\/orders\//,
    async (route) => {
      const url = new URL(route.request().url());
      const typeId = Number(url.searchParams.get('type_id'));
      if (typeId !== NEEDS_YOU_TYPE) return route.fallback();
      const side = url.searchParams.get('order_type') ?? 'all';
      return json(
        route,
        bookV13(AMARR.stationId, typeId)
          .map((order) => ({ ...order, issued: order.issued }))
          .filter((order) => side === 'all' || (side === 'buy') === order.is_buy_order)
      );
    }
  );
}

async function installEsi(page: Page): Promise<void> {
  await page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fallback();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    const method = request.method();
    if (path === '/universe/names' && method === 'POST') {
      const ids = JSON.parse(request.postData() ?? '[]') as number[];
      return json(
        route,
        ids.map((id) => ({ id, ...nameOf(id) }))
      );
    }
    if (path === '/characters/affiliation' && method === 'POST') {
      const ids = JSON.parse(request.postData() ?? '[]') as number[];
      if (ids.every((id) => FIXED_NAMES.has(id) || (id >= 3_000_000 && id < 4_000_000)))
        return json(
          route,
          ids.map((id) => ({ character_id: id, corporation_id: NPC_CORP.khanidInnovation.id }))
        );
      return route.fallback();
    }
    const match = /^\/characters\/(\d+)(?:\/(.*))?$/.exec(path);
    if (!match) return route.fallback();
    const characterId = Number(match[1]);
    if (!(CAST_IDS as readonly number[]).includes(characterId)) return route.fallback();
    const rest = (match[2] ?? '').replace(/\/$/, '');
    const arden = characterId === ARDEN.id;
    switch (rest) {
      case 'wallet':
        return json(route, WALLET_NOW[characterId]);
      case 'wallet/journal':
        return json(route, buildBooks(characterId).journal);
      case 'wallet/transactions':
        return json(route, buildBooks(characterId).transactions);
      case 'orders':
        return json(route, characterOrderRows(characterId));
      case 'orders/history':
        return json(route, []);
      case 'assets':
        return json(route, characterAssetRows(characterId));
      case 'assets/names':
        return json(
          route,
          method === 'POST' ? assetNameRows(JSON.parse(request.postData() ?? '[]')) : []
        );
      case 'location':
        return arden
          ? json(route, {
              solar_system_id: KHANID_PRIME.systemId,
              station_id: KHANID_PRIME.stationId,
            })
          : route.fallback();
      case 'ship':
        return arden
          ? json(route, {
              ship_item_id: ARDEN_SHIPS.newDrake.itemId,
              ship_name: ARDEN_SHIPS.newDrake.name,
              ship_type_id: TT.drake,
            })
          : route.fallback();
      case 'skills': {
        if (!arden) return route.fallback();
        const skills = characterSkills(characterId);
        return json(route, {
          ...skills,
          skills: [
            ...skills.skills.filter((skill) => !WITHOUT_SOCIAL.has(skill.skill_id)),
            {
              skill_id: 3359,
              trained_skill_level: 3,
              active_skill_level: 3,
              skillpoints_in_skill: 24_000,
            },
          ],
        });
      }
      case 'skillqueue':
        return json(route, characterSkillQueue(characterId));
      case 'standings':
        return json(route, arden ? STANDINGS : []);
      case 'fittings':
        return json(route, arden ? [RAVEN_FIT, DRAKE_FITTING] : []);
      case 'contracts': {
        if (!arden) return route.fallback();
        const issued = NOW - CONTRACT.startedDaysAgo * DAY_MS;
        return json(route, [
          {
            contract_id: CONTRACT.id,
            issuer_id: ARDEN.id,
            issuer_corporation_id: CORPORATION.id,
            assignee_id: CAST_IDS[1],
            acceptor_id: 0,
            availability: 'personal',
            for_corporation: false,
            type: 'item_exchange',
            status: 'outstanding',
            title: 'Shield extenders',
            price: 12_000_000,
            reward: 0,
            volume: 60,
            date_issued: new Date(issued).toISOString(),
            date_expired: new Date(issued + 14 * DAY_MS).toISOString(),
            start_location_id: AMARR.stationId,
            end_location_id: AMARR.stationId,
          },
        ]);
      }
      default:
        if (arden && new RegExp(`^contracts/${CONTRACT.id}/items$`).test(rest))
          return json(route, [
            {
              record_id: 9_100_001,
              type_id: CONTRACT.typeId,
              quantity: CONTRACT.quantity,
              is_included: true,
              is_singleton: false,
            },
          ]);
        return route.fallback();
    }
  });
}

export async function installV13(page: Page): Promise<void> {
  registerPrices();
  await installSde(page);
  await installZkill(page);
  await installMarket(page);
  await installEsi(page);
}

export const BOARD_START: readonly SeededWidget[] = [
  { kind: 'training', size: 'M' },
  { kind: 'location', size: 'S' },
  { kind: 'orders', size: 'M' },
  { kind: 'industry', size: 'M' },
  { kind: 'comingUp', size: 'M' },
  { kind: 'mail', size: 'M' },
];

export interface V13Options extends Omit<SceneOptions, 'active'> {
  walletRange?: '7' | '30' | '90';
}

const V13_SCENE: Scene = {
  at: NOW,
  location: { systemId: KHANID_PRIME.systemId, stationId: KHANID_PRIME.stationId },
  overview: BOARD_START,
  warm: true,
  openAt: './characters',
  install: installV13,
  settings: [
    { key: 'sync.marketHub', value: 'amarr' },
    {
      key: 'sync.marketHubByCharacter',
      value: Object.fromEntries(CAST.map((c) => [c.id, 'amarr'])),
    },
  ],
  afterOpen: async (page, path) => {
    await seedSnapshots(page);
    await page.goto(path);
  },
};

export async function seedSnapshots(page: Page): Promise<void> {
  const { snapshots, locations } = snapshotRows();
  await putRows(page, 'netWorthSnapshots', snapshots, { clear: true });
  await putRows(page, 'netWorthAssetLocations', locations, { clear: true });
}

export async function openV13(page: Page, path: string, options: V13Options = {}): Promise<void> {
  const { walletRange, settings, ...rest } = options;
  await openScene(
    page,
    path,
    {
      ...V13_SCENE,
      settings: [...(V13_SCENE.settings ?? []), { key: 'walletRange', value: walletRange ?? '30' }],
    },
    { ...rest, settings }
  );
}

export const TUESDAY_DAY_START = dayStartMs(TUESDAY);
export const NAME_OF_LOSS_SHIP = nameOfType(TT.drake);
export const PAYOUT_TIME = PAYOUT_AT;
export const KHANID_BASE_PRICE = fairPrice(KHANID_PRIME.stationId, TT.drake);
