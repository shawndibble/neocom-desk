import {
  addPairToDay,
  decodeHubOrders,
  diffHubOrders,
  encodeHubOrders,
  parseHubActivityDay,
  type HubOrderFold,
} from './hubOrderActivity.js';
import { forEachSnapshotHub } from './forEachSnapshotHub.js';
import type { R2Get, R2Put } from './r2Client.js';
import { HOUR_MS, utcDay } from './timeConstants.js';

export const MAX_PAIR_SPAN_MS = 2 * HOUR_MS;

export interface R2Deps {
  get: R2Get;
  put: R2Put;
}

const STATE_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const DAY_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' };

export function hubActivityStateKey(stationId: number): string {
  return `hub-activity-state/${stationId}.json`;
}

export function hubActivityDayKey(stationId: number, day: string): string {
  return `hub-activity/${stationId}/${day}.json`;
}

async function publishStation(
  deps: R2Deps,
  stationId: number,
  orders: HubOrderFold,
  asOf: number
): Promise<{ orders: number; stateBytes: number; dayBytes: number | null }> {
  const prev = decodeHubOrders(await deps.get(hubActivityStateKey(stationId)));
  const next = orders.orders(stationId);
  if (prev && prev.asOf >= asOf) return { orders: next.size, stateBytes: 0, dayBytes: null };
  const state = JSON.stringify(encodeHubOrders(stationId, asOf, next));
  await deps.put(hubActivityStateKey(stationId), state, STATE_HEADERS);
  if (!prev || asOf - prev.asOf > MAX_PAIR_SPAN_MS) {
    return { orders: next.size, stateBytes: state.length, dayBytes: null };
  }
  const dayKey = hubActivityDayKey(stationId, utcDay(asOf));
  const stored = parseHubActivityDay(await deps.get(dayKey));
  const day = addPairToDay(
    stored,
    stationId,
    diffHubOrders(prev.orders, next, prev.asOf, asOf),
    prev.asOf,
    asOf
  );
  const body = JSON.stringify(day);
  await deps.put(dayKey, body, DAY_HEADERS);
  return { orders: next.size, stateBytes: state.length, dayBytes: body.length };
}

export async function publishHubActivity(
  deps: R2Deps,
  orders: HubOrderFold,
  asOf: number
): Promise<void> {
  if (orders.unreadableColumns) {
    throw new Error(
      `Hub activity: snapshot is missing ${orders.unreadableColumns.join(', ')}; nothing diffed`
    );
  }
  await forEachSnapshotHub('Hub activity', async (hub) => {
    const sizes = await publishStation(deps, hub.stationId, orders, asOf);
    console.info('Hub activity', { hub: hub.id, asOf, ...sizes });
  });
}
