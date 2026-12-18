import type { Page, Route } from '@playwright/test';
import { asesamyStats, regionKills, systemKills, systemShipKillsLastHour } from './gank';
import { readFileSync } from 'node:fs';
import { DAY_MS } from '../../../../../src/lib/age';
import { overviewLayoutSetting, type SeededWidget } from '../../../../../e2e/support/authSeed';
import { worldNow } from '../../world/clock';
import { ALLIANCE, ARDEN, CAST, MIRA, TOBIN } from '../../world/cast';
import { portraitSvg } from '../../world/portraits';
import { installEmulatorPorts, installMint } from '../../world/firebaseRoutes';
import { emulatorPorts } from '../../world/firebase';
import { installVetting } from './vetting';
import { openScene, type SceneOptions } from '../../world/scene';
import { putRows } from '../../world/seed';
import {
  ALLIANCES,
  ASHFALL,
  CORPS,
  HFIND,
  ITHC,
  PEOPLE,
  PHASE_AT,
  SHIP,
  STATION,
  SYS,
  WAR_NOTICE,
  tobinPlace,
  tobinShip,
  warFor,
  T0,
  type Org,
  type Person,
  type Phase,
} from './data';
import { hfindKills, killsOf, statsFor } from './kills';

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };
const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { ...ACAO, 'x-pages': '1' },
    body: JSON.stringify(body),
  });

const npc = JSON.parse(
  readFileSync(new URL('../../../../../public/data/npcCorporations.json', import.meta.url), 'utf8')
) as {
  factions: { id: number; name: string }[];
  corporations: {
    id: number;
    name: string;
    ticker?: string;
    factionId?: number;
    hqStationId?: number;
  }[];
};
const npcById = new Map(npc.corporations.map((c) => [c.id, c]));

const SYSTEM_IDS = (
  JSON.parse(
    readFileSync(new URL('../../../../../public/data/market/systems.json', import.meta.url), 'utf8')
  ) as { id: number }[]
).map((row) => row.id);

const PERSON_BY_ID = new Map(PEOPLE.map((p) => [p.id, p]));
const CORP_BY_ID = new Map(CORPS.map((c) => [c.id, c]));
const ALLIANCE_BY_ID = new Map(ALLIANCES.map((a) => [a.id, a]));

const CAST_NAMES = new Map(CAST.map((member) => [member.id, member.name]));

interface Named {
  name: string;
  category: 'character' | 'corporation' | 'alliance' | 'faction';
}

const FIRST = [
  'Aldous',
  'Brin',
  'Cassia',
  'Doran',
  'Eilis',
  'Fenn',
  'Gideon',
  'Hollis',
  'Ione',
  'Jarek',
];
const SURNAMES = [
  'Venn',
  'Arlow',
  'Castell',
  'Dunmere',
  'Eckhart',
  'Fairlie',
  'Garrow',
  'Hesper',
  'Ilsley',
  'Jarrow',
];
const syntheticName = (id: number): string =>
  `${FIRST[id % FIRST.length]} ${SURNAMES[Math.floor(id / 10) % SURNAMES.length]}`;

function nameOf(id: number): Named | null {
  const person = PERSON_BY_ID.get(id);
  if (person) return { name: person.name, category: 'character' };
  const cast = CAST_NAMES.get(id);
  if (cast) return { name: cast, category: 'character' };
  if (id === HFIND.ceoId) return { name: HFIND.ceoName, category: 'character' };
  if (id === HFIND.id) return { name: HFIND.name, category: 'corporation' };
  if (id === ALLIANCE.id) return null;
  const corp = CORP_BY_ID.get(id);
  if (corp) return { name: corp.name, category: 'corporation' };
  const alliance = ALLIANCE_BY_ID.get(id);
  if (alliance) return { name: alliance.name, category: 'alliance' };
  const real = npcById.get(id);
  if (real) return { name: real.name, category: 'corporation' };
  if (id === 90_000_031) return { name: 'Corin Daskar', category: 'character' };
  if (id >= 96_000_000 && id < 98_000_000)
    return { name: syntheticName(id), category: 'character' };
  if (id >= 98_300_000 && id < 99_000_000)
    return { name: `${SURNAMES[id % SURNAMES.length]} Holdings`, category: 'corporation' };
  return null;
}

function affiliationOf(id: number): { corporation_id: number; alliance_id?: number } | null {
  if (CAST_NAMES.has(id) || id === 90_000_031) return { corporation_id: HFIND.id };
  const person = PERSON_BY_ID.get(id);
  if (!person) return null;
  const corp = CORP_BY_ID.get(person.corpId);
  return {
    corporation_id: person.corpId,
    ...(corp?.allianceId ? { alliance_id: corp.allianceId } : {}),
  };
}

