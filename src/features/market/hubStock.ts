import { R2_SNAPSHOT_ORIGIN, fetchJson } from '@/features/contractSearch/r2OfferSnapshot';
import { isFiniteNumber, isPlainRecord } from '@/engine/guards';
import { stockReadings, type StockReading } from '@/engine/market/daysOfStock';

export const HUB_STOCK_SHARD_COUNT = 1024;

export function hubStockShardUrl(typeId: number): string {
  return `${R2_SNAPSHOT_ORIGIN}/hub-stock/shards/${typeId % HUB_STOCK_SHARD_COUNT}.json`;
}

export interface HubStockSeries {
  band: number;
  from: string;
  readings: readonly StockReading[];
}

function finiteValues(record: unknown): Record<string, number> {
  if (!isPlainRecord(record)) return {};
  return Object.fromEntries(
    Object.entries(record).filter((entry): entry is [string, number] => isFiniteNumber(entry[1]))
  );
}

export function parseHubStock(
  shard: unknown,
  stationId: number,
  typeId: number
): HubStockSeries | null {
  if (!isPlainRecord(shard) || !isFiniteNumber(shard.band)) return null;
  if (!isPlainRecord(shard.days) || !isPlainRecord(shard.types)) return null;
  const recorded = shard.days[String(stationId)];
  if (!isPlainRecord(recorded)) return null;
  const byStation = shard.types[String(typeId)];
  const units = finiteValues(isPlainRecord(byStation) ? byStation[String(stationId)] : undefined);
  const readings = stockReadings(recorded, units);
  if (readings.length === 0) return null;
  return { band: shard.band, from: readings[0]!.date, readings };
}

export async function loadHubStock(
  stationId: number,
  typeId: number
): Promise<HubStockSeries | null> {
  try {
    return parseHubStock(await fetchJson(hubStockShardUrl(typeId)), stationId, typeId);
  } catch {
    return null;
  }
}
