import { describe, expect, it } from 'vitest';
import type { JumpGraph } from './jumpRoute';
import type { JumpSystem } from './jumpDrive';
import { MINUTE_MS } from '@/lib/age';
import {
  barredFromHighsec,
  hullJumpDrive,
  jumpStartFromFatigue,
  jumpWayFacts,
  routeWithJumps,
} from './jumpLegs';
import { highsecClosed } from './jumpRoute';

function chain(count: number, highsec: number[] = []) {
  const graph = new Map<number, number[]>();
  const systems: JumpSystem[] = [];
  for (let id = 1; id <= count; id += 1) {
    graph.set(
      id,
      [id - 1, id + 1].filter((n) => n >= 1 && n <= count)
    );
    systems.push({
      id,
      x: id,
      y: 0,
      z: 0,
      security: highsec.includes(id) ? 0.9 : -0.2,
      regionId: 10000001,
    });
  }
  return { graph: graph as JumpGraph, systems };
}

const drive = { rangeLy: 4, fuelPerLy: 100, distanceFactor: 1 };

describe('routeWithJumps', () => {
  it('replaces a long gate walk with a jump, keeping gate hops where jumping does not pay', () => {
    const { graph, systems } = chain(12);
    const result = routeWithJumps(graph, systems, 1, 12, drive);
    expect(result.kind).toBe('route');
    if (result.kind !== 'route') return;
    expect(result.systems[0]).toBe(1);
    expect(result.systems.at(-1)).toBe(12);
    expect(result.hops.some((hop) => hop.kind === 'jump')).toBe(true);
    for (const hop of result.hops) {
      if (hop.kind === 'jump') expect(hop.distanceLy).toBeLessThanOrEqual(4);
    }
    expect(result.hops).toHaveLength(result.systems.length - 1);
  });

  it('is no-route when no jump leg helps (a short trip stays on the gates)', () => {
    const { graph, systems } = chain(3);
    expect(routeWithJumps(graph, systems, 1, 3, drive)).toEqual({ kind: 'no-route' });
  });

  it('never lands a jump in highsec, but may fly in by gate', () => {
    const { graph, systems } = chain(12, [10, 11, 12]);
    const result = routeWithJumps(graph, systems, 1, 12, drive);
    expect(result.kind).toBe('route');
    if (result.kind !== 'route') return;
    for (const hop of result.hops) {
      if (hop.kind === 'jump') expect(hop.to).toBeLessThan(10);
    }
    expect(result.hops.at(-1)?.kind).toBe('gate');
  });

  it('crosses a gap the gates cannot, by jumping', () => {
    const { systems } = chain(8);
    const graph = new Map<number, number[]>([
      [1, [2]],
      [2, [1]],
      [3, []],
      [4, []],
      [5, []],
      [6, []],
      [7, [8]],
      [8, [7]],
    ]) as JumpGraph;
    const result = routeWithJumps(graph, systems, 1, 8, { ...drive, rangeLy: 6 });
    expect(result.kind).toBe('route');
  });

  it('respects the longest single jump', () => {
    const { systems } = chain(8);
    const graph = new Map(systems.map((s) => [s.id, [] as number[]])) as JumpGraph;
    expect(routeWithJumps(graph, systems, 1, 8, { ...drive, rangeLy: 3 })).toEqual({
      kind: 'route',
      systems: expect.any(Array),
      hops: expect.any(Array),
    });
    const tooShort = routeWithJumps(graph, systems, 1, 8, { ...drive, rangeLy: 0.5 });
    expect(tooShort).toEqual({ kind: 'no-route' });
  });
});

describe('routeWithJumps with docks', () => {
  function jumpLandings(route: ReturnType<typeof routeWithJumps>): number[] {
    return route.kind === 'route'
      ? route.hops.flatMap((hop) => (hop.kind === 'jump' ? [hop.to] : []))
      : [];
  }

  it('lands every jump before the destination in a system with a dock when one is in range', () => {
    const { systems } = chain(13);
    const graph = new Map(systems.map((s) => [s.id, [] as number[]])) as JumpGraph;
    const docks = new Set([3, 7, 10]);
    const undocked = jumpLandings(routeWithJumps(graph, systems, 1, 13, drive));
    expect(undocked.slice(0, -1).some((id) => !docks.has(id))).toBe(true);
    const landings = jumpLandings(routeWithJumps(graph, systems, 1, 13, drive, {}, docks));
    expect(landings.at(-1)).toBe(13);
    for (const id of landings.slice(0, -1)) expect(docks.has(id)).toBe(true);
  });

  it('still lands without a dock when no dock is in range', () => {
    const { systems } = chain(9);
    const graph = new Map(systems.map((s) => [s.id, [] as number[]])) as JumpGraph;
    const route = routeWithJumps(graph, systems, 1, 9, drive, {}, new Set<number>());
    expect(route.kind).toBe('route');
    expect(jumpLandings(route).at(-1)).toBe(9);
  });
});

