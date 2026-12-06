import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from '@/lib/age';
import type { JumpGraph } from './jumpRoute';
import {
  groupLinkedKills,
  linkableKills,
  routeJumpDistances,
  systemKillLocations,
  type LinkedKill,
} from './linkedKills';
import { SMART_BOMB_GROUP_ID, type RecentKill, type RecentKillAttacker } from './recentKills';

const R1 = 30000001;
const R2 = 30000002;
const N1 = 30000003;
const N2 = 30000004;
const F3 = 30000005;
const F4 = 30000006;
const ISLAND = 30000007;
const NO_GATE = 30000008;

const GRAPH: JumpGraph = new Map([
  [R1, [R2]],
  [R2, [R1, N1]],
  [N1, [R2, N2]],
  [N2, [N1, F3]],
  [F3, [N2, F4]],
  [F4, [F3]],
  [ISLAND, []],
]);

const ROUTE = [R1, R2];
const JUMPS = routeJumpDistances(GRAPH, ROUTE);
const NOW = 1_800_000_000_000;

const SABRE = 22456;
const LOKI = 29990;
const CAPSULE = 670;

let nextId = 1;

function pilot(characterId: number, shipTypeId = SABRE): RecentKillAttacker {
  return { characterId, shipTypeId, corporationId: 98000001 };
}

function kill(minutesAgo: number, attackers: RecentKillAttacker[]): RecentKill {
  return {
    killmailId: nextId++,
    time: NOW - minutesAgo * MINUTE_MS,
    locationId: null,
    attackers,
  };
}

function linkedKills(
  killsBySystem: ReadonlyMap<number, readonly RecentKill[]>,
  jumps: ReadonlyMap<number, number>,
  now: number
) {
  return groupLinkedKills(linkableKills(killsBySystem), jumps, now);
}

function bySystem(...entries: [number, RecentKill[]][]): Map<number, RecentKill[]> {
  return new Map(entries);
}

describe('routeJumpDistances', () => {
  it('counts jumps to the nearest route system, route systems at 0', () => {
    expect(JUMPS.get(R1)).toBe(0);
    expect(JUMPS.get(R2)).toBe(0);
    expect(JUMPS.get(N1)).toBe(1);
    expect(JUMPS.get(N2)).toBe(2);
    expect(JUMPS.get(F4)).toBe(4);
    expect(JUMPS.has(ISLAND)).toBe(false);
    expect(JUMPS.has(0)).toBe(false);
  });
});

