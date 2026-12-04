import type { Page, Route } from '@playwright/test';
import { ARDEN } from '../../world/cast';
import { GATES, STARGATES, SYSTEM_ROWS, SYS, phaseStart, sysId } from '../v14-second-agent/data';
import { mimimeKill as v14Kill, openV14, type V14Options } from '../v14-second-agent/world';

const AMARR_GATE = STARGATES[String(SYS.amarr)]!.slice(0, 5);

function amarrKill() {
  const [gateId, , ...xyz] = AMARR_GATE;
  const [x, y, z] = xyz.map((km) => km! * 1000);
  return {
    killmail_id: 128_990_207,
    killmail_time: new Date(phaseStart('evening') - 12 * 60_000)
      .toISOString()
      .replace('.000Z', 'Z'),
    solar_system_id: SYS.amarr,
    victim: {
      character_id: 92_204_301,
      corporation_id: 98_300_411,
      ship_type_id: 648,
      position: { x: x! + 9_000, y: y! - 2_000, z: z! + 4_000 },
    },
    attackers: [
      {
        character_id: 92_377_044,
        corporation_id: 98_300_520,
        ship_type_id: 24_690,
        weapon_type_id: 3_057,
        final_blow: true,
      },
    ],
    zkb: {
      locationID: gateId,
      hash: '3c1f9a0b7e2d4c6185a9e0f3b2d7c4a19e8f6b20',
      totalValue: 48_200_000,
      npc: false,
    },
  };
}

function mimimeKill() {
  const kill = v14Kill('later')!;
  return {
    ...kill,
    killmail_time: new Date(phaseStart('evening') - 9 * 60_000).toISOString().replace('.000Z', 'Z'),
  };
}

const REGION = new Map(SYSTEM_ROWS.map((row) => [row.id, row.regionId]));
const regionOf = (systemId: number): number | undefined => REGION.get(systemId);

function incursion(staging: string, constellationId: number, state: string) {
  const id = sysId(staging);
  return {
    constellation_id: constellationId,
    faction_id: 500_019,
    has_boss: state === 'established',
    infested_solar_systems: [id, ...(GATES[String(id)] ?? [])],
    influence: 0.4,
    staging_solar_system_id: id,
    state,
    type: 'Incursion',
  };
}

const INCURSIONS = [
  incursion('Sharji', 20_000_760, 'established'),
  incursion('Mashtarmem', 20_000_406, 'mobilizing'),
  incursion('Kamela', 20_000_448, 'withdrawing'),
];

export const ardenAt = { systemId: SYS.khanidPrime as number, stationId: null as number | null };

const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'x-pages',
      'x-pages': '1',
    },
    body: JSON.stringify(body),
  });

async function installB13(page: Page): Promise<void> {
  await page.route('https://zkillboard.com/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const kills = [amarrKill(), mimimeKill()];
    const region = /^\/api\/kills\/regionID\/(\d+)\//.exec(pathname);
    if (region)
      return json(
        route,
        kills.filter((k) => regionOf(k.solar_system_id) === Number(region[1]))
      );
    const system = /^\/api\/kills\/systemID\/(\d+)\//.exec(pathname);
    if (system)
      return json(
        route,
        kills.filter((k) => k.solar_system_id === Number(system[1]))
      );
    return json(route, []);
  });
  await page.route('https://esi.evetech.net/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    if (route.request().method() !== 'GET') return route.fallback();
    if (path === '/incursions' || path === '/incursions/') return json(route, INCURSIONS);
    if (path === `/characters/${ARDEN.id}/location` || path === `/characters/${ARDEN.id}/location/`)
      return json(route, {
        solar_system_id: ardenAt.systemId,
        ...(ardenAt.stationId ? { station_id: ardenAt.stationId } : {}),
      });
    return route.fallback();
  });
}

export async function openB13(page: Page, path: string, options: V14Options = {}): Promise<void> {
  await openV14(page, path, { ...options, before: installB13 });
}
