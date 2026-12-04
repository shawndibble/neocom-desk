import type { Page, Route } from '@playwright/test';
import { openWorld } from '../../world/world';
import { ALL_SCOPES, accessTokenFor, putRows } from '../../world/seed';
import { aggregate, bookAt } from '../../world/market';
import { portraitSvg } from '../../world/portraits';
import { EXP_SECONDS } from '../../../../../e2e/support/mockSso';
import { overviewLayoutSetting, type SeededWidget } from '../../../../../e2e/support/authSeed';
import {
  AMARR,
  CORPORATION,
  ALLIANCE,
  DOMAIN,
  FORGE,
  ITEMS,
  ITEM_BY_ID,
  JITA,
  DODIXIE,
  SINQ,
  MASTODON,
  STATIONS,
  SYSTEMS,
  RHEA,
  aggregateOf,
  iso,
  rheaSkills,
  setState,
  typeName,
  vnow,
  type Level,
  type TradeItem,
  type V12State,
  DAY,
  HOUR,
  MIN,
} from './data';
import {
  dodixieBuyLevels,
  jitaBuyLevels,
  jitaSellLevels,
  orderHistoryRows,
  rheaOpenOrders,
  walletRows,
  regionOrdersFor,
} from './orders';

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };
const CORS = { ...ACAO, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { ...ACAO, 'x-pages': '1' },
    body: JSON.stringify(body),
  });

export const esiPosts: { method: string; path: string; search: string }[] = [];
export const BLANK = '__v12-blank';

export function amarrLevels(item: TradeItem): Level[] {
  return item.amarr;
}

export function sellLevelsAt(stationId: number, item: TradeItem): Level[] {
  if (stationId === AMARR) return amarrLevels(item);
  if (stationId === JITA) return jitaSellLevels(item);
  if (stationId === DODIXIE)
    return item.jita.map((l) => ({ ...l, price: Math.round(l.price * 1.03) }));
  return [];
}
export function buyLevelsAt(stationId: number, item: TradeItem): Level[] {
  if (stationId === AMARR) return [{ price: item.amarrBuyMax, units: 400, orders: 3 }];
  if (stationId === JITA) return jitaBuyLevels(item);
  if (stationId === DODIXIE) return dodixieBuyLevels(item);
  return [];
}

const REGION_STATION: Record<number, number> = { [FORGE]: JITA, [DOMAIN]: AMARR, [SINQ]: DODIXIE };

export const scanDelay = { ms: 0 };
const lag = () =>
  scanDelay.ms > 0
    ? new Promise<void>((resolve) => setTimeout(resolve, scanDelay.ms))
    : Promise.resolve();

export const priceDrops = new Map<number, number>();

function dropped(levels: Level[], typeId: number, at: number): Level[] {
  const target = priceDrops.get(typeId);
  if (target === undefined || at !== AMARR || levels.length === 0) return levels;
  const shift = levels[0]!.price - target;
  return levels.map((level) => ({ ...level, price: level.price - shift }));
}

function installPrices(page: Page) {
  return page.route('https://market.fuzzwork.co.uk/**', async (route) => {
    await lag();
    const url = new URL(route.request().url());
    const types = (url.searchParams.get('types') ?? '').split(',').map(Number).filter(Boolean);
    const station = Number(url.searchParams.get('station'));
    const region = Number(url.searchParams.get('region'));
    const at = ([AMARR, JITA, DODIXIE] as number[]).includes(station)
      ? station
      : REGION_STATION[region] || 0;
    const out: Record<string, unknown> = {};
    for (const id of types) {
      const item = ITEM_BY_ID.get(id);
      if (item && !at) out[String(id)] = aggregateOf([], []);
      else if (item && at)
        out[String(id)] = aggregateOf(
          dropped(sellLevelsAt(at, item), id, at),
          buyLevelsAt(at, item)
        );
      else
        out[String(id)] = station
          ? aggregate(bookAt(station, id))
          : aggregate(bookAt(60_000_000 + (region % 1000), id));
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: ACAO,
      body: JSON.stringify(out),
    });
  });
}

