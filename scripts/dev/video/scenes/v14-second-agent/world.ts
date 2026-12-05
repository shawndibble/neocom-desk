import type { Page, Route } from '@playwright/test';
import { CORS } from '../../world/firebaseRoutes';
import { ARDEN, MIRA, TOBIN, CAST, CAST_IDS } from '../../world/cast';
import { characterSkills } from '../../world/skills';
import { characterAssets } from '../../world/assets';
import { T } from '../../world/catalog';
import { openScene, type SceneOptions } from '../../world/scene';
import { setSetting } from '../../world/seed';
import {
  AGENT_FILE,
  BUSY_KILLS,
  GATES,
  GATE_KILL_AGE_MS,
  MIMIME_HOSTNI_GATE,
  NPC_CORPS,
  QUIET_ROUTE,
  RAVEN,
  SOCIAL_SKILL_IDS,
  STANDINGS,
  STARGATES,
  STATION,
  STATION_NAME,
  SYSTEM_NAME,
  SYSTEM_ROWS,
  SYS,
  phaseStart,
  type Phase,
} from './data';

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };
export const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { ...ACAO, 'x-pages': '1' },
    body: JSON.stringify(body),
  });

export const esiLog: { method: string; path: string; query: string }[] = [];

const hash = (n: number): number => {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) % 1000;
};

const bySystem = new Map(SYSTEM_ROWS.map((row) => [row.id, row]));
const nameToId = new Map(SYSTEM_ROWS.map((row) => [row.name, row.id]));

