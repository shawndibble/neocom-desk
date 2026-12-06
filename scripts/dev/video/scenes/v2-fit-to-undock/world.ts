import { readFileSync } from 'node:fs';
import type { Page, Route } from '@playwright/test';
import { DAY_MS, MINUTE_MS } from '../../../../../src/lib/age';
import { ARDEN } from '../../world/cast';
import { SKILLS, SP_AT, characterSkills } from '../../world/skills';
import { bookAt } from '../../world/market';
import { characterAssets } from '../../world/assets';
import { worldNow } from '../../world/clock';
import { openScene, type Scene, type SceneOptions } from '../../world/scene';
import {
  APORULIE,
  ATTACKER_SHIPS,
  CALDARI_NAVY,
  DODIXIE,
  GATES,
  KILLS,
  LOWERED_SKILLS,
  NAMES,
  NOW,
  SEYLLIN,
  VICTIMS,
  YONA,
  YONA_HANGAR,
  YONA_STATION,
  type FakeKill,
} from './data';

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };
const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { ...ACAO, 'x-pages': '1' },
    body: JSON.stringify(body),
  });

const publicData = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(`../../../../../public/data/${file}`, import.meta.url), 'utf8'));
const SYSTEM_ROWS =
  publicData<{ id: number; name: string; security: number; regionId: number }[]>(
    'market/systems.json'
  );
const TYPE_ROWS = publicData<Record<string, { name: string }>>('types.json');
const typeByName = (name: string): number => {
  const id = Object.entries(TYPE_ROWS).find(([, row]) => row.name === name)?.[0];
  if (!id) throw new Error(`no type ${name}`);
  return Number(id);
};

export const waypointCalls: string[] = [];

const esi = (path: string) =>
  new RegExp(`^https://esi\\.evetech\\.net/(?:[^/]+/)?${path}/?(?:\\?.*)?$`);

async function installLoweredSkills(page: Page): Promise<void> {
  const byName = new Map(SKILLS.map((skill) => [skill.name, skill]));
  await page.route(esi(`characters/${ARDEN.id}/attributes`), (route) =>
    json(route, {
      intelligence: 21,
      memory: 17,
      perception: 27,
      willpower: 27,
      charisma: 17,
      bonus_remaps: 1,
      last_remap_date: new Date(worldNow() - 212 * DAY_MS).toISOString(),
    })
  );
  await page.route(esi(`characters/${ARDEN.id}/skills`), (route) => {
    const base = characterSkills(ARDEN.id);
    const skills = base.skills
      .map((entry) => {
        const def = SKILLS.find((skill) => skill.typeID === entry.skill_id)!;
        const level = LOWERED_SKILLS[def.name];
        if (level === undefined) return entry;
        return {
          ...entry,
          trained_skill_level: level,
          active_skill_level: level,
          skillpoints_in_skill: Math.round(SP_AT[level]! * byName.get(def.name)!.rank),
        };
      })
      .filter((entry) => entry.trained_skill_level > 0);
    return json(route, { ...base, skills });
  });
}

const offer = (id: number, type: number, lp: number, isk: number, qty = 1) => ({
  offer_id: id,
  type_id: type,
  quantity: qty,
  lp_cost: lp,
  isk_cost: isk,
  required_items: [] as { quantity: number; type_id: number }[],
});
const NAVY_OFFERS = [
  offer(90101, 13249, 1_100, 150_000),
  offer(90102, 3137, 2_400, 320_000),
  offer(90103, 3125, 1_700, 210_000),
  offer(90104, 27092, 900, 110_000),
  offer(90201, 27441, 1_200, 400_000, 500),
  offer(90202, 27361, 500, 150_000, 500),
  offer(90203, 17498, 8_000, 800_000),
  offer(90204, 15681, 6_000, 600_000),
  offer(90205, 31930, 7_500, 750_000),
];

