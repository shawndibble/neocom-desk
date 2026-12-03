import type { StationServiceKey, StationServicesData } from '@/sde/marketTypes';

export const NEAREST_LIMIT = 5;

export interface NearestCandidate {
  systemId: number;
  name: string;
  detail?: string;
  group?: number;
  ref?: number;
}

export interface NearestPlace {
  systemId: number;
  name: string;
  detail?: string;
  ref?: number;
  jumps: number;
}

const byRank = (a: NearestPlace, b: NearestPlace) =>
  a.jumps - b.jumps ||
  a.name.localeCompare(b.name) ||
  (a.detail ?? '').localeCompare(b.detail ?? '');

export function rankNearest(
  jumps: ReadonlyMap<number, number>,
  candidates: readonly NearestCandidate[],
  limit = NEAREST_LIMIT
): NearestPlace[] {
  const best = new Map<number, NearestPlace>();
  for (const { systemId, name, detail, group = systemId, ref } of candidates) {
    const count = jumps.get(systemId);
    if (count === undefined) continue;
    const place: NearestPlace = {
      systemId,
      name,
      jumps: count,
      ...(detail && { detail }),
      ...(ref !== undefined && { ref }),
    };
    const kept = best.get(group);
    if (!kept || byRank(place, kept) < 0) best.set(group, place);
  }
  return [...best.values()].sort(byRank).slice(0, limit);
}

export interface StationRow {
  stationId: number;
  systemId: number;
  mask: number;
}

export function decodeStations(data: StationServicesData): StationRow[] {
  const rows: StationRow[] = [];
  for (let i = 0; i < data.stations.length; i += 3)
    rows.push({
      stationId: data.stations[i],
      systemId: data.stations[i + 1],
      mask: data.stations[i + 2],
    });
  return rows;
}

export function stationsWithService(
  data: StationServicesData,
  service: StationServiceKey
): { stationId: number; systemId: number }[] {
  const bit = data.services.indexOf(service);
  if (bit < 0) return [];
  return decodeStations(data).flatMap(({ stationId, systemId, mask }) =>
    mask & (1 << bit) ? [{ stationId, systemId }] : []
  );
}