function distancesFrom(origin: number): Map<number, number> {
  const dist = new Map<number, number>([[origin, 0]]);
  const queue = [origin];
  for (let head = 0; head < queue.length; head += 1) {
    const at = queue[head]!;
    for (const next of GATES[String(at)] ?? []) {
      if (!dist.has(next)) {
        dist.set(next, dist.get(at)! + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

const FROM_HOME = distancesFrom(SYS.khanidPrime);
const QUIET = new Set<number>(QUIET_ROUTE);

export function systemKillsFeed() {
  const busy = new Map(
    Object.entries(BUSY_KILLS).map(([name, v]) => [nameToId.get(name)!, v] as const)
  );
  const rows: { system_id: number; ship_kills: number; npc_kills: number; pod_kills: number }[] =
    [];
  for (const system of SYSTEM_ROWS) {
    const h = hash(system.id);
    const near = (FROM_HOME.get(system.id) ?? 99) <= 10;
    const b = busy.get(system.id);
    let ship = 0;
    let pod = 0;
    if (b) {
      ship = b.ship;
      pod = b.pod;
    } else if (QUIET.has(system.id) || (near && system.security >= 0.45)) {
      ship = 0;
    } else if (system.security < 0.45) {
      ship = h % 4 === 0 ? 1 + (h % 7) : 0;
      pod = h % 11 === 0 ? 1 : 0;
    } else if (h % 9 === 0) {
      ship = 1 + (h % 3);
    }
    const npc = QUIET.has(system.id) ? 0 : (h * 3) % 140;
    if (ship > 0 || pod > 0 || npc > 0)
      rows.push({ system_id: system.id, ship_kills: ship, npc_kills: npc, pod_kills: pod });
  }
  return rows;
}

export function systemJumpsFeed() {
  return SYSTEM_ROWS.map((system) => {
    const h = hash(system.id + 7);
    const base =
      system.security >= 0.45 ? 40 + (h % 260) : system.security > 0 ? 10 + (h % 90) : h % 40;
    const quiet = QUIET.has(system.id) ? 150 + (h % 100) : base;
    return {
      system_id: system.id,
      ship_jumps: system.id === SYS.hostni ? 187 : system.id === SYS.mimime ? 214 : quiet,
    };
  });
}

const NAME_BY_ID = new Map<number, { name: string; category: string }>();
for (const f of NPC_CORPS.factions) NAME_BY_ID.set(f.id, { name: f.name, category: 'faction' });
for (const c of NPC_CORPS.corporations)
  NAME_BY_ID.set(c.id, { name: c.name, category: 'corporation' });
for (const [id, name] of AGENT_FILE.agents.map((a) => [a[0], a[1]] as const))
  NAME_BY_ID.set(id, { name, category: 'character' });
for (const [id, name] of STATION_NAME) NAME_BY_ID.set(id, { name, category: 'station' });
for (const [id, name] of SYSTEM_NAME) NAME_BY_ID.set(id, { name, category: 'solar_system' });
for (const member of CAST) NAME_BY_ID.set(member.id, { name: member.name, category: 'character' });

const AGENT_CORP = new Map(AGENT_FILE.agents.map((a) => [a[0], a[4]]));

const HERE = {
  [ARDEN.id]: { home: { systemId: SYS.khanidPrime, stationId: STATION.khanidPrime } },
  [MIRA.id]: { home: { systemId: SYS.khanidPrime, stationId: STATION.khanidPrime } },
  [TOBIN.id]: { home: { systemId: SYS.amarr, stationId: STATION.amarr } },
} as const;

function locationOf(characterId: number, phase: Phase): Record<string, number> {
  if (characterId === ARDEN.id && phase === 'later') return { solar_system_id: SYS.kihtaled };
  const place = HERE[characterId as keyof typeof HERE].home;
  return { solar_system_id: place.systemId, station_id: place.stationId };
}

export function mimimeKill(phase: Phase) {
  if (phase !== 'later') return null;
  const gate = (STARGATES[String(SYS.mimime)] ?? []).slice(0, 15);
  const at = gate.findIndex((v, i) => i % 5 === 0 && v === MIMIME_HOSTNI_GATE);
  const [x, y, z] = [gate[at + 2]!, gate[at + 3]!, gate[at + 4]!].map((km) => km * 1000);
  return {
    killmail_id: 128_990_341,
    killmail_time: new Date(phaseStart(phase) - GATE_KILL_AGE_MS)
      .toISOString()
      .replace('.000Z', 'Z'),
    solar_system_id: SYS.mimime,
    victim: {
      character_id: 92_204_117,
      corporation_id: 98_300_411,
      ship_type_id: 20_187,
      position: { x: x! + 14_000, y: y! + 3_000, z: z! - 6_000 },
    },
    attackers: [
      {
        character_id: 92_377_020,
        corporation_id: 98_300_520,
        ship_type_id: 11_184,
        weapon_type_id: 2_977,
        final_blow: true,
      },
    ],
    zkb: {
      locationID: MIMIME_HOSTNI_GATE,
      hash: '9b1e7d03a4c85f62e0d9a17b3c68f4d2a5e19037',
      totalValue: 61_400_000,
      npc: false,
    },
  };
}

async function installZkill(page: Page, phase: Phase): Promise<void> {
  await page.route('https://zkillboard.com/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const headers = { 'access-control-allow-origin': '*' };
    const reply = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers,
        body: JSON.stringify(body),
      });
    const kill = mimimeKill(phase);
    const region = /^\/api\/kills\/regionID\/(\d+)\//.exec(pathname);
    if (region)
      return reply(kill && Number(region[1]) === bySystem.get(SYS.mimime)!.regionId ? [kill] : []);
    const system = /^\/api\/kills\/systemID\/(\d+)\//.exec(pathname);
    if (system) return reply(kill && Number(system[1]) === SYS.mimime ? [kill] : []);
    return reply([]);
  });
}

async function installEsi(page: Page, phase: Phase): Promise<void> {
  await page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fallback();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    const method = request.method();
    if (method === 'GET' && path === '/universe/system_kills')
      return json(route, systemKillsFeed());
    if (method === 'GET' && path === '/universe/system_jumps')
      return json(route, systemJumpsFeed());
    if (method === 'POST' && path === '/universe/names') {
      const ids = JSON.parse(request.postData() ?? '[]') as number[];
      if (ids.every((id) => NAME_BY_ID.has(id)))
        return json(
          route,
          ids.map((id) => ({ id, ...NAME_BY_ID.get(id)! }))
        );
      return route.fallback();
    }
    if (method === 'POST' && path === '/characters/affiliation') {
      const ids = JSON.parse(request.postData() ?? '[]') as number[];
      if (ids.length > 0 && ids.every((id) => AGENT_CORP.has(id)))
        return json(
          route,
          ids.map((id) => ({ character_id: id, corporation_id: AGENT_CORP.get(id)! }))
        );
      return route.fallback();
    }
    const corp = /^\/corporations\/(10000\d\d)$/.exec(path);
    if (corp && method === 'GET') {
      const id = Number(corp[1]);
      const row = NPC_CORPS.corporations.find((entry) => entry.id === id) as
        | { id: number; name: string; ticker?: string; factionId?: number; hqStationId?: number }
        | undefined;
      if (row)
        return json(route, {
          name: row.name,
          ticker: row.ticker ?? 'NPC',
          member_count: 0,
          ceo_id: 1,
          creator_id: 1,
          tax_rate: 0.1,
          home_station_id: row.hqStationId,
          faction_id: row.factionId,
          date_founded: '2003-05-06T00:00:00Z',
        });
    }
    const agent = /^\/characters\/(\d+)(?:\/(corporationhistory))?\/?$/.exec(path);
    if (agent && method === 'GET' && AGENT_CORP.has(Number(agent[1]))) {
      const id = Number(agent[1]);
      const corporationId = AGENT_CORP.get(id)!;
      return json(
        route,
        agent[2]
          ? [{ corporation_id: corporationId, record_id: 1, start_date: '2003-05-06T00:00:00Z' }]
          : {
              name: NAME_BY_ID.get(id)!.name,
              corporation_id: corporationId,
              birthday: '2003-05-06T00:00:00Z',
              bloodline_id: 5,
              gender: 'female',
              race_id: 4,
              security_status: 0,
            }
      );
    }
    if (method === 'POST' && path.startsWith('/ui/')) {
      esiLog.push({ method, path, query: url.search });
      return route.fulfill({ status: 204, headers: CORS });
    }
    const match = /^\/characters\/(\d+)\/(.*)$/.exec(path);
    if (!match || !CAST_IDS.includes(Number(match[1])) || method !== 'GET') return route.fallback();
    const characterId = Number(match[1]);
    const arden = characterId === ARDEN.id;
    switch (match[2]!.replace(/\/$/, '')) {
      case 'location':
        return json(route, locationOf(characterId, phase));
      case 'ship':
        return arden
          ? json(route, {
              ship_item_id: 1_040_000_000_001,
              ship_name: 'Quiet Lantern',
              ship_type_id: RAVEN,
            })
          : route.fallback();
      case 'assets': {
        if (!arden) return route.fallback();
        const rows = characterAssets(characterId).filter(
          (row) => !(row.location_id === STATION.amarr && row.type_id === T.hurricane)
        );
        return json(route, [
          ...rows,
          {
            item_id: 2_999_000_001,
            type_id: T.drake,
            quantity: 1,
            location_id: STATION.amarr,
            location_type: 'station',
            location_flag: 'Hangar',
            is_singleton: true,
          },
        ]);
      }
      case 'standings':
        return json(route, arden ? STANDINGS : []);
      case 'loyalty/points':
        return json(route, []);
      case 'skills': {
        if (!arden) return route.fallback();
        const skills = characterSkills(characterId);
        return json(route, {
          ...skills,
          skills: skills.skills.filter((skill) => !SOCIAL_SKILL_IDS.has(skill.skill_id)),
        });
      }
      default:
        return route.fallback();
    }
  });
}