const born = (days: number) => new Date(T0 - days * DAY_MS).toISOString();

function historyOf(person: Person) {
  const rows = person.history ?? [[person.corpId, person.birthdayDaysAgo ?? 900]];
  return rows
    .map(([corporation_id, days], index) => ({
      corporation_id,
      record_id: index + 1,
      start_date: born(days),
    }))
    .reverse();
}

function characterInfo(person: Person) {
  return {
    name: person.name,
    corporation_id: person.corpId,
    birthday: born(person.birthdayDaysAgo ?? 900),
    bloodline_id: 1 + (person.id % 7),
    gender: person.id % 2 === 0 ? 'female' : 'male',
    race_id: 1 + (person.id % 4),
    security_status: -2.4 + (person.id % 5),
  };
}

function corpInfo(corp: Org) {
  return {
    name: corp.name,
    ticker: corp.ticker,
    ceo_id: corp.ceoId ?? 95_100_050,
    creator_id: corp.ceoId ?? 95_100_050,
    member_count: corp.memberCount ?? 10,
    tax_rates: { isk: 10 },
    ...(corp.allianceId ? { alliance_id: corp.allianceId } : {}),
    home_station_id: corp.homeStationId ?? STATION.ashab,
    date_founded: born(corp.foundedDaysAgo ?? 800),
    description: '',
    url: '',
    war_eligible: true,
  };
}

const ASHFALL_CEO = 95_100_001;

