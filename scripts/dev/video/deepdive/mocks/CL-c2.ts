/**
 * C2 mock: Drone Damage Amplifier II on sale at stations across many regions within 20 jumps of
 * Nourvukaiken. Oisio is cheapest; two sells are priced 6x and 7x the best (bait); a few orders sit
 * in player structures so "NPC stations only" has something to hide.
 */
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { DRONE_AMP, DRONE_AMP_PRICE, jumpsUnder } from './D5-route';

const data = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(`../../../../../public/data/market/${file}`, import.meta.url), 'utf8'));
interface SystemRow { id: number; name: string; security: number; regionId: number }
interface StationRow { id: number; name: string; systemId: number }
const systems = new Map(data<SystemRow[]>('systems.json').map((row) => [row.id, row]));
const stations = data<StationRow[]>('stations.json');

const hash = (n: number) => Math.abs(Math.imul(n ^ (n >>> 15), 2246822519) ^ Math.imul(n, 3266489917)) >>> 3;

const FORCED: Record<number, number> = {
  60003832: 1.092,
  60003826: 0.962,
  60003760: 1.034,
  60003844: 0.931,
  60003856: 0.964,
  60004417: 0.985,
};

export const STRUCTURES = [
  { id: 1_040_000_000_101, name: 'Hanzo Tower - Lantern Exchange', system: 30001379, factor: 0.918 },
  { id: 1_040_000_000_202, name: 'Aroha Dock - Salt Market', system: 30001376, factor: 0.99 },
  { id: 1_040_000_000_303, name: 'Verge Citadel - Open Shelf', system: 30002799, factor: 0.944 },
];

const NEAR = stations.filter((station) => {
  if (station.id in FORCED) return true;
  const jumps = jumpsUnder('shortest', station.systemId);
  return jumps !== null && jumps <= 20 && hash(station.id) % 19 === 0;
});

export function c2RegionOrders(regionId: number): unknown[] {
  const orders: unknown[] = [];
  let id = regionId * 1000 + 6_000_000_000;
  const base = (stationId: number, systemId: number, price: number, remain: number, hours: number) => ({
    order_id: id++,
    type_id: DRONE_AMP,
    location_id: stationId,
    system_id: systemId,
    is_buy_order: false,
    price: Math.round(price * 100) / 100,
    volume_total: 60,
    volume_remain: remain,
    min_volume: 1,
    duration: 90,
    range: 'region',
    issued: new Date(Date.now() - hours * 3_600_000).toISOString(),
  });
  for (const station of NEAR) {
    const row = systems.get(station.systemId);
    if (!row || row.regionId !== regionId) continue;
    const seed = hash(station.id + 7);
    const factor = FORCED[station.id] ?? 1.05 + (seed % 100) / 1000;
    const count = station.id in FORCED ? 3 : 1 + (seed % 2);
    for (let n = 0; n < count; n += 1) {
      orders.push(
        base(station.id, station.systemId, DRONE_AMP_PRICE * (factor + n * 0.006), station.id === 60003844 ? 38 - n * 9 : 4 + ((seed >> n) % 22), 2 + ((seed + n * 7) % 60))
      );
    }
    if (station.id === 60003832) orders.push(base(station.id, station.systemId, DRONE_AMP_PRICE * 11.5, 3, 30));
    if (station.id === 60003760) orders.push(base(station.id, station.systemId, DRONE_AMP_PRICE * 12.5, 2, 44));
    orders.push({ ...base(station.id, station.systemId, DRONE_AMP_PRICE * (0.84 + (seed % 40) / 1000), 20 + (seed % 20), 9), is_buy_order: true, volume_total: 40 });
  }
  for (const structure of STRUCTURES) {
    if (systems.get(structure.system)?.regionId !== regionId) continue;
    orders.push(base(structure.id, structure.system, DRONE_AMP_PRICE * structure.factor, 14, 6));
  }
  return orders;
}

const json = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
  body: JSON.stringify(body),
});

export async function installC2Market(page: Page) {
  await page.route(/esi\.evetech\.net\/.*markets\/(\d+)\/orders/, (route) => {
    const url = new URL(route.request().url());
    const regionId = Number(/markets\/(\d+)\/orders/.exec(url.pathname)![1]);
    if (Number(url.searchParams.get('type_id')) !== DRONE_AMP) return route.fallback();
    return route.fulfill(json(c2RegionOrders(regionId)));
  });
  await page.route(/esi\.evetech\.net\/.*universe\/structures\/(\d+)/, (route) => {
    const id = Number(/structures\/(\d+)/.exec(route.request().url())![1]);
    const structure = STRUCTURES.find((s) => s.id === id);
    if (!structure) return route.fallback();
    return route.fulfill(json({ name: structure.name, owner_id: 98000001, solar_system_id: structure.system, type_id: 35832 }));
  });
}