describe('linkedKills', () => {
  it('links two kills sharing two pilots across two systems', () => {
    const groups = linkedKills(
      bySystem(
        [R1, [kill(20, [pilot(1), pilot(2), pilot(3)])]],
        [N1, [kill(5, [pilot(1), pilot(2), pilot(4)])]]
      ),
      JUMPS,
      NOW
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      pilots: 2,
      systems: 2,
      firstTime: NOW - 20 * MINUTE_MS,
      lastTime: NOW - 5 * MINUTE_MS,
      lastSystemId: N1,
      lastJumps: 1,
    });
    expect(groups[0].kills).toHaveLength(2);
    expect(groups[0].id).toBe(groups[0].kills[0].killmailId);
  });

  it('does not link kills that share only one of several pilots', () => {
    const groups = linkedKills(
      bySystem([R1, [kill(20, [pilot(1), pilot(2)])]], [N1, [kill(5, [pilot(1), pilot(3)])]]),
      JUMPS,
      NOW
    );
    expect(groups).toEqual([]);
  });

  it('needs only min(2, |A|, |B|) shared pilots: a solo pilot in two systems is a group', () => {
    const groups = linkedKills(
      bySystem([R1, [kill(20, [pilot(7)])]], [N2, [kill(10, [pilot(7), pilot(8)])]]),
      JUMPS,
      NOW
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].pilots).toBe(1);
  });

  it('drops a group whose kills all stay in one system', () => {
    const groups = linkedKills(
      bySystem([R1, [kill(20, [pilot(1), pilot(2)]), kill(10, [pilot(1), pilot(2)])]]),
      JUMPS,
      NOW
    );
    expect(groups).toEqual([]);
  });

  it('counts only pilots on two or more of the kills, not a third party', () => {
    const groups = linkedKills(
      bySystem(
        [R1, [kill(20, [pilot(1), pilot(2), pilot(99)])]],
        [R2, [kill(10, [pilot(1), pilot(2)])]]
      ),
      JUMPS,
      NOW
    );
    expect(groups[0].pilots).toBe(2);
  });

  it('chains A–B–C into one group', () => {
    const groups = linkedKills(
      bySystem(
        [R1, [kill(30, [pilot(1), pilot(2)])]],
        [R2, [kill(20, [pilot(1), pilot(2), pilot(3), pilot(4)])]],
        [N1, [kill(10, [pilot(3), pilot(4)])]]
      ),
      JUMPS,
      NOW
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ pilots: 4, systems: 3 });
    expect(groups[0].kills).toHaveLength(3);
  });

  it('ignores NPC attackers and skips NPC-only kills', () => {
    const npc: RecentKillAttacker = { shipTypeId: 12345, corporationId: 1000125 };
    const groups = linkedKills(
      bySystem(
        [R1, [kill(30, [pilot(1), npc])]],
        [R2, [kill(20, [npc]), kill(15, [pilot(1), npc])]]
      ),
      JUMPS,
      NOW
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].kills).toHaveLength(2);
    expect(groups[0].pilots).toBe(1);
  });

  it('leaves out kills older than 60 minutes', () => {
    const groups = linkedKills(
      bySystem([R1, [kill(61, [pilot(1), pilot(2)])]], [R2, [kill(10, [pilot(1), pilot(2)])]]),
      JUMPS,
      NOW
    );
    expect(groups).toEqual([]);
  });

  it('keeps a group with one kill within 2 jumps and counts its far kills too', () => {
    const groups = linkedKills(
      bySystem(
        [F4, [kill(40, [pilot(1), pilot(2)])]],
        [F3, [kill(30, [pilot(1), pilot(2)])]],
        [N2, [kill(20, [pilot(1), pilot(2)])]]
      ),
      JUMPS,
      NOW
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ systems: 3, lastSystemId: N2, lastJumps: 2 });
    expect(groups[0].kills).toHaveLength(3);
  });

  it('drops a group whose kills are all beyond 2 jumps', () => {
    const groups = linkedKills(
      bySystem([F4, [kill(40, [pilot(1)])]], [F3, [kill(30, [pilot(1)])]]),
      JUMPS,
      NOW
    );
    expect(groups).toEqual([]);
  });

  it('gives the last system its jumps from the route: 0 on it, N off it', () => {
    const onRoute = linkedKills(
      bySystem([N1, [kill(30, [pilot(1)])]], [R2, [kill(10, [pilot(1)])]]),
      JUMPS,
      NOW
    );
    expect(onRoute[0]).toMatchObject({ lastSystemId: R2, lastJumps: 0 });
    const offRoute = linkedKills(
      bySystem([R2, [kill(30, [pilot(1)])]], [F3, [kill(10, [pilot(1)])]]),
      JUMPS,
      NOW
    );
    expect(offRoute[0]).toMatchObject({ lastSystemId: F3, lastJumps: 3 });
  });

  it('groups kills in a system with no gate route and gives no jumps when it is the last one', () => {
    const groups = linkedKills(
      bySystem(
        [R1, [kill(30, [pilot(1)])]],
        [ISLAND, [kill(20, [pilot(1)])]],
        [NO_GATE, [kill(10, [pilot(1)])]]
      ),
      JUMPS,
      NOW
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ systems: 3, lastSystemId: NO_GATE, lastJumps: null });
  });

  it('keeps a group bridged by a kill in a system with no gate route', () => {
    const groups = linkedKills(
      bySystem(
        [R1, [kill(30, [pilot(1), pilot(2)])]],
        [ISLAND, [kill(20, [pilot(1), pilot(2), pilot(3), pilot(4)])]],
        [N1, [kill(10, [pilot(3), pilot(4)])]]
      ),
      JUMPS,
      NOW
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ pilots: 4, systems: 3, lastSystemId: N1, lastJumps: 1 });
    expect(groups[0].kills).toHaveLength(3);
  });

  it('drops a group whose kills are all in systems with no gate route', () => {
    const groups = linkedKills(
      bySystem([ISLAND, [kill(20, [pilot(1)])]], [NO_GATE, [kill(10, [pilot(1)])]]),
      JUMPS,
      NOW
    );
    expect(groups).toEqual([]);
  });

  it('groups a large fleet fight quickly', () => {
    const fleet = Array.from({ length: 200 }, (_, i) => pilot(1000 + i));
    const systems = [R1, R2, N1];
    const started = performance.now();
    const groups = linkedKills(
      new Map(
        systems.map((systemId, s) => [
          systemId,
          Array.from({ length: 100 }, (_, i) => kill((s * 100 + i) / 10, fleet)),
        ])
      ),
      JUMPS,
      NOW
    );
    expect(performance.now() - started).toBeLessThan(500);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ pilots: 200, systems: 3 });
    expect(groups[0].kills).toHaveLength(300);
  });

  it('counts a ship and its pod as two kills', () => {
    const groups = linkedKills(
      bySystem(
        [R1, [kill(30, [pilot(1), pilot(2), pilot(3)]), kill(29, [pilot(1)])]],
        [N1, [kill(10, [pilot(1), pilot(2)])]]
      ),
      JUMPS,
      NOW
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].kills).toHaveLength(3);
  });

  it('counts ships flown per core pilot, most flown first', () => {
    const groups = linkedKills(
      bySystem(
        [R1, [kill(30, [pilot(1, LOKI), pilot(2, SABRE), pilot(3, SABRE), pilot(9, CAPSULE)])]],
        [N1, [kill(10, [pilot(1, LOKI), pilot(2, SABRE), pilot(3, SABRE)])]]
      ),
      JUMPS,
      NOW
    );
    expect(groups[0].ships).toEqual([
      { shipTypeId: SABRE, pilots: 2 },
      { shipTypeId: LOKI, pilots: 1 },
    ]);
  });

  it('sorts groups newest first', () => {
    const groups = linkedKills(
      bySystem(
        [R1, [kill(50, [pilot(1)]), kill(5, [pilot(5)])]],
        [R2, [kill(40, [pilot(1)]), kill(3, [pilot(5)])]]
      ),
      JUMPS,
      NOW
    );
    expect(groups.map((group) => group.lastTime)).toEqual([
      NOW - 3 * MINUTE_MS,
      NOW - 40 * MINUTE_MS,
    ]);
  });
});