async function installEsi(page: Page, phase: Phase): Promise<void> {
  await page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fallback();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/(latest|dev|v\d+)\//, '/').replace(/\/$/, '');
    const method = request.method();

    if (method === 'POST' && path === '/universe/names') {
      const ids = JSON.parse(request.postData() ?? '[]') as number[];
      const named = ids.map((id) => [id, nameOf(id)] as const);
      if (named.every(([, n]) => n !== null))
        return json(
          route,
          named.map(([id, n]) => ({ id, ...n! }))
        );
      return route.fallback();
    }
    if (method === 'POST' && path === '/universe/ids') {
      const names = JSON.parse(request.postData() ?? '[]') as string[];
      const wanted = new Set(names.map((n) => n.toLowerCase()));
      const characters = [...PEOPLE, ...CAST]
        .filter((p) => wanted.has(p.name.toLowerCase()))
        .map((p) => ({ id: p.id, name: p.name }));
      const corporations = CORPS.filter((c) => wanted.has(c.name.toLowerCase())).map((c) => ({
        id: c.id,
        name: c.name,
      }));
      const alliances = ALLIANCES.filter((a) => wanted.has(a.name.toLowerCase())).map((a) => ({
        id: a.id,
        name: a.name,
      }));
      return json(route, {
        ...(characters.length ? { characters } : {}),
        ...(corporations.length ? { corporations } : {}),
        ...(alliances.length ? { alliances } : {}),
      });
    }
    if (method === 'POST' && path === '/characters/affiliation') {
      const ids = JSON.parse(request.postData() ?? '[]') as number[];
      const found = ids.map((id) => [id, affiliationOf(id)] as const);
      if (found.every(([, a]) => a !== null))
        return json(
          route,
          found.map(([id, a]) => ({ character_id: id, ...a! }))
        );
      return route.fallback();
    }
    if (method === 'GET' && path === '/wars') return json(route, []);
    const search = /^\/characters\/\d+\/search$/.exec(path);
    if (search && method === 'GET') {
      const needle = (url.searchParams.get('search') ?? '').toLowerCase();
      const categories = (url.searchParams.get('categories') ?? '').split(',');
      const hits = (rows: readonly { id: number; name: string }[]) =>
        rows.filter((r) => r.name.toLowerCase().includes(needle)).map((r) => r.id);
      return json(route, {
        ...(categories.includes('character') ? { character: hits(PEOPLE) } : {}),
        ...(categories.includes('corporation') ? { corporation: hits(CORPS) } : {}),
        ...(categories.includes('alliance') ? { alliance: hits(ALLIANCES) } : {}),
      });
    }
    if (method === 'GET' && path === '/universe/system_kills')
      return json(route, systemShipKillsLastHour());
    if (method === 'GET' && path === '/universe/system_jumps')
      return json(
        route,
        SYSTEM_IDS.map((id) => ({
          system_id: id,
          ship_jumps: 30 + (((id * 2654435761) >>> 0) % 220),
        }))
      );

    const character = /^\/characters\/(\d+)(?:\/(corporationhistory|ship|location))?$/.exec(path);
    if (character && method === 'GET') {
      const id = Number(character[1]);
      const sub = character[2];
      const person = PERSON_BY_ID.get(id);
      if (person) {
        if (sub === 'corporationhistory') return json(route, historyOf(person));
        if (!sub) return json(route, characterInfo(person));
      }
      if (id === TOBIN.id && sub === 'location') {
        const place = tobinPlace(phase);
        return json(route, { solar_system_id: place.systemId, station_id: place.stationId });
      }
      if (id === TOBIN.id && sub === 'ship')
        return json(route, {
          ship_item_id: 1_040_000_000_777,
          ship_name: 'Long Lamp',
          ship_type_id: tobinShip(phase),
        });
      if (id === MIRA.id && sub === 'location')
        return json(route, { solar_system_id: SYS.badivefi, station_id: STATION.badivefi });
      if (id === MIRA.id && sub === 'ship')
        return json(route, {
          ship_item_id: 1_040_000_000_555,
          ship_name: 'Salt and Iron',
          ship_type_id: SHIP.procurer,
        });
      if (CAST_NAMES.has(id) && !sub) {
        const fixed: Record<number, [string, number, 'male' | 'female', number, number, number]> = {
          [ARDEN.id]: ['2019-03-14T09:12:00Z', 1, 'male', 1, 3.2, 1],
          [MIRA.id]: ['2020-07-02T17:40:00Z', 8, 'female', 7, 0.4, 2],
          [TOBIN.id]: ['2021-01-19T11:05:00Z', 2, 'male', 4, 1.1, 3],
        } as never;
        const [birthday, race, gender, bloodline, security] = fixed[id]!;
        return json(route, {
          name: CAST_NAMES.get(id),
          corporation_id: HFIND.id,
          birthday,
          bloodline_id: bloodline,
          gender,
          race_id: race,
          security_status: security,
        });
      }
    }

    const corp = /^\/corporations\/(\d+)(?:\/(alliancehistory))?$/.exec(path);
    if (corp && method === 'GET') {
      const id = Number(corp[1]);
      if (corp[2] === 'alliancehistory') {
        const known = CORP_BY_ID.get(id);
        return json(
          route,
          known?.allianceId
            ? [
                {
                  alliance_id: known.allianceId,
                  record_id: 2,
                  start_date: born(known.foundedDaysAgo ? known.foundedDaysAgo - 200 : 400),
                },
              ]
            : []
        );
      }
      if (id === HFIND.id)
        return json(route, {
          name: HFIND.name,
          ticker: HFIND.ticker,
          ceo_id: HFIND.ceoId,
          creator_id: HFIND.ceoId,
          member_count: 12,
          tax_rates: { isk: 8 },
          home_station_id: STATION.badivefi,
          date_founded: '2021-04-17T19:30:00Z',
          description: 'Mining, manufacturing and hauling out of Badivefi.',
          url: '',
          war_eligible: true,
        });
      const known = CORP_BY_ID.get(id);
      if (known) return json(route, corpInfo(known));
      const real = npcById.get(id);
      if (real)
        return json(route, {
          name: real.name,
          ticker: real.ticker ?? 'NPC',
          member_count: 0,
          ceo_id: 1,
          creator_id: 1,
          tax_rates: { isk: 11 },
          home_station_id: real.hqStationId,
          faction_id: real.factionId,
          date_founded: '2003-05-06T00:00:00Z',
        });
    }

    const alliance = /^\/alliances\/(\d+)(?:\/(corporations))?$/.exec(path);
    if (alliance && method === 'GET') {
      const id = Number(alliance[1]);
      const known = ALLIANCE_BY_ID.get(id);
      if (known) {
        if (alliance[2])
          return json(
            route,
            CORPS.filter((c) => c.allianceId === id).map((c) => c.id)
          );
        return json(route, {
          name: known.name,
          ticker: known.ticker,
          creator_corporation_id: id === ITHC.id ? ASHFALL.id : 98_200_001,
          creator_id: id === ITHC.id ? ASHFALL_CEO : 95_200_001,
          date_founded: born(known.foundedDaysAgo ?? 1_000),
          executor_corporation_id: id === ITHC.id ? ASHFALL.id : 98_200_001,
        });
      }
    }
    return route.fallback();
  });
}

