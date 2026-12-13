import type { SecurityBand } from '@/engine/securityStatus';
import { MINUTE_MS } from '@/lib/age';
import { isCapsuleGroup } from '@/engine/fittings/activeShip';
import { isPodTypeId } from '@/engine/podTypes';
import { SHIP_CATEGORY_ID } from '@/sde/categories';

export const INTERDICTOR_GROUP_ID = 541;
export const HEAVY_INTERDICTION_CRUISER_GROUP_ID = 894;
export const SMART_BOMB_GROUP_ID = 72;

const BUBBLE_HULL_GROUPS: ReadonlySet<number> = new Set([
  INTERDICTOR_GROUP_ID,
  HEAVY_INTERDICTION_CRUISER_GROUP_ID,
]);

export interface RecentKillAttacker {
  shipTypeId?: number;
  weaponTypeId?: number;
  characterId?: number;
  corporationId?: number;
  allianceId?: number;
  finalBlow?: boolean;
  damage?: number;
}

export interface RecentKillVictim {
  characterId: number | null;
  corporationId: number | null;
  allianceId: number | null;
  shipTypeId: number | null;
}

export interface RecentKill {
  killmailId: number;
  hash?: string;
  time: number;
  locationId: number | null;
  attackers: readonly RecentKillAttacker[];
  victim?: RecentKillVictim;
  value?: number | null;
  position?: { x: number; y: number; z: number };
}

export type ResolvedLocation =
  | { kind: 'stargate'; name: string; destinationSystemId: number }
  | { kind: 'station'; name: string };

export interface KillTags {
  bubble: boolean;
  smartbomb: boolean;
}

export interface KillTagContext {
  groupOf: (typeId: number) => number | undefined;
  band: SecurityBand | null;
}

export function classifyKillTags(kill: RecentKill, { groupOf, band }: KillTagContext): KillTags {
  const groupOfAttackerType = (typeId: number | undefined) =>
    typeId === undefined ? undefined : groupOf(typeId);
  const bubble =
    band === 'nullsec' &&
    kill.attackers.some((attacker) => {
      const group = groupOfAttackerType(attacker.shipTypeId);
      return group !== undefined && BUBBLE_HULL_GROUPS.has(group);
    });
  const smartbomb = kill.attackers.some(
    (attacker) => groupOfAttackerType(attacker.weaponTypeId) === SMART_BOMB_GROUP_ID
  );
  return { bubble, smartbomb };
}

export interface RecentKillView extends RecentKill, KillTags {}

export const SHIP_AND_POD_WINDOW_MS = 15 * MINUTE_MS;

type VictimLoss = {
  time: number;
  victim?: { characterId: number | null; shipTypeId: number | null };
};

export function groupVictimKills<T extends VictimLoss>(kills: readonly T[]): [T, ...T[]][] {
  const isPod = (kill: T) => isPodTypeId(kill.victim?.shipTypeId);
  const shipOf = (pod: T): T | undefined => {
    const pilot = pod.victim?.characterId ?? null;
    if (pilot === null) return undefined;
    return kills
      .filter(
        (ship) =>
          !isPod(ship) &&
          ship.victim?.characterId === pilot &&
          pod.time >= ship.time &&
          pod.time - ship.time <= SHIP_AND_POD_WINDOW_MS
      )
      .sort((a, b) => b.time - a.time)[0];
  };
  const groups = new Map<T, [T, ...T[]]>();
  for (const kill of kills) {
    const head = (isPod(kill) ? shipOf(kill) : undefined) ?? kill;
    const group: [T, ...T[]] = groups.get(head) ?? [head];
    groups.set(head, group);
    if (kill !== head) group.push(kill);
  }
  return [...groups.values()];
}

export interface HullKillCount {
  groupId: number;
  kills: number;
}

