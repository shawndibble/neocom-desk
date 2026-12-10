import { isFiniteNumber, isPlainRecord } from './guards.js';
import type { HubOrder } from './hubOrderActivity.js';
import { addDays } from './marketOpenPrices.js';
import { DAY_MS, HOUR_MS, MINUTE_MS, utcDay } from './timeConstants.js';

export const NEAR_BEST_BAND = 0.1;
export const STOCK_CLOSE_WINDOW_MS = 2 * HOUR_MS;
export const HUB_STOCK_WINDOW_DAYS = 400;
export const HUB_STOCK_SHARD_COUNT = 1024;
export const HUB_STOCK_R2_PREFIX = 'hub-stock/';

export function hubStockShardIndexKey(shard: number): string {
  return `${HUB_STOCK_R2_PREFIX}shards/${shard}.json`;
}

export function hubStockShardKey(typeId: number): string {
  return hubStockShardIndexKey(typeId % HUB_STOCK_SHARD_COUNT);
}

export function nearBestSellUnits(orders: Iterable<HubOrder>): Map<number, number> {
  const byType = new Map<number, HubOrder[]>();
  for (const order of orders) {
    if (order.isBuy || !(order.remain > 0) || !(order.price > 0)) continue;
    const list = byType.get(order.typeId);
    if (list) list.push(order);
    else byType.set(order.typeId, [order]);
  }
  const units = new Map<number, number>();
  for (const [typeId, list] of byType) {
    const limit =
      list.reduce((best, o) => Math.min(best, o.price), Infinity) * (1 + NEAR_BEST_BAND);
    units.set(
      typeId,
      list.reduce((sum, o) => (o.price <= limit ? sum + o.remain : sum), 0)
    );
  }
  return units;
}

export interface ClosingReading {
  day: string;
  minute: number;
}

export function closingReading(prevAsOf: number, nextAsOf: number): ClosingReading | null {
  const day = utcDay(prevAsOf);
  if (utcDay(nextAsOf) <= day) return null;
  const dayStart = Date.parse(`${day}T00:00:00Z`);
  if (dayStart + DAY_MS - prevAsOf > STOCK_CLOSE_WINDOW_MS) return null;
  return { day, minute: Math.floor((prevAsOf - dayStart) / MINUTE_MS) };
}

export interface HubClose extends ClosingReading {
  stationId: number;
  units: ReadonlyMap<number, number>;
}

type DayValues = Record<string, number>;

export interface HubStockShard {
  band: number;
  days: Record<string, DayValues>;
  types: Record<string, Record<string, DayValues>>;
}

function isDayValues(value: unknown): value is DayValues {
  return isPlainRecord(value) && Object.values(value).every(isFiniteNumber);
}

function isStationDays(value: unknown): value is Record<string, DayValues> {
  return isPlainRecord(value) && Object.values(value).every(isDayValues);
}

export function parseHubStockShard(raw: unknown): HubStockShard | null {
  if (!isPlainRecord(raw) || !isFiniteNumber(raw.band)) return null;
  if (!isStationDays(raw.days) || !isPlainRecord(raw.types)) return null;
  if (!Object.values(raw.types).every(isStationDays)) return null;
  return raw as unknown as HubStockShard;
}

function since(values: DayValues, cutoff: string): DayValues {
  return Object.fromEntries(Object.entries(values).filter(([day]) => day >= cutoff));
}

function sinceByStation(stations: Record<string, DayValues>, cutoff: string) {
  return Object.fromEntries(
    Object.entries(stations)
      .map(([stationId, values]) => [stationId, since(values, cutoff)] as const)
      .filter(([, values]) => Object.keys(values).length > 0)
  );
}

export function mergeStockShard(
  stored: HubStockShard | null,
  shard: number,
  closes: readonly HubClose[]
): HubStockShard {
  const days: Record<string, DayValues> = { ...stored?.days };
  const types: Record<string, Record<string, DayValues>> = { ...stored?.types };
  for (const close of closes) {
    days[close.stationId] = { ...days[close.stationId], [close.day]: close.minute };
    for (const [typeId, units] of close.units) {
      if (typeId % HUB_STOCK_SHARD_COUNT !== shard || !(units > 0)) continue;
      types[typeId] = {
        ...types[typeId],
        [close.stationId]: { ...types[typeId]?.[close.stationId], [close.day]: units },
      };
    }
  }
  const newest = Object.values(days)
    .flatMap((values) => Object.keys(values))
    .reduce((max, day) => (day > max ? day : max), '');
  const cutoff = addDays(newest, -(HUB_STOCK_WINDOW_DAYS - 1));
  return {
    band: NEAR_BEST_BAND,
    days: sinceByStation(days, cutoff),
    types: Object.fromEntries(
      Object.entries(types)
        .map(([typeId, stations]) => [typeId, sinceByStation(stations, cutoff)] as const)
        .filter(([, stations]) => Object.keys(stations).length > 0)
    ),
  };
}
