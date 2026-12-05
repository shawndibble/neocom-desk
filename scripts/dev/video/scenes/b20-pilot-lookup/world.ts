import type { Page, Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ALLIANCE, ARDEN, CORPORATION } from '../../world/cast';
import { DEFAULT_OVERVIEW } from '../../world/world';
import { portraitSvg } from '../../world/portraits';
import { openScene, type SceneOptions } from '../../world/scene';
import {
  ALL_PILOTS,
  ASHEN_PACT,
  AT,
  EMBER,
  LOCAL,
  NEAR_MATCHES,
  ORGS,
  VEX,
  killsOf,
  lossesOf,
  statsOf,
  type Org,
  type Pilot,
} from './data';

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };
const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { ...ACAO, 'x-pages': '1' },
    body: JSON.stringify(body),
  });

const SYSTEM_ROWS = JSON.parse(
  readFileSync(new URL('../../../../../public/data/market/systems.json', import.meta.url), 'utf8')
) as { id: number; name: string }[];

const SPECS = new Map(LOCAL.map((spec) => [spec.pilot.id, spec]));
const PILOTS = new Map<number, Pilot>(ALL_PILOTS.map((pilot) => [pilot.id, pilot]));
const ALL_ORGS = new Map<number, Org>(
  [...ORGS, ...ALL_PILOTS.map((pilot) => pilot.org)].map((org) => [org.id, org])
);
const NAMES = new Map<number, { name: string; category: string }>([
  ...ALL_PILOTS.map((pilot) => [pilot.id, { name: pilot.name, category: 'character' }] as const),
  ...[...ALL_ORGS.values()].map(
    (org) => [org.id, { name: org.name, category: 'corporation' }] as const
  ),
  ...SYSTEM_ROWS.map((row) => [row.id, { name: row.name, category: 'solar_system' }] as const),
  [ASHEN_PACT.id, { name: ASHEN_PACT.name, category: 'alliance' }],
  [ALLIANCE.id, { name: ALLIANCE.name, category: 'alliance' }],
]);

async function installZkill(page: Page): Promise<void> {
  await page.route('https://zkillboard.com/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const stats = /^\/api\/stats\/characterID\/(\d+)\/?$/.exec(pathname);
    if (stats) {
      const spec = SPECS.get(Number(stats[1]));
      return json(route, spec ? statsOf(spec) : { error: 'Invalid type or id' });
    }
    const list = /^\/api\/(kills|losses)\/characterID\/(\d+)\/?$/.exec(pathname);
    if (list) {
      const spec = SPECS.get(Number(list[2]));
      if (!spec) return json(route, []);
      return json(route, list[1] === 'kills' ? killsOf(spec) : lossesOf(spec));
    }
    return json(route, []);
  });
}

function publicInfo(pilot: Pilot) {
  return {
    name: pilot.name,
    corporation_id: pilot.org.id,
    ...(pilot.org.allianceId ? { alliance_id: pilot.org.allianceId } : {}),
    birthday: pilot.born,
    bloodline_id: 4,
    gender: 'male',
    race_id: 2,
    security_status: pilot.security,
  };
}