describe('hullJumpDrive', () => {
  it('trains the two skills to V: range +20% a level, fuel -10% a level', () => {
    expect(hullJumpDrive(547, [3.5, 16274, 3000])).toEqual({
      rangeLy: 7,
      fuelTypeId: 16274,
      fuelPerLy: 1500,
      distanceFactor: 1,
    });
  });

  it("takes the pilot's own Jump Drive Calibration and Jump Fuel Conservation levels", () => {
    const drive = hullJumpDrive(547, [3.5, 16274, 3000], 4, 2);
    expect(drive.rangeLy).toBeCloseTo(6.3);
    expect(drive.fuelPerLy).toBeCloseTo(2400);
  });

  it('counts less of a Black Ops or Jump Freighter jump toward fatigue', () => {
    expect(hullJumpDrive(898, [4, 1, 100]).distanceFactor).toBe(0.25);
    expect(hullJumpDrive(902, [5, 1, 100]).distanceFactor).toBe(0.1);
  });
});

describe('jumpWayFacts', () => {
  it('adds up jumps, light years and fuel, and the time the reactivation timers cost', () => {
    const facts = jumpWayFacts(
      [
        { kind: 'jump', from: 1, to: 2, distanceLy: 4 },
        { kind: 'gate', from: 2, to: 3 },
        { kind: 'jump', from: 3, to: 4, distanceLy: 3 },
      ],
      { fuelPerLy: 100, distanceFactor: 1 }
    );
    expect(facts.jumps).toBe(2);
    expect(facts.totalLy).toBe(7);
    expect(facts.fuel).toBe(700);
    expect(facts.arriveMinutes).toBeGreaterThanOrEqual(5);
    expect(facts.fatigueMinutes).toBeGreaterThan(0);
  });

  it('carries no figures for a route with no jump legs', () => {
    expect(
      jumpWayFacts([{ kind: 'gate', from: 1, to: 2 }], { fuelPerLy: 1, distanceFactor: 1 })
    ).toMatchObject({ jumps: 0, totalLy: 0, fuel: 0, fatigueMinutes: 0, waits: [] });
  });

  it('lists the wait before each next jump at the system the pilot sits in', () => {
    const facts = jumpWayFacts(
      [
        { kind: 'jump', from: 1, to: 2, distanceLy: 4 },
        { kind: 'jump', from: 2, to: 3, distanceLy: 4 },
      ],
      { fuelPerLy: 100, distanceFactor: 1 }
    );
    expect(facts.waits).toEqual([{ systemId: 2, minutes: facts.arriveMinutes }]);
    expect(facts.waits[0].minutes).toBeGreaterThan(2);
  });

  it('takes the gate flying time off the wait, and the waits add up to the arrive time', () => {
    const jumpThenJump = jumpWayFacts(
      [
        { kind: 'jump', from: 1, to: 2, distanceLy: 4 },
        { kind: 'jump', from: 2, to: 3, distanceLy: 4 },
      ],
      { fuelPerLy: 100, distanceFactor: 1 }
    );
    const withGates = jumpWayFacts(
      [
        { kind: 'jump', from: 1, to: 2, distanceLy: 4 },
        { kind: 'gate', from: 2, to: 4 },
        { kind: 'gate', from: 4, to: 5 },
        { kind: 'jump', from: 5, to: 3, distanceLy: 4 },
        { kind: 'gate', from: 3, to: 6 },
      ],
      { fuelPerLy: 100, distanceFactor: 1 }
    );
    expect(withGates.waits).toEqual([{ systemId: 5, minutes: jumpThenJump.waits[0].minutes - 2 }]);
    const waited = withGates.waits.reduce((sum, wait) => sum + wait.minutes, 0);
    expect(waited + 3).toBe(withGates.arriveMinutes);
  });
});

