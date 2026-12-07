import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mix } from '../../../sandbox/gen';
import { DAY_MS as DAY } from '../../../../../src/lib/age';
import { worldNow } from '../../world/clock';
import { findJumpRoute } from '../../../../../src/engine/route/jumpRoute';

const data = <T>(file: string): T =>
  JSON.parse(
    readFileSync(new URL(`../../../../../public/data/market/${file}`, import.meta.url), 'utf8')
  );
const systems = data<{ id: number; security: number; regionId: number }[]>('systems.json');
const stations = data<{ id: number; systemId: number }[]>('stations.json');
const graph = new Map(
  Object.entries(data<Record<string, number[]>>('jumps.json')).map(([k, v]) => [Number(k), v])
);
const sysById = new Map(systems.map((s) => [s.id, s]));
const stationSystem = new Map(stations.map((s) => [s.id, s.systemId]));
const regionOf = (stationId: number) =>
  sysById.get(stationSystem.get(stationId) ?? 0)?.regionId ?? 0;
const jumpsBetween = (a: number, b: number): number | null => {
  const route = findJumpRoute(graph, stationSystem.get(a)!, stationSystem.get(b)!, {
    preference: 'shortest',
    securityOf: (id) => sysById.get(id)?.security,
  });
  return route.kind === 'route' ? route.systems.length - 1 : null;
};

export const SINQ = 10000032;
export const HEIMATAR = 10000030;
const FORGE = 10000002;
export const GOING_RATE = 90;
export const CHOSEN_MULTIPLE = 2.4;

const DODIXIE = 60011866;
const BALLE = 60014740;
const AUNIA = 60011872;
const EGLENNAERT = 60011863;

const pool = (region: number) =>
  stations
    .filter((s) => sysById.get(s.systemId)?.regionId === region && s.systemId !== 30002634)
    .map((s) => s.id);
const sinqPool = pool(SINQ);
const heimatarPool = pool(HEIMATAR);
const forgePool = pool(FORGE).slice(0, 12);

interface Row {
  contractId: number;
  regionId: number;
  originLocationId: number;
  destinationLocationId: number;
  reward: number;
  volume: number;
  collateral: number;
  daysToComplete: number;
  dateExpired: number;
}

const rateOf = (row: Row): number | null => {
  const jumps = jumpsBetween(row.originLocationId, row.destinationLocationId);
  return jumps === null ? null : row.reward / Math.max(jumps, 1) / row.volume;
};

function make(
  id: number,
  origin: number,
  dest: number,
  volume: number,
  perJump: number,
  collateral: number,
  days = 5
): Row | null {
  const jumps = jumpsBetween(origin, dest);
  if (jumps === null) return null;
  return {
    contractId: 191_000_000 + id,
    regionId: regionOf(origin),
    originLocationId: origin,
    destinationLocationId: dest,
    reward: Math.round((perJump * Math.max(jumps, 1)) / 1000) * 1000,
    volume,
    collateral,
    daysToComplete: days,
    dateExpired: worldNow() + (2 + (id % 9)) * DAY,
  };
}

export function courierRows(): Row[] {
  const rows: Row[] = [];
  let id = 100;
  const sizes = [800, 1_500, 3_200, 6_500, 9_000, 14_000, 22_000, 30_000, 52_000, 88_000, 120_000];
  while (rows.length < 56 && id < 4_000) {
    id += 1;
    const originPool = id % 5 === 0 ? forgePool : sinqPool;
    const destPool = [sinqPool, forgePool, heimatarPool][id % 3];
    const origin = originPool[mix(id * 3) % originPool.length];
    const dest = destPool[mix(id * 7 + 1) % destPool.length];
    if (origin === dest || regionOf(origin) === regionOf(dest)) continue;
    if (regionOf(origin) === HEIMATAR) continue;
    const volume = sizes[mix(id * 11) % sizes.length];
    const factor = 0.55 + (mix(id * 13) % 100) / 100;
    const perJumpCap = 1_500_000;
    const perJump = Math.min(
      GOING_RATE * factor * volume,
      perJumpCap * (0.12 + (mix(id * 17 + 3) % 1000) / 1250)
    );
    const row = make(
      id,
      origin,
      dest,
      volume,
      perJump,
      120_000_000 + (mix(id * 5) % 9) * 140_000_000,
      3 + (id % 12)
    );
    if (row) rows.push(row);
  }

  const reverse = [
    make(901, EGLENNAERT, DODIXIE, 14_000, GOING_RATE * 1.1 * 14_000, 300_000_000),
    make(902, AUNIA, DODIXIE, 6_500, GOING_RATE * 0.9 * 6_500, 200_000_000),
  ].filter((row): row is Row => row !== null);
  rows.push(...reverse);

  const top = make(1, DODIXIE, BALLE, 24_000, 2_600_000, 900_000_000, 3)!;
  const chosen = make(
    2,
    DODIXIE,
    EGLENNAERT,
    12_000,
    GOING_RATE * CHOSEN_MULTIPLE * 12_000,
    700_000_000,
    7
  )!;
  rows.push(top, chosen);

  for (let pass = 0; pass < 8; pass += 1) {
    const rates = rows
      .map(rateOf)
      .filter((rate): rate is number => rate !== null)
      .sort((a, b) => a - b);
    const mid = rates.length >> 1;
    const median = rates.length % 2 ? rates[mid] : (rates[mid - 1] + rates[mid]) / 2;
    const jumps = jumpsBetween(chosen.originLocationId, chosen.destinationLocationId)!;
    chosen.reward =
      Math.round((median * CHOSEN_MULTIPLE * chosen.volume * Math.max(jumps, 1)) / 1000) * 1000;
  }
  return rows;
}

export async function installV10Courier(page: Page) {
  const rows = courierRows();
  const object = 'courier-contracts/rows.v10.json';
  await page.route('https://data.neocomdesk.com/courier-contracts/**', (route) => {
    const body = route.request().url().endsWith('/index.json')
      ? { lastSyncedAt: worldNow() - 12 * 60_000, count: rows.length, object }
      : rows;
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(body),
    });
  });
}
