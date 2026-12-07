import type { Page } from '@playwright/test';

import { DAY_MS } from '../../../../../src/lib/age';
import { ARDEN, MIRA, TOBIN } from '../../world/cast';
import { worldNow } from '../../world/clock';
import { setSetting } from '../../world/seed';
import { openScene, type Scene, type SceneOptions } from '../../world/scene';
import { json, type V10State } from './esi';
import { installV10Lawless, installV10Route } from './route';
import { installV10Offers } from './offers';
import { installV10Courier } from './courier';
import { installV10Travel } from './travel';
import {
  ardenAssets,
  miraAssets,
  shipName,
  STATION,
  STRUCT,
  STRUCTURES,
  SYSTEM,
  T,
  tobinAssets,
} from './data';

const GROUP_NAMES: Record<number, string> = {
  25: 'Frigate',
  26: 'Cruiser',
  380: 'Deep Space Transport',
  420: 'Destroyer',
  547: 'Carrier',
};

const latticeOrders = () =>
  [
    { typeId: T.paste, total: 6_000, remain: 2_400, price: 17_950 },
    { typeId: T.antimatterM, total: 150_000, remain: 52_000, price: 38 },
  ].map((order, i) => ({
    order_id: 7_100_000_001 + i,
    type_id: order.typeId,
    region_id: 10000058,
    location_id: STRUCT.home,
    is_buy_order: false,
    is_corporation: false,
    price: order.price,
    volume_total: order.total,
    volume_remain: order.remain,
    min_volume: 1,
    issued: new Date(worldNow() - 2 * DAY_MS).toISOString(),
    duration: 90,
    range: 'region',
  }));

export function makeState(partial: Partial<V10State> = {}): V10State {
  return {
    vexor: false,
    atHome: false,
    here: { systemId: SYSTEM.dodixie, stationId: STATION.dodixie, structureId: null },
    waypointCalls: [],
    ...partial,
  };
}

export let v10State: V10State = makeState();

export async function installV10Characters(page: Page, state: V10State) {
  await page.route(
    /esi\.evetech\.net\/.*characters\/(\d+)\/(assets|assets\/names|location|clones)\/?(\?.*)?$/,
    async (route) => {
      const match = /characters\/(\d+)\/(assets\/names|assets|location|clones)/.exec(
        route.request().url()
      )!;
      const id = Number(match[1]);
      const kind = match[2];
      if (kind === 'assets') {
        return json(
          route,
          id === ARDEN.id
            ? ardenAssets(state)
            : id === MIRA.id
              ? miraAssets()
              : id === TOBIN.id
                ? tobinAssets()
                : []
        );
      }
      if (kind === 'assets/names') {
        const ids = (route.request().postDataJSON() ?? []) as number[];
        return json(
          route,
          ids.flatMap((itemId) => {
            const name = shipName(itemId);
            return name ? [{ item_id: itemId, name }] : [];
          })
        );
      }
      if (kind === 'location') {
        if (id === ARDEN.id) {
          const { systemId, stationId, structureId } = state.here;
          return json(route, {
            solar_system_id: systemId,
            ...(stationId ? { station_id: stationId } : {}),
            ...(structureId ? { structure_id: structureId } : {}),
          });
        }
        if (id === TOBIN.id)
          return json(route, {
            solar_system_id: SYSTEM.oldManStar,
            station_id: STATION.oldManStar,
          });
        return route.fallback();
      }
      if (kind === 'clones' && id === ARDEN.id) {
        return json(route, {
          home_location: { location_id: STATION.dodixie, location_type: 'station' },
          jump_clones: [
            {
              jump_clone_id: 70_010,
              location_id: STRUCT.home,
              location_type: 'structure',
              implants: [10209, 10222],
            },
          ],
          last_clone_jump_date: new Date(worldNow() - 19 * DAY_MS).toISOString(),
          last_station_change_date: new Date(worldNow() - 140 * DAY_MS).toISOString(),
        });
      }
      return route.fallback();
    }
  );
  await page.route(/esi\.evetech\.net\/.*universe\/groups\/(\d+)\/?(\?.*)?$/, async (route) => {
    const id = Number(/groups\/(\d+)/.exec(route.request().url())![1]);
    const name = GROUP_NAMES[id];
    if (!name) return route.fallback();
    return json(route, { group_id: id, name, category_id: 6, published: true, types: [] });
  });
  await page.route(/esi\.evetech\.net\/.*characters\/(\d+)\/orders\/?(\?.*)?$/, async (route) => {
    if (Number(/characters\/(\d+)/.exec(route.request().url())![1]) !== ARDEN.id)
      return route.fallback();
    return json(route, latticeOrders());
  });
  await page.route(/esi\.evetech\.net\/.*universe\/structures\/(\d+)\/?(\?.*)?$/, async (route) => {
    const id = Number(/structures\/(\d+)/.exec(route.request().url())![1]);
    const structure = STRUCTURES[id];
    if (!structure) return route.fallback();
    return json(route, { ...structure, position: { x: 1.2e12, y: 3.4e11, z: -9.1e11 } });
  });
}

export const AT = Date.UTC(2026, 11, 5, 21, 0, 0);

export const V10_SETTINGS = [{ key: 'sync.routePreference', value: 'shortest' }];

export const TOBIN_ROUTE_SETTINGS = [
  { key: 'routeShipTypeId', value: T.thanatos },
  { key: 'routeJumps', value: true },
] as const;

export async function warmAssets(page: Page, path: string, active: number): Promise<void> {
  for (const member of [MIRA, TOBIN, ARDEN]) {
    await setSetting(page, 'activeCharacterId', member.id);
    await page.goto('./assets');
    await page.waitForTimeout(3500);
  }
  await setSetting(page, 'activeCharacterId', active);
  await page.goto(path);
}

export interface V10Options extends SceneOptions {
  state?: Partial<V10State>;
  warmAssets?: boolean;
}

const OLD_MAN_STAR_HERE = {
  systemId: SYSTEM.oldManStar,
  stationId: STATION.oldManStar,
  structureId: null,
};

function sceneFor(options: V10Options): Scene {
  const tobin = options.active === 'tobin';
  v10State = makeState({ ...(tobin ? { here: OLD_MAN_STAR_HERE } : {}), ...options.state });
  const { systemId, stationId } = v10State.here;
  return {
    at: AT,
    location: { systemId, stationId },
    settings: V10_SETTINGS,
    warm: true,
    afterOpen:
      options.warmAssets === false
        ? undefined
        : (page, path) => warmAssets(page, path, tobin ? TOBIN.id : ARDEN.id),
    install: async (page) => {
      await installV10Characters(page, v10State);
      await installV10Route(page, v10State);
      await installV10Lawless(page);
      await installV10Offers(page);
      await installV10Courier(page);
      await installV10Travel(page);
    },
  };
}

export const openV10 = (page: Page, path: string, options: V10Options = {}): Promise<void> =>
  openScene(page, path, sceneFor(options), options);
