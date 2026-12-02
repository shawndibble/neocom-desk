import {
  addPairToDay,
  decodeHubOrders,
  diffHubOrders,
  encodeHubOrders,
  parseHubActivityDay,
  type HubOrderFold,
} from './hubOrderActivity.js';
import { SNAPSHOT_HUBS } from './marketOpenPrices.js';
import type { R2Get, R2Put } from './r2Client.js';
import { HOUR_MS, utcDay } from './timeConstants.js';

export const MAX_PAIR_SPAN_MS = 2 * HOUR_MS;

const STATE_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const DAY_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' };

export function hubActivityStateKey(stationId: number): string {
  return `hub-activity-state/${stationId}.json`;
}

export function hubActivityDayKey(stationId: number, day: string): string {
  return `hub-activity/${stationId}/${day}.json`;
}

async function publishStation(
  deps: { get: R2Get; put: R2Put },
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
    diffHubOrders(prev.orders, next, asOf),
    prev.asOf,
    asOf
  );
  const body = JSON.stringify(day);
  await deps.put(dayKey, body, DAY_HEADERS);
  return { orders: next.size, stateBytes: state.length, dayBytes: body.length };
}

export async function publishHubActivity(
  deps: { get: R2Get; put: R2Put },
  orders: HubOrderFold,
  asOf: number
): Promise<void> {
  const failures: string[] = [];
  for (const hub of SNAPSHOT_HUBS) {
    try {
      const sizes = await publishStation(deps, hub.stationId, orders, asOf);
      console.info('Hub activity', { hub: hub.id, asOf, ...sizes });
    } catch (error) {
      failures.push(`${hub.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failures.length > 0) {
    throw new Error(`Hub activity: ${failures.length} hubs failed: ${failures.join('; ')}`);
  }
}