describe('jumpWayFacts with a start state', () => {
  const hops = [
    { kind: 'gate' as const, from: 1, to: 2 },
    { kind: 'jump' as const, from: 2, to: 3, distanceLy: 4 },
    { kind: 'jump' as const, from: 3, to: 4, distanceLy: 3 },
  ];
  const jd = { fuelPerLy: 100, distanceFactor: 1 };

  it('gives the same facts as today with a zero start', () => {
    expect(jumpWayFacts(hops, jd, { fatigueMinutes: 0, cooldownMinutes: 0 })).toEqual(
      jumpWayFacts(hops, jd)
    );
  });

  it('builds the first jump from the seeded fatigue', () => {
    const facts = jumpWayFacts([hops[1]], jd, { fatigueMinutes: 50, cooldownMinutes: 0 });
    expect(facts.fatigueMinutes).toBe(250);
    expect(facts.arriveMinutes).toBe(0);
  });

  it('lets fatigue wear off while flying gates before the first jump', () => {
    const facts = jumpWayFacts(
      [
        ...Array.from({ length: 10 }, (_, at) => ({ kind: 'gate' as const, from: at, to: at + 1 })),
        hops[1],
      ],
      jd,
      { fatigueMinutes: 60, cooldownMinutes: 0 }
    );
    expect(facts.fatigueMinutes).toBe(250);
    expect(facts.arriveMinutes).toBe(10);
  });

  it('puts a seeded jump timer as a wait at the first jump origin', () => {
    const facts = jumpWayFacts([hops[1]], jd, { fatigueMinutes: 0, cooldownMinutes: 12 });
    expect(facts.waits).toEqual([{ systemId: 2, minutes: 12 }]);
  });

  it('delays the first jump by exactly the seeded jump timer', () => {
    const unseeded = jumpWayFacts([hops[1]], jd);
    const seeded = jumpWayFacts([hops[1]], jd, { fatigueMinutes: 0, cooldownMinutes: 12 });
    expect(seeded.arriveMinutes - unseeded.arriveMinutes).toBe(12);
  });
});

describe('jumpStartFromFatigue', () => {
  const NOW = Date.UTC(2026, 11, 3, 12);
  const at = (minutes: number) => new Date(NOW + minutes * MINUTE_MS).toISOString();

  it('starts from zero with no fatigue on record', () => {
    expect(jumpStartFromFatigue({}, NOW)).toEqual({ fatigueMinutes: 0, cooldownMinutes: 0 });
  });

  it('starts from zero when the fatigue expired already', () => {
    expect(
      jumpStartFromFatigue(
        { jump_fatigue_expire_date: at(-5), last_jump_date: at(-60), last_update_date: at(-60) },
        NOW
      )
    ).toEqual({ fatigueMinutes: 0, cooldownMinutes: 0 });
  });

  it('bounds the jump timer from above inside 30 minutes of the last jump', () => {
    const start = jumpStartFromFatigue(
      { jump_fatigue_expire_date: at(45), last_jump_date: at(-5), last_update_date: at(-5) },
      NOW
    );
    expect(start.fatigueMinutes).toBe(45);
    expect(start.cooldownMinutes).toBe(0);
    const fresh = jumpStartFromFatigue(
      { jump_fatigue_expire_date: at(198), last_jump_date: at(-2), last_update_date: at(-2) },
      NOW
    );
    expect(fresh.fatigueMinutes).toBe(198);
    expect(fresh.cooldownMinutes).toBe(18);
  });

  it('has no jump timer 30 minutes after the last jump', () => {
    expect(
      jumpStartFromFatigue(
        { jump_fatigue_expire_date: at(240), last_jump_date: at(-31), last_update_date: at(-31) },
        NOW
      ).cooldownMinutes
    ).toBe(0);
  });

  it('keeps the jump timer when fatigue was updated with the last jump', () => {
    expect(
      jumpStartFromFatigue(
        {
          jump_fatigue_expire_date: at(198),
          last_jump_date: at(-2),
          last_update_date: at(-2 + 1 / 60),
        },
        NOW
      ).cooldownMinutes
    ).toBe(18);
  });

  it('has no jump timer when fatigue was updated well after the last jump', () => {
    expect(
      jumpStartFromFatigue(
        { jump_fatigue_expire_date: at(198), last_jump_date: at(-20), last_update_date: at(-2) },
        NOW
      ).cooldownMinutes
    ).toBe(0);
  });
});

describe('closed systems', () => {
  const security = (id: number) => (id === 5 || id === 6 ? 0.9 : -0.2);

  it('never gates through a closed system, and never reaches a closed destination', () => {
    const { graph, systems } = chain(12, [5, 6]);
    const closed = highsecClosed(security);
    const result = routeWithJumps(graph, systems, 1, 12, drive, { closed });
    expect(result.kind).toBe('route');
    if (result.kind !== 'route') return;
    expect(result.systems.filter((id) => id === 5 || id === 6)).toEqual([]);
    expect(routeWithJumps(graph, systems, 1, 6, drive, { closed })).toEqual({ kind: 'no-route' });
  });
});

describe('barredFromHighsec', () => {
  it.each([547, 485, 4594, 5120, 1538, 659, 30, 883])('bars group %i with a drive', (group) => {
    expect(barredFromHighsec(group, true)).toBe(true);
  });
  it.each([898, 902])('lets group %i in', (group) => {
    expect(barredFromHighsec(group, true)).toBe(false);
  });
  it('lets freighters and subcaps in', () => {
    expect(barredFromHighsec(513, false)).toBe(false);
    expect(barredFromHighsec(26, false)).toBe(false);
  });
});