function demandTuple(item: TradeItem): unknown[] {
  const day = new Date(vnow()).toISOString().slice(0, 10);
  return [
    Math.round(item.perDay * 30),
    item.daysWithTrades,
    Math.round(item.ordersPerDay * item.daysWithTrades),
    item.recent,
    day,
    Math.round(item.recent * 1.02),
    Math.round(item.recent * 0.985),
  ];
}

function installR2(page: Page) {
  return page.route('https://data.neocomdesk.com/**', async (route) => {
    await lag();
    const path = new URL(route.request().url()).pathname;
    const demand = /\/hauling-demand\/(\d+)\.json$/.exec(path);
    if (demand) {
      const types = Object.fromEntries(ITEMS.map((item) => [String(item.id), demandTuple(item)]));
      const asOf = new Date(vnow() - DAY).toISOString().slice(0, 10);
      return route.fulfill({
        status: 200,
        headers: ACAO,
        contentType: 'application/json',
        body: JSON.stringify({
          lastSyncedAt: vnow() - 20 * MIN,
          asOf,
          days: 30,
          types: Number(demand[1]) === FORGE ? types : {},
        }),
      });
    }
    const books = /\/hauling-books\/(\d+)\.json$/.exec(path);
    if (books) {
      const station = Number(books[1]);
      const types = Object.fromEntries(
        ITEMS.map((item) => [
          String(item.id),
          [
            sellLevelsAt(station, item).map((l) => [l.price, l.units, l.orders]),
            buyLevelsAt(station, item).map((l) => [l.price, l.units, l.orders]),
          ],
        ])
      );
      return route.fulfill({
        status: 200,
        headers: ACAO,
        contentType: 'application/json',
        body: JSON.stringify({ lastSyncedAt: vnow() - 9 * MIN, asOf: vnow() - 26 * MIN, types }),
      });
    }
    return route.fallback();
  });
}

function marketOrdersJson(regionId: number, typeId: number, side: string) {
  const orders = regionOrdersFor(regionId, typeId);
  return orders.filter((o) => side === 'all' || (side === 'buy') === o.is_buy_order);
}

function historyFor(regionId: number, typeId: number) {
  const item = ITEM_BY_ID.get(typeId);
  const level = item ? (regionId === DOMAIN ? item.amarr[0]!.price : item.recent) : 1_000_000;
  return Array.from({ length: 90 }, (_, index) => {
    const back = 89 - index;
    const wobble =
      1 + Math.sin(index / 7) * 0.02 + (((typeId * 31 + index * 17) % 100) - 50) / 3500;
    const spike = item?.bait && regionId === FORGE && back < 9 ? 3.6 : 1;
    const base = item?.bait && regionId === FORGE ? item.amarr[0]!.price * 1.18 : level;
    const average = Math.round(base * wobble * spike);
    return {
      date: new Date(vnow() - (back + 1) * DAY).toISOString().slice(0, 10),
      average,
      highest: Math.round(average * 1.02),
      lowest: Math.round(average * 0.98),
      order_count: 20 + ((typeId + index * 3) % 90),
      volume: Math.max(
        1,
        Math.round((item?.perDay ?? 20) * (0.7 + ((index * 37 + typeId) % 60) / 100))
      ),
    };
  });
}