async function installZkill(page: Page): Promise<void> {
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
    const stats =
      /^\/api\/stats\/(characterID|corporationID|allianceID)\/(\d+)\/(?:kills\/)?$/.exec(pathname);
    if (stats) return reply(statsFor(stats[1] as 'characterID', Number(stats[2])));
    const region = /^\/api\/kills\/regionID\/(\d+)\/pastSeconds\/(\d+)\/?$/.exec(pathname);
    if (region) return reply(regionKills(Number(region[1]), Number(region[2])));
    const system = /^\/api\/kills\/systemID\/(\d+)\/pastSeconds\/(\d+)\/?$/.exec(pathname);
    if (system) return reply(systemKills(Number(system[1]), Number(system[2])));
    if (/^\/api\/stats\/solarSystemID\/30001689\/(?:kills\/)?$/.test(pathname))
      return reply(asesamyStats());
    const list = /^\/api\/(kills|losses)\/(characterID|corporationID)\/(\d+)\/?$/.exec(pathname);
    if (list) {
      const id = Number(list[3]);
      if (list[2] === 'characterID') {
        const person = PERSON_BY_ID.get(id);
        return reply(person && list[1] === 'kills' ? killsOf(person) : []);
      }
      if (id === HFIND.id) {
        const { kills, losses } = hfindKills();
        return reply(list[1] === 'kills' ? kills : losses);
      }
      return reply([]);
    }
    return reply([]);
  });
}

async function installR2(page: Page, phase: Phase): Promise<void> {
  await page.route('https://data.neocomdesk.com/active-wars/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: ACAO,
      body: JSON.stringify({ updatedAt: worldNow() - 60 * 60_000, wars: [warFor(phase)] }),
    })
  );
}

async function installImages(page: Page): Promise<void> {
  await page.route('https://images.evetech.net/**', async (route) => {
    const match = /^\/(characters|corporations|alliances)\/(\d+)\//.exec(
      new URL(route.request().url()).pathname
    );
    if (!match) return route.fallback();
    const named = nameOf(Number(match[2]));
    if (!named) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      headers: ACAO,
      body: portraitSvg(named.name, match[1] as 'characters', Number(match[2])),
    });
  });
}

export async function installV15(page: Page, phase: Phase): Promise<void> {
  await installImages(page);
  await installR2(page, phase);
  await installZkill(page);
  await installEsi(page, phase);
}

const OVERVIEW: readonly SeededWidget[] = [
  { kind: 'training', size: 'M' },
  { kind: 'wallet', size: 'M' },
  { kind: 'location', size: 'S' },
  { kind: 'comingUp', size: 'M' },
];

const corpLayout = (widgets: readonly SeededWidget[]) => ({
  key: 'sync.corpOverviewLayout',
  value: overviewLayoutSetting(widgets).value,
});

export const SETTINGS_V15 = [
  { key: 'sync.routePreference', value: 'prefer-highsec' },
  { key: 'routeShipTypeId', value: SHIP.mastodon },
  { key: 'notifications.permissionPrompt', value: { seen: true, outcome: null } },
  { key: 'notifications.alertsOfferSeen', value: true },
  corpLayout([{ kind: 'corpKills', size: 'M', view: 'number' }]),
] as const;

export const CORP_KILLS_CHART = corpLayout([{ kind: 'corpKills', size: 'M', view: 'chart' }]);

const AMARR_PICK = {
  key: 'currentSystemPicks',
  value: { [String(ARDEN.id)]: { systemId: SYS.amarr, gameSystemId: SYS.badivefi } },
};

export interface V15Options extends Omit<SceneOptions, 'active'> {
  phase?: Phase;
}

export async function openV15(page: Page, path: string, options: V15Options = {}): Promise<void> {
  const phase = options.phase ?? 'declared';
  await openScene(
    page,
    path,
    {
      at: PHASE_AT[phase],
      location: { systemId: SYS.badivefi, stationId: STATION.badivefi },
      overview: OVERVIEW,
      settings: SETTINGS_V15,
      install: (target) => installV15(target, phase),
      afterOpen: async (target, to) => {
        await putRows(target, 'notificationFeed', [WAR_NOTICE]);
        await target.goto(to);
      },
    },
    {
      settings: [
        ...(phase === 'live' || phase === 'tally' ? [AMARR_PICK] : []),
        ...(options.settings ?? []),
      ],
      overview: options.overview,
      warm: options.warm ?? false,
      before: options.before,
      scopes: options.scopes,
    }
  );
}

export async function openV15Vetting(
  page: Page,
  path: string,
  options: V15Options = {}
): Promise<void> {
  await installEmulatorPorts(page, emulatorPorts(process.env));
  await installMint(page, Object.fromEntries(CAST.map((member) => [member.id, member.ownerHash])));
  await installVetting(page);
  await openV15(page, path, { ...options, phase: options.phase ?? 'vetting' });
}