describe('systemKillLocations', () => {
  const BOMB = 3995;
  const groupOf = (typeId: number) =>
    typeId === BOMB ? SMART_BOMB_GROUP_ID : typeId === SABRE ? 541 : undefined;
  const at = (systemId: number, minutesAgo: number, attackers: RecentKillAttacker[]) =>
    ({ ...kill(minutesAgo, attackers), systemId }) as LinkedKill;

  it('makes one location per system, newest first, marking route systems', () => {
    const locations = systemKillLocations(
      [
        at(R1, 30, [pilot(1)]),
        at(N1, 5, [{ ...pilot(1), weaponTypeId: BOMB }]),
        at(R1, 20, [pilot(1)]),
      ],
      {
        groupOf,
        bandOf: () => 'lowsec',
        nameOf: (id) => `S${id}`,
        routeIds: new Set([R1]),
        now: NOW,
      }
    );
    expect(locations.map((l) => [l.key, l.name, l.onPath, l.count, l.minutesSinceLast])).toEqual([
      [String(N1), `S${N1}`, false, 1, 5],
      [String(R1), `S${R1}`, true, 2, 20],
    ]);
    expect(locations[0]).toMatchObject({ kind: 'other', smartbomb: true, bubble: false });
    expect(locations[1].kills.map((k) => k.time)).toEqual([
      NOW - 20 * MINUTE_MS,
      NOW - 30 * MINUTE_MS,
    ]);
    expect(locations[1].hulls).toEqual([{ groupId: 541, kills: 2 }]);
  });

  it('tags bubbles only in nullsec', () => {
    const kills = [at(R1, 10, [pilot(1)])];
    const context = { groupOf, nameOf: String, routeIds: new Set<number>(), now: NOW };
    expect(systemKillLocations(kills, { ...context, bandOf: () => 'nullsec' })[0].bubble).toBe(
      true
    );
    expect(systemKillLocations(kills, { ...context, bandOf: () => null })[0].bubble).toBe(false);
  });
});