async function installLpStores(page: Page): Promise<void> {
  await page.route(esi(`characters/${ARDEN.id}/loyalty/points`), (route) =>
    json(route, [{ corporation_id: CALDARI_NAVY, loyalty_points: 184_000 }])
  );
  await page.route(esi('loyalty/stores/(\\d+)/offers'), (route) => {
    const corporation = Number(/stores\/(\d+)\//.exec(route.request().url())?.[1]);
    return json(route, corporation === CALDARI_NAVY ? NAVY_OFFERS : []);
  });
}

function killBody(kill: FakeKill, index: number) {
  const [victimShip, victimPilot] = VICTIMS[kill.victim % VICTIMS.length]!;
  const attackers = Array.from({ length: kill.attackers }, (_, n) => ({
    character_id: 93_000_001 + ((index + n) % 4),
    corporation_id: 93_100_001,
    alliance_id: 93_200_001,
    ship_type_id: typeByName(ATTACKER_SHIPS[(index + n) % ATTACKER_SHIPS.length]!),
    weapon_type_id: 2873,
    damage_done: 800 + n * 130,
    final_blow: n === 0,
    security_status: -4.2,
  }));
  return {
    killmail_id: 129_400_000 + index,
    killmail_time: new Date(worldNow() - kill.ageMin * MINUTE_MS).toISOString(),
    solar_system_id: SEYLLIN,
    victim: {
      character_id: victimPilot,
      corporation_id: 93_100_002,
      ship_type_id: typeByName(victimShip),
      damage_taken: 3200 + index * 11,
    },
    attackers,
    zkb: {
      locationID: kill.gate,
      hash: `v2hash${index}`,
      totalValue: 21_000_000 + ((index * 7_310_000) % 120_000_000),
      npc: false,
    },
  };
}

const SEYLLIN_REGION = SYSTEM_ROWS.find((row) => row.id === SEYLLIN)!.regionId;
const GROUPS: Record<number, string> = {
  420: 'Destroyer',
  419: 'Combat Battlecruiser',
  541: 'Interdictor',
  31: 'Shuttle',
};

async function installDanger(page: Page): Promise<void> {
  await page.route('https://zkillboard.com/api/**', (route) => {
    const url = route.request().url();
    const region = /regionID\/(\d+)\/pastSeconds\/(\d+)/.exec(url);
    const system = /systemID\/(\d+)\/pastSeconds\/(\d+)/.exec(url);
    const match = region ?? system;
    if (!match) return json(route, []);
    if (region && /page\/[2-9]/.test(url)) return json(route, []);
    const past = Number(match[2]) * 1000;
    const inScope = region ? Number(region[1]) === SEYLLIN_REGION : Number(system![1]) === SEYLLIN;
    return json(
      route,
      inScope
        ? KILLS.flatMap((kill, index) =>
            kill.ageMin * MINUTE_MS <= past ? [killBody(kill, index)] : []
          )
        : []
    );
  });
  await page.route(esi('universe/system_kills'), (route) =>
    json(route, [
      { system_id: SEYLLIN, ship_kills: 3, pod_kills: 0, npc_kills: 6 },
      { system_id: APORULIE, ship_kills: 0, pod_kills: 0, npc_kills: 12 },
      { system_id: DODIXIE, ship_kills: 0, pod_kills: 0, npc_kills: 4 },
    ])
  );
  await page.route(esi('universe/system_jumps'), (route) =>
    json(
      route,
      SYSTEM_ROWS.filter((row) => row.regionId === 10000064 || row.regionId === 10000032).map(
        (row) => ({ system_id: row.id, ship_jumps: row.id === SEYLLIN ? 96 : 12 + (row.id % 70) })
      )
    )
  );
  await page.route(esi('universe/stargates/(\\d+)'), (route) => {
    const gate = GATES.get(Number(/stargates\/(\d+)/.exec(route.request().url())![1]));
    if (!gate) return route.fallback();
    return json(route, {
      stargate_id: 0,
      name: gate.name,
      system_id: gate.system,
      type_id: 16,
      position: { x: 0, y: 0, z: 0 },
      destination: { stargate_id: 1, system_id: gate.to },
    });
  });
  await page.route(esi('universe/names'), (route) => {
    const ids = JSON.parse(route.request().postData() ?? '[]') as number[];
    if (ids.length === 0 || !ids.every((id) => NAMES.has(id))) return route.fallback();
    return json(
      route,
      ids.map((id) => ({ id, ...NAMES.get(id)! }))
    );
  });
  await page.route(esi('universe/groups/(\\d+)'), (route) => {
    const id = Number(/groups\/(\d+)/.exec(route.request().url())![1]);
    if (!GROUPS[id]) return route.fallback();
    return json(route, {
      group_id: id,
      name: GROUPS[id],
      category_id: 6,
      published: true,
      types: [],
    });
  });
  await page.route(esi('ui/autopilot/waypoint'), (route) => {
    waypointCalls.push(new URL(route.request().url()).search);
    return route.fulfill({ status: 204, headers: ACAO });
  });
}

async function installHekBook(page: Page): Promise<void> {
  await page.route(esi('markets/10000042/orders'), (route) => {
    const url = new URL(route.request().url());
    const typeId = Number(url.searchParams.get('type_id'));
    const side = url.searchParams.get('order_type') ?? 'all';
    return json(
      route,
      !typeId
        ? []
        : bookAt(60005686, typeId).filter(
            (order) => side === 'all' || (side === 'buy') === order.is_buy_order
          )
    );
  });
}

async function installYonaHangar(page: Page): Promise<void> {
  const extra = YONA_HANGAR.map(([name, quantity], index) => ({
    item_id: 2_090_000_001 + index,
    type_id: typeByName(name),
    quantity,
    location_id: YONA_STATION,
    location_type: 'station',
    location_flag: 'Hangar',
    is_singleton: false,
  }));
  await page.route(esi(`characters/${ARDEN.id}/assets`), (route) =>
    route.request().method() === 'GET'
      ? json(route, [...characterAssets(ARDEN.id), ...extra])
      : route.fallback()
  );
}

const V2_SCENE: Scene = {
  at: NOW,
  location: { systemId: YONA, stationId: YONA_STATION },
  settings: [
    { key: 'sync.loyaltyLpValue', value: 1_500 },
    { key: 'sync.routePreference', value: 'shortest' },
    {
      key: 'appraisalMinusOwned',
      value: { enabled: false, stationId: YONA_STATION, everywhere: false },
    },
  ],
  install: async (page) => {
    await installLoweredSkills(page);
    await installLpStores(page);
    await installDanger(page);
    await installHekBook(page);
    await installYonaHangar(page);
  },
};

export function openV2(page: Page, path: string, options: SceneOptions = {}): Promise<void> {
  return openScene(page, path, V2_SCENE, options);
}