async function installRheaEsi(page: Page) {
  await page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });

    if (method === 'POST' && path.startsWith('/ui/')) {
      esiPosts.push({ method, path, search: url.search });
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (method === 'POST' && path === '/universe/names') {
      const ids = request.postDataJSON() as number[];
      if (ids.includes(RHEA.id)) {
        const rest = ids.filter((id) => id !== RHEA.id);
        if (rest.length === 0)
          return json(route, [{ id: RHEA.id, name: RHEA.name, category: 'character' }]);
      }
      return route.fallback();
    }
    if (method === 'POST' && path === '/characters/affiliation') {
      const ids = request.postDataJSON() as number[];
      if (ids.includes(RHEA.id)) {
        return json(
          route,
          ids.map((id) => ({
            character_id: id,
            corporation_id: CORPORATION.id,
            alliance_id: ALLIANCE.id,
          }))
        );
      }
      return route.fallback();
    }

    const orders = /^\/markets\/(\d+)\/orders\/?$/.exec(path);
    if (orders && method === 'GET') {
      const typeId = Number(url.searchParams.get('type_id'));
      if (!typeId) return route.fallback();
      const regionId = Number(orders[1]);
      if (!ITEM_BY_ID.has(typeId) && ![...rheaOpenOrders()].some((o) => o.type_id === typeId))
        return route.fallback();
      return json(
        route,
        marketOrdersJson(regionId, typeId, url.searchParams.get('order_type') ?? 'all')
      );
    }
    const history = /^\/markets\/(\d+)\/history\/?$/.exec(path);
    if (history && ITEM_BY_ID.has(Number(url.searchParams.get('type_id')))) {
      return json(route, historyFor(Number(history[1]), Number(url.searchParams.get('type_id'))));
    }

    const match = /^\/characters\/(\d+)(?:\/(.*))?$/.exec(path);
    if (!match || Number(match[1]) !== RHEA.id) return route.fallback();
    if (method === 'POST' && /\/(fittings|contacts|mail)/.test(path)) return route.fallback();
    const rest = (match[2] ?? '').replace(/\/$/, '');
    const state = currentState;
    const docked =
      state === 'haul'
        ? { systemId: SYSTEMS.amarr, stationId: AMARR }
        : { systemId: SYSTEMS.jita, stationId: JITA };
    switch (rest) {
      case '':
        return json(route, {
          name: RHEA.name,
          corporation_id: CORPORATION.id,
          alliance_id: ALLIANCE.id,
          birthday: '2020-09-08T14:21:00Z',
          bloodline_id: 8,
          gender: 'female',
          race_id: 4,
          security_status: 2.4,
        });
      case 'skills':
        return json(route, rheaSkills());
      case 'skillqueue':
        return json(route, [
          {
            skill_id: 18580,
            finish_level: 1,
            queue_position: 0,
            start_date: iso(vnow() - 3 * HOUR),
            finish_date: iso(vnow() + 11 * HOUR),
            training_start_sp: 0,
            level_start_sp: 0,
            level_end_sp: 50_000,
          },
          {
            skill_id: 16598,
            finish_level: 5,
            queue_position: 1,
            start_date: iso(vnow() + 11 * HOUR),
            finish_date: iso(vnow() + 3 * DAY),
            training_start_sp: 181_000,
            level_start_sp: 181_000,
            level_end_sp: 1_024_000,
          },
        ]);
      case 'attributes':
        return json(route, {
          intelligence: 21,
          memory: 20,
          perception: 19,
          willpower: 22,
          charisma: 28,
          bonus_remaps: 1,
          last_remap_date: iso(vnow() - 250 * DAY),
        });
      case 'implants':
        return json(route, [10216, 9899]);
      case 'clones':
        return json(route, {
          home_location: { location_id: JITA, location_type: 'station' },
          jump_clones: [],
          last_clone_jump_date: iso(vnow() - 60 * DAY),
        });
      case 'wallet':
        return json(route, walletRows(state).balance);
      case 'wallet/journal':
        return json(route, walletRows(state).journal);
      case 'wallet/transactions':
        return json(route, walletRows(state).transactions);
      case 'orders':
        return json(route, rheaOpenOrders());
      case 'orders/history':
        return json(route, orderHistoryRows());
      case 'location':
        return json(route, { solar_system_id: docked.systemId, station_id: docked.stationId });
      case 'ship':
        return json(route, {
          ship_item_id: 1_040_000_000_001,
          ship_name: 'Slow Lantern',
          ship_type_id: MASTODON,
        });
      case 'online':
        return json(route, {
          online: true,
          last_login: iso(vnow() - 40 * MIN),
          last_logout: iso(vnow() - 9 * HOUR),
          logins: 904,
        });
      case 'assets':
        return json(route, [
          {
            item_id: 1_040_000_000_001,
            type_id: MASTODON,
            quantity: 1,
            location_id: docked.stationId,
            location_type: 'station',
            location_flag: 'Hangar',
            is_singleton: true,
          },
        ]);
      case 'assets/names':
        return json(
          route,
          method === 'POST' ? [{ item_id: 1_040_000_000_001, name: 'Slow Lantern' }] : []
        );
      case 'corporationhistory':
        return json(route, [
          { corporation_id: CORPORATION.id, record_id: 2, start_date: iso(vnow() - 300 * DAY) },
        ]);
      case 'fittings':
      case 'skills/queue':
      case 'standings':
      case 'agents_research':
      case 'loyalty/points':
      case 'blueprints':
      case 'industry/jobs':
      case 'contracts':
      case 'mail':
      case 'notifications':
      case 'notifications/contacts':
      case 'contacts':
      case 'planets':
      case 'bookmarks':
      case 'calendar':
      case 'mining':
        return json(route, []);
      case 'mail/labels':
        return json(route, { labels: [], total_unread_count: 0 });
      case 'roles':
        return json(route, {});
      case 'fatigue':
        return json(route, {});
      case 'search':
        return json(route, {});
      default:
        return json(route, []);
    }
  });
}

