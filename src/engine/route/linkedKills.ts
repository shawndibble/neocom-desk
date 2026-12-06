import { MINUTE_MS } from '@/lib/age';
import { jumpDistancesFrom, type JumpGraph } from './jumpRoute';
import type { SecurityBand } from '@/engine/securityStatus';
import {
  classifyKillTags,
  hullClassKillCounts,
  minutesBefore,
  type RecentKill,
  type RecentKillLocation,
} from './recentKills';

const WINDOW_MS = 60 * MINUTE_MS;
const RADIUS_JUMPS = 2;

export interface LinkedKill extends RecentKill {
  systemId: number;
}

export interface LinkableKill extends LinkedKill {
  pilots: ReadonlySet<number>;
}

export interface LinkedKillShip {
  shipTypeId: number;
  pilots: number;
}

export interface LinkedKillGroup {
  id: number;
  pilots: number;
  kills: readonly LinkedKill[];
  systems: number;
  firstTime: number;
  lastTime: number;
  lastSystemId: number;
  lastJumps: number | null;
  ships: readonly LinkedKillShip[];
}

const VIRTUAL_ORIGIN = 0;

export function routeJumpDistances(
  graph: JumpGraph,
  routeIds: readonly number[]
): ReadonlyMap<number, number> {
  const linked = new Map(graph).set(VIRTUAL_ORIGIN, [...new Set(routeIds)]);
  const distances = new Map<number, number>();
  for (const [systemId, jumps] of jumpDistancesFrom(linked, VIRTUAL_ORIGIN)) {
    if (systemId !== VIRTUAL_ORIGIN) distances.set(systemId, jumps - 1);
  }
  return distances;
}

function pilotsOf(kill: RecentKill): Set<number> {
  return new Set(
    kill.attackers.flatMap((a) => (a.characterId === undefined ? [] : [a.characterId]))
  );
}

function components(kills: readonly LinkableKill[]): number[][] {
  const parent = kills.map((_, index) => index);
  const find = (index: number): number => {
    while (parent[index] !== index) index = parent[index] = parent[parent[index]];
    return index;
  };
  const killsOfPilot = new Map<number, number[]>();
  kills.forEach(({ pilots }, index) => {
    for (const pilot of pilots) {
      const list = killsOfPilot.get(pilot);
      if (list) list.push(index);
      else killsOfPilot.set(pilot, [index]);
    }
  });
  const shared = new Map<number, number>();
  for (const indexes of killsOfPilot.values()) {
    const root = find(indexes[0]);
    if (indexes.every((index) => find(index) === root)) continue;
    for (let i = 0; i < indexes.length; i++) {
      for (let j = i + 1; j < indexes.length; j++) {
        const [a, b] = [indexes[i], indexes[j]];
        if (find(a) === find(b)) continue;
        const key = a * kills.length + b;
        const count = (shared.get(key) ?? 0) + 1;
        shared.set(key, count);
        if (count >= Math.min(2, kills[a].pilots.size, kills[b].pilots.size)) {
          parent[find(a)] = find(b);
        }
      }
    }
  }
  const groups = new Map<number, number[]>();
  kills.forEach((_, index) => {
    const root = find(index);
    const list = groups.get(root);
    if (list) list.push(index);
    else groups.set(root, [index]);
  });
  return [...groups.values()];
}

function shipsOf(kills: readonly LinkedKill[], core: ReadonlySet<number>): LinkedKillShip[] {
  const pilotsByShip = new Map<number, Set<number>>();
  for (const kill of kills) {
    for (const { characterId, shipTypeId } of kill.attackers) {
      if (characterId === undefined || shipTypeId === undefined || !core.has(characterId)) continue;
      pilotsByShip.set(shipTypeId, (pilotsByShip.get(shipTypeId) ?? new Set()).add(characterId));
    }
  }
  return [...pilotsByShip]
    .map(([shipTypeId, pilots]) => ({ shipTypeId, pilots: pilots.size }))
    .sort((a, b) => b.pilots - a.pilots || a.shipTypeId - b.shipTypeId);
}

export function linkableKills(
  killsBySystem: ReadonlyMap<number, readonly RecentKill[]>
): LinkableKill[] {
  return [...killsBySystem].flatMap(([systemId, systemKills]) =>
    systemKills.flatMap((kill) => {
      const pilots = pilotsOf(kill);
      return pilots.size === 0 ? [] : [{ ...kill, systemId, pilots }];
    })
  );
}

function corePilots(members: readonly LinkableKill[]): Set<number> {
  const seen = new Map<number, number>();
  for (const { pilots } of members) {
    for (const pilot of pilots) seen.set(pilot, (seen.get(pilot) ?? 0) + 1);
  }
  return new Set([...seen].flatMap(([pilot, count]) => (count >= 2 ? [pilot] : [])));
}

export function groupLinkedKills(
  linkable: readonly LinkableKill[],
  jumpsFromRoute: ReadonlyMap<number, number>,
  now: number
): LinkedKillGroup[] {
  const recent = linkable.filter((kill) => now - kill.time <= WINDOW_MS);
  const jumpsOf = (systemId: number) => jumpsFromRoute.get(systemId) ?? null;
  const isNear = (kill: LinkedKill) => {
    const jumps = jumpsOf(kill.systemId);
    return jumps !== null && jumps <= RADIUS_JUMPS;
  };

  return components(recent)
    .map((indexes) => indexes.map((index) => recent[index]).sort((a, b) => b.time - a.time))
    .filter(
      (members) => new Set(members.map((kill) => kill.systemId)).size >= 2 && members.some(isNear)
    )
    .map((members): LinkedKillGroup => {
      const core = corePilots(members);
      const last = members[0];
      return {
        id: last.killmailId,
        pilots: core.size,
        kills: members,
        systems: new Set(members.map((kill) => kill.systemId)).size,
        firstTime: members[members.length - 1].time,
        lastTime: last.time,
        lastSystemId: last.systemId,
        lastJumps: jumpsOf(last.systemId),
        ships: shipsOf(members, core),
      };
    })
    .sort((a, b) => b.lastTime - a.lastTime);
}

export interface SystemKillContext {
  groupOf: (typeId: number) => number | undefined;
  bandOf: (systemId: number) => SecurityBand | null;
  nameOf: (systemId: number) => string;
  routeIds: ReadonlySet<number>;
  now: number;
}

export function systemKillLocations(
  kills: readonly LinkedKill[],
  { groupOf, bandOf, nameOf, routeIds, now }: SystemKillContext
): RecentKillLocation[] {
  const bySystem = new Map<number, LinkedKill[]>();
  for (const kill of [...kills].sort((a, b) => b.time - a.time)) {
    const list = bySystem.get(kill.systemId);
    if (list) list.push(kill);
    else bySystem.set(kill.systemId, [kill]);
  }
  return [...bySystem].map(([systemId, systemKills]) => {
    const band = bandOf(systemId);
    const views = systemKills.map((kill) => ({
      ...kill,
      ...classifyKillTags(kill, { groupOf, band }),
    }));
    return {
      key: String(systemId),
      kind: 'other',
      name: nameOf(systemId),
      onPath: routeIds.has(systemId),
      count: views.length,
      minutesSinceLast: minutesBefore(now, views[0].time),
      kills: views,
      hulls: hullClassKillCounts(views, groupOf),
      bubble: views.some((kill) => kill.bubble),
      smartbomb: views.some((kill) => kill.smartbomb),
    };
  });
}