export async function installV14(page: Page, phase: Phase): Promise<void> {
  await installZkill(page, phase);
  await installEsi(page, phase);
}

export const SETTINGS_V14 = [
  { key: 'sync.routePreference', value: 'prefer-highsec' },
  { key: 'routeShipTypeId', value: RAVEN },
] as const;

export async function warmAssets(page: Page, path: string): Promise<void> {
  for (const member of [MIRA, TOBIN, ARDEN]) {
    await setSetting(page, 'activeCharacterId', member.id);
    await page.goto('./assets');
    await page.waitForTimeout(4000);
  }
  await page.goto(path);
}

export interface V14Options extends Omit<SceneOptions, 'active'> {
  phase?: Phase;
  warmAssets?: boolean;
}

export async function openV14(page: Page, path: string, options: V14Options = {}): Promise<void> {
  const phase = options.phase ?? 'evening';
  const { settings, overview, warm: warmWorld, before, scopes } = options;
  await openScene(
    page,
    path,
    {
      at: phaseStart(phase),
      location: { systemId: SYS.khanidPrime, stationId: STATION.khanidPrime },
      overview: [{ kind: 'training', size: 'M' }],
      settings: SETTINGS_V14,
      install: (target) => installV14(target, phase),
      afterOpen: options.warmAssets ? warmAssets : undefined,
    },
    { settings, overview, warm: warmWorld, before, scopes }
  );
}