let currentState: V12State = 'haul';

async function installImages(page: Page) {
  await page.route('https://images.evetech.net/characters/**', async (route) => {
    const id = Number(/^\/characters\/(\d+)\//.exec(new URL(route.request().url()).pathname)?.[1]);
    if (id !== RHEA.id) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      headers: ACAO,
      body: portraitSvg(RHEA.name, 'characters', id),
    });
  });
}

export const RHEA_OVERVIEW: readonly SeededWidget[] = [
  { kind: 'wallet', size: 'M' },
  { kind: 'orders', size: 'M' },
  { kind: 'priceWatch', size: 'M' },
  { kind: 'location', size: 'S' },
  { kind: 'training', size: 'M' },
  { kind: 'netWorth', size: 'M' },
];

export interface OpenV12Options {
  state?: V12State;
  settings?: readonly { key: string; value: unknown }[];
  overview?: readonly SeededWidget[];
  before?: (page: Page) => Promise<void>;
}

export async function openV12(
  page: Page,
  path: string,
  options: OpenV12Options = {}
): Promise<void> {
  const state = options.state ?? 'haul';
  currentState = state;
  const at = setState(state);
  await page.clock.install({ time: at });
  await page.route(`**/${BLANK}`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>v12</title>' })
  );
  const common = async (p: Page) => {
    await installImages(p);
    await installPrices(p);
    await installR2(p);
    await installRheaEsi(p);
    await options.before?.(p);
  };
  await openWorld(page, `./${BLANK}`, { warm: false, before: common, overview: false });
  await putRows(
    page,
    'characters',
    [{ characterId: RHEA.id, name: RHEA.name, ownerHash: RHEA.ownerHash, addedAt: at - 300 * DAY }],
    { clear: true }
  );
  await putRows(
    page,
    'tokens',
    [
      {
        characterId: RHEA.id,
        accessToken: accessTokenFor(RHEA, ALL_SCOPES),
        refreshToken: `fake-refresh-${RHEA.id}`,
        expiresAt: EXP_SECONDS * 1000,
        scopes: [...ALL_SCOPES],
      },
    ],
    { clear: true }
  );
  await putRows(page, 'settings', [
    { key: 'activeCharacterId', value: RHEA.id },
    { key: 'sync.marketHubByCharacter', value: { [RHEA.id]: 'amarr' } },
    { key: 'sync.marketHub', value: 'amarr' },
    overviewLayoutSetting(options.overview ?? RHEA_OVERVIEW),
    { key: 'notifications.permissionPrompt', value: { seen: true, outcome: null } },
    { key: 'notifications.alertsOfferSeen', value: true },
    ...(options.settings ?? []),
  ]);
  await page.goto(path);
}

export { STATIONS, typeName, DOMAIN };

export async function seedUndercutSamples(page: Page, orderId: number): Promise<void> {
  const now = vnow();
  const samples = Array.from({ length: 18 }, (_, k) => ({
    at: now - (18 - k) * 7 * HOUR + 11 * MIN,
    problem: [1, 2, 4, 5, 7, 9, 10, 12, 13, 15, 16].includes(k) ? 'undercutStation' : 'healthy',
  }));
  await page.evaluate(
    async ({ id, rows, characterId }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('neocom');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction('orderProblemSamples', 'readwrite');
        tx.objectStore('orderProblemSamples').put({ orderId: id, characterId, samples: rows });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      database.close();
    },
    { id: orderId, rows: samples, characterId: RHEA.id }
  );
}
export { orderIdOfName } from './orders';
