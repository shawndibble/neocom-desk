import { MINUTE_MS } from '@/lib/age';
import { jumpDistancesFrom, type JumpGraph } from './jumpRoute';
import type { RecentKill } from './recentKills';

export const LINKED_KILL_WINDOW_MS = 60 * MINUTE_MS;
export const LINKED_KILL_RADIUS_JUMPS = 2;

export interface LinkedKill extends RecentKill {
  systemId: number;
}

export interface LinkedKillShip {
  shipTypeId: number;
  pilots: number;
}

export interface LinkedKillGroup {
  pilots: number;
  kills: readonly LinkedKill[];
  systems: number;
  firstTime: number;
  lastTime: number;
  lastSystemId: number;
  lastJumps: number;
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

function components(pilotSets: readonly Set<number>[]): number[][] {
  const parent = pilotSets.map((_, index) => index);
  const find = (index: number): number => {
    while (parent[index] !== index) index = parent[index] = parent[parent[index]];
    return index;
  };
  const killsOfPilot = new Map<number, number[]>();
  pilotSets.forEach((pilots, index) => {
    for (const pilot of pilots)
      killsOfPilot.set(pilot, [...(killsOfPilot.get(pilot) ?? []), index]);
  });
  const shared = new Map<string, number>();
  for (const kills of killsOfPilot.values()) {
    for (let i = 0; i < kills.length; i++) {
      for (let j = i + 1; j < kills.length; j++) {
        const key = `${kills[i]},${kills[j]}`;
        shared.set(key, (shared.get(key) ?? 0) + 1);
      }
    }
  }
  for (const [key, count] of shared) {
    const [a, b] = key.split(',').map(Number);
    if (count >= Math.min(2, pilotSets[a].size, pilotSets[b].size)) parent[find(a)] = find(b);
  }
  const groups = new Map<number, number[]>();
  pilotSets.forEach((_, index) => {
    const root = find(index);
    groups.set(root, [...(groups.get(root) ?? []), index]);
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

export function linkedKills(
  killsBySystem: ReadonlyMap<number, readonly RecentKill[]>,
  jumpsFromRoute: ReadonlyMap<number, number>,
  now: number
): LinkedKillGroup[] {
  const linkable: LinkedKill[] = [];
  const pilotSets: Set<number>[] = [];
  for (const [systemId, systemKills] of killsBySystem) {
    if (!jumpsFromRoute.has(systemId)) continue;
    for (const kill of systemKills) {
      const pilots = pilotsOf(kill);
      if (now - kill.time > LINKED_KILL_WINDOW_MS || pilots.size === 0) continue;
      linkable.push({ ...kill, systemId });
      pilotSets.push(pilots);
    }
  }
  const jumpsOf = (systemId: number) => jumpsFromRoute.get(systemId) ?? Number.POSITIVE_INFINITY;

  return components(pilotSets)
    .flatMap((indexes): LinkedKillGroup[] => {
      const members = indexes.map((index) => linkable[index]).sort((a, b) => b.time - a.time);
      const systems = new Set(members.map((kill) => kill.systemId));
      if (members.length < 2 || systems.size < 2) return [];
      if (!members.some((kill) => jumpsOf(kill.systemId) <= LINKED_KILL_RADIUS_JUMPS)) return [];
      const seen = new Map<number, number>();
      for (const index of indexes) {
        for (const pilot of pilotSets[index]) seen.set(pilot, (seen.get(pilot) ?? 0) + 1);
      }
      const core = new Set([...seen].flatMap(([pilot, count]) => (count >= 2 ? [pilot] : [])));
      const last = members[0];
      return [
        {
          pilots: core.size,
          kills: members,
          systems: systems.size,
          firstTime: members[members.length - 1].time,
          lastTime: last.time,
          lastSystemId: last.systemId,
          lastJumps: jumpsOf(last.systemId),
          ships: shipsOf(members, core),
        },
      ];
    })
    .sort((a, b) => b.lastTime - a.lastTime);
}