async function installEsi(page: Page): Promise<void> {
  await page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fallback();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/(latest|dev|v\d+)\//, '/').replace(/\/$/, '');
    const method = request.method();
    if (method === 'POST' && path === '/universe/names') {
      const ids = JSON.parse(request.postData() ?? '[]') as number[];
      if (ids.some((id) => NAMES.has(id)))
        return json(
          route,
          ids.flatMap((id) => (NAMES.has(id) ? [{ id, ...NAMES.get(id)! }] : []))
        );
      return route.fallback();
    }
    if (method === 'POST' && path === '/universe/ids') {
      const names = (JSON.parse(request.postData() ?? '[]') as string[]).map((n) =>
        n.trim().toLowerCase()
      );
      const hits = ALL_PILOTS.filter((pilot) => names.includes(pilot.name.toLowerCase()));
      if (hits.length > 0)
        return json(route, {
          characters: hits.map((pilot) => ({ id: pilot.id, name: pilot.name })),
        });
      return route.fallback();
    }
    if (method === 'POST' && path === '/characters/affiliation') {
      const ids = JSON.parse(request.postData() ?? '[]') as number[];
      if (ids.some((id) => PILOTS.has(id)))
        return json(
          route,
          ids.flatMap((id) => {
            const pilot = PILOTS.get(id);
            return pilot
              ? [
                  {
                    character_id: id,
                    corporation_id: pilot.org.id,
                    ...(pilot.org.allianceId ? { alliance_id: pilot.org.allianceId } : {}),
                  },
                ]
              : [];
          })
        );
      return route.fallback();
    }
    if (method !== 'GET') return route.fallback();
    if (path === `/characters/${ARDEN.id}/search`) {
      const needle = (url.searchParams.get('search') ?? '').toLowerCase();
      const hits = [VEX, ...NEAR_MATCHES].filter((pilot) =>
        pilot.name.toLowerCase().includes(needle)
      );
      return json(route, hits.length > 0 ? { character: hits.map((pilot) => pilot.id) } : {});
    }
    const character = /^\/characters\/(\d+)(?:\/(corporationhistory))?$/.exec(path);
    if (character && PILOTS.has(Number(character[1]))) {
      const pilot = PILOTS.get(Number(character[1]))!;
      return json(
        route,
        character[2]
          ? [
              { corporation_id: pilot.org.id, record_id: 3, start_date: '2023-02-14T11:00:00Z' },
              { corporation_id: 98_100_004, record_id: 2, start_date: '2021-05-02T09:00:00Z' },
              { corporation_id: 1_000_009, record_id: 1, start_date: pilot.born },
            ]
          : publicInfo(pilot)
      );
    }
    const corp = /^\/corporations\/(\d+)$/.exec(path);
    if (corp && ALL_ORGS.has(Number(corp[1])) && Number(corp[1]) !== CORPORATION.id) {
      const org = ALL_ORGS.get(Number(corp[1]))!;
      return json(route, {
        name: org.name,
        ticker: org.ticker,
        member_count: 41,
        ceo_id: 91_100_001,
        creator_id: 91_100_001,
        tax_rate: 0.1,
        date_founded: '2020-03-12T18:00:00Z',
        ...(org.allianceId ? { alliance_id: org.allianceId } : {}),
      });
    }
    if (path === `/alliances/${ASHEN_PACT.id}`)
      return json(route, {
        name: ASHEN_PACT.name,
        ticker: ASHEN_PACT.ticker,
        creator_corporation_id: EMBER.id,
        creator_id: 91_100_001,
        date_founded: '2019-09-01T18:00:00Z',
        executor_corporation_id: EMBER.id,
      });
    return route.fallback();
  });
}

async function installImages(page: Page): Promise<void> {
  await page.route('https://images.evetech.net/**', async (route) => {
    const match = /^\/(characters|corporations|alliances)\/(\d+)\//.exec(
      new URL(route.request().url()).pathname
    );
    if (!match) return route.fallback();
    const known = NAMES.get(Number(match[2]));
    if (!known) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      headers: ACAO,
      body: portraitSvg(
        known.name,
        match[1] as 'characters' | 'corporations' | 'alliances',
        Number(match[2])
      ),
    });
  });
}

export async function openB20(
  page: Page,
  path: string,
  options: Omit<SceneOptions, 'active'> = {}
): Promise<void> {
  await openScene(
    page,
    path,
    {
      at: AT,
      overview: DEFAULT_OVERVIEW.filter((widget) => widget.kind !== 'netWorth'),
      install: async (target) => {
        await installZkill(target);
        await installEsi(target);
        await installImages(target);
      },
    },
    options
  );
}
