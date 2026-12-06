import { isNpcStationId, isStargateId } from '@/esi/locationIds';
import type { ResolvedLocation } from '@/engine/route/recentKills';
import type { GateRecord } from '@/engine/starMap/gateKills';
import {
  fetchRegionRecentKills,
  fetchSystemRecentKills,
  type RegionRecentKillsResult,
  type SystemRecentKillsResult,
} from '@/lib/zkillboard';
import { loadGroupCategories, loadTypes } from '@/sde/loadSde';
import { lookupNpcStation } from '@/sde/npcStations';
import { lookupStargate } from '@/sde/celestials';
import { stargateName } from '@/sde/celestialNames';
import { getUniverseStargate } from '@/sde/universeRecords';
import { lookupSolarSystem } from '@/sde/solarSystems';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/lib/age';

export const RECENT_KILLS_TTL_MS = 5 * MINUTE_MS;
export const HOUR_SECONDS = HOUR_MS / 1000;
export const DAY_SECONDS = DAY_MS / 1000;

export function recentKillsTtlMs(pastSeconds: number): number {
  return pastSeconds > HOUR_SECONDS ? 3 * RECENT_KILLS_TTL_MS : RECENT_KILLS_TTL_MS;
}

const killsCache = new Map<string, { at: number; result: Promise<SystemRecentKillsResult> }>();
const regionCache = new Map<string, { at: number; result: Promise<RegionRecentKillsResult> }>();
const stargateCache = new Map<number, Promise<GateRecord | null>>();

export async function loadSystemRecentKills(
  systemId: number,
  now: number = Date.now(),
  pastSeconds: number = HOUR_SECONDS
): Promise<SystemRecentKillsResult> {
  const key = `${systemId}:${pastSeconds}`;
  const cached = killsCache.get(key);
  if (cached && now - cached.at < recentKillsTtlMs(pastSeconds)) return cached.result;
  const entry = { at: now, result: fetchSystemRecentKills(systemId, pastSeconds) };
  killsCache.set(key, entry);
  const result = await entry.result;
  if (!result.ok && killsCache.get(key) === entry) killsCache.delete(key);
  return result;
}

export async function loadRegionRecentKills(
  regionId: number,
  now: number = Date.now(),
  pastSeconds: number = HOUR_SECONDS
): Promise<RegionRecentKillsResult> {
  const key = `${regionId}:${pastSeconds}`;
  const cached = regionCache.get(key);
  if (cached && now - cached.at < recentKillsTtlMs(pastSeconds)) return cached.result;
  const entry = { at: now, result: fetchRegionRecentKills(regionId, pastSeconds) };
  regionCache.set(key, entry);
  const result = await entry.result;
  if (!result.ok && regionCache.get(key) === entry) regionCache.delete(key);
  return result;
}

async function bakedStargate(stargateId: number): Promise<GateRecord | null> {
  const gate = await lookupStargate(stargateId);
  const destination = gate && (await lookupSolarSystem(gate.destinationSystemId));
  if (!gate || !destination) return null;
  return {
    system_id: gate.systemId,
    name: stargateName(destination.name),
    destination: { system_id: gate.destinationSystemId },
    position: gate.position,
  };
}

async function fetchStargate(stargateId: number): Promise<GateRecord | null> {
  const baked = await bakedStargate(stargateId).catch(() => null);
  return baked ?? (await getUniverseStargate(stargateId)).data;
}

export function loadStargate(stargateId: number): Promise<GateRecord | null> {
  let pending = stargateCache.get(stargateId);
  if (!pending) {
    pending = fetchStargate(stargateId).catch(() => null);
    void pending.then((gate) => {
      if (gate === null) stargateCache.delete(stargateId);
    });
    stargateCache.set(stargateId, pending);
  }
  return pending;
}

async function resolveStargate(stargateId: number): Promise<ResolvedLocation | null> {
  const gate = await loadStargate(stargateId);
  return gate
    ? { kind: 'stargate', name: gate.name, destinationSystemId: gate.destination.system_id }
    : null;
}

async function resolveStation(stationId: number): Promise<ResolvedLocation | null> {
  const station = await lookupNpcStation(stationId).catch(() => undefined);
  return station ? { kind: 'station', name: station.name } : null;
}

export async function resolveKillLocations(
  locationIds: readonly number[]
): Promise<ReadonlyMap<number, ResolvedLocation>> {
  const resolved = new Map<number, ResolvedLocation>();
  await Promise.all(
    [...new Set(locationIds)].map(async (id) => {
      const location = isStargateId(id)
        ? await resolveStargate(id)
        : isNpcStationId(id)
          ? await resolveStation(id)
          : null;
      if (location) resolved.set(id, location);
    })
  );
  return resolved;
}

export async function loadTypeGroups(): Promise<(typeId: number) => number | undefined> {
  const types = await loadTypes().catch(() => null);
  return (typeId) => types?.[String(typeId)]?.groupID;
}

export async function loadGroupCategory(): Promise<(groupId: number) => number | undefined> {
  const categories = await loadGroupCategories().catch(() => null);
  return (groupId) => categories?.[String(groupId)];
}

export function clearRouteKillCaches(): void {
  killsCache.clear();
  regionCache.clear();
  stargateCache.clear();
}
