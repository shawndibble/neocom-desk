import { MINUTE_MS } from '@/lib/age';
import { jumpDistancesFrom, type JumpGraph } from './jumpRoute';
import type { RecentKill } from './recentKills';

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

export function groupLinkedKills(
  linkable: readonly LinkableKill[],
  jumpsFromRoute: ReadonlyMap<number, number>,
  now: number
): LinkedKillGroup[] {
  const recent = linkable.filter((kill) => now - kill.time <= WINDOW_MS);
  const jumpsOf = (systemId: number) => jumpsFromRoute.get(systemId) ?? null;

  return components(recent)
    .flatMap((indexes): LinkedKillGroup[] => {
      const members = indexes.map((index) => recent[index]).sort((a, b) => b.time - a.time);
      const systems = new Set(members.map((kill) => kill.systemId));
      if (members.length < 2 || systems.size < 2) return [];
      const near = members.some((kill) => {
        const jumps = jumpsOf(kill.systemId);
        return jumps !== null && jumps <= RADIUS_JUMPS;
      });
      if (!near) return [];
      const seen = new Map<number, number>();
      for (const { pilots } of members) {
        for (const pilot of pilots) seen.set(pilot, (seen.get(pilot) ?? 0) + 1);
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

export function linkedKills(
  killsBySystem: ReadonlyMap<number, readonly RecentKill[]>,
  jumpsFromRoute: ReadonlyMap<number, number>,
  now: number
): LinkedKillGroup[] {
  return groupLinkedKills(linkableKills(killsBySystem), jumpsFromRoute, now);
}