export function hullClassKillCounts(
  kills: readonly RecentKill[],
  groupOf: (typeId: number) => number | undefined
): HullKillCount[] {
  const counts = new Map<number, number>();
  for (const kill of kills) {
    const groups = new Set<number>();
    for (const attacker of kill.attackers) {
      if (attacker.shipTypeId === undefined) continue;
      const group = groupOf(attacker.shipTypeId);
      if (group !== undefined) groups.add(group);
    }
    for (const group of groups) counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  return [...counts]
    .map(([groupId, kills]) => ({ groupId, kills }))
    .sort((a, b) => b.kills - a.kills || a.groupId - b.groupId);
}

export const ATTACKER_CAP = 15;

export function capAttackers<T extends RecentKillAttacker>(
  attackers: readonly T[],
  max: number
): { shown: T[]; more: number } {
  if (attackers.length <= max) return { shown: [...attackers], more: 0 };
  const shown = attackers.slice(0, max);
  const blow = attackers.findIndex((attacker) => attacker.finalBlow === true);
  if (blow >= max) shown[max - 1] = attackers[blow] as T;
  return { shown, more: attackers.length - max };
}

export interface RecentKillLocation extends KillTags {
  key: string;
  kind: 'stargate' | 'station' | 'other';
  name: string | null;
  onPath: boolean;
  count: number;
  minutesSinceLast: number;
  kills: RecentKillView[];
  hulls: HullKillCount[];
}

export interface RecentKillsSummary extends KillTags {
  count: number;
  ships: number;
  pods: number;
  minutesSinceLast: number | null;
  locations: RecentKillLocation[];
  hulls: HullKillCount[];
}

export interface RecentKillsContext extends KillTagContext {
  categoryOf: (groupId: number) => number | undefined;
  locations: ReadonlyMap<number, ResolvedLocation>;
  pathNeighbours: ReadonlySet<number>;
  now: number;
}

const OTHER_KEY = 'other';

export function minutesBefore(now: number, time: number): number {
  return Math.max(0, Math.floor((now - time) / MINUTE_MS));
}

export function summarizeRecentKills(
  kills: readonly RecentKill[],
  context: RecentKillsContext
): RecentKillsSummary {
  const groups = new Map<string, RecentKillLocation & { latest: number }>();
  let latest: number | null = null;
  let ships = 0;
  let pods = 0;
  let bubble = false;
  let smartbomb = false;

  for (const kill of kills) {
    const tags = classifyKillTags(kill, context);
    bubble ||= tags.bubble;
    smartbomb ||= tags.smartbomb;
    latest = latest === null ? kill.time : Math.max(latest, kill.time);
    const victimType = kill.victim?.shipTypeId;
    const victimGroup = victimType == null ? undefined : context.groupOf(victimType);
    if (isCapsuleGroup(victimGroup)) pods += 1;
    else if (victimGroup !== undefined && context.categoryOf(victimGroup) === SHIP_CATEGORY_ID) {
      ships += 1;
    }

    const resolved = kill.locationId === null ? undefined : context.locations.get(kill.locationId);
    const key = resolved ? String(kill.locationId) : OTHER_KEY;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        kind: resolved?.kind ?? 'other',
        name: resolved?.name ?? null,
        onPath:
          resolved?.kind === 'stargate' && context.pathNeighbours.has(resolved.destinationSystemId),
        count: 0,
        minutesSinceLast: 0,
        kills: [],
        hulls: [],
        bubble: false,
        smartbomb: false,
        latest: kill.time,
      };
      groups.set(key, group);
    }
    group.count += 1;
    group.kills.push({ ...kill, ...tags });
    group.latest = Math.max(group.latest, kill.time);
    group.bubble ||= tags.bubble;
    group.smartbomb ||= tags.smartbomb;
  }

  const locations = [...groups.values()]
    .sort((a, b) => b.count - a.count || b.latest - a.latest)
    .map(({ latest: groupLatest, ...group }) => {
      const newestFirst = [...group.kills].sort((a, b) => b.time - a.time);
      return {
        ...group,
        kills: newestFirst,
        hulls: hullClassKillCounts(newestFirst, context.groupOf),
        minutesSinceLast: minutesBefore(context.now, groupLatest),
      };
    });

  return {
    count: kills.length,
    ships,
    pods,
    minutesSinceLast: latest === null ? null : minutesBefore(context.now, latest),
    bubble,
    smartbomb,
    locations,
    hulls: hullClassKillCounts(kills, context.groupOf),
  };
}
