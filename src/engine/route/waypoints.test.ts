import { describe, expect, it } from 'vitest';
import { waypointParts, waypointSequence, type HopKind, type WaypointLeg } from './waypoints';

const A = 30000001;
const B = 30000002;
const C = 30000003;
const X = 31000001;
const Y = 31000002;
const Z = 31000003;

function leg(systems: number[], hops: [number, number, HopKind][] = []): WaypointLeg {
  return {
    to: systems[systems.length - 1],
    rows: systems.map((systemId, index) => {
      if (index === 0) return { systemId, entry: null };
      const hop = hops.find(([from, to]) => from === systems[index - 1] && to === systemId);
      return { systemId, entry: { kind: hop?.[2] ?? 'gate' } };
    }),
  };
}

describe('waypointSequence', () => {
  it('is every Stop in flying order on an all-gate trip', () => {
    expect(waypointSequence([leg([A, B]), leg([B, C])])).toEqual({
      waypoints: [B, C],
      cutOff: null,
    });
  });

  it('is every system after the start when asked for every system', () => {
    expect(waypointSequence([leg([A, B, C]), leg([C, B])], { everySystem: true })).toEqual({
      waypoints: [B, C, B],
      cutOff: null,
    });
  });

  it('ends an every-system leg on its Stop rather than also on that Stop’s system', () => {
    const docked = { ...leg([A, B, C]), to: 60003760 };
    expect(waypointSequence([docked], { everySystem: true }).waypoints).toEqual([B, 60003760]);
  });

  it('sets a station in the system the trip already starts in', () => {
    expect(waypointSequence([{ ...leg([A]), to: 60003760 }]).waypoints).toEqual([60003760]);
  });

  it('stops every system at the entrance of a non-gate hop', () => {
    expect(waypointSequence([leg([A, B, C, X], [[C, X, 'hole']])], { everySystem: true })).toEqual({
      waypoints: [B, C],
      cutOff: { entrance: C, exit: X, kind: 'hole' },
    });
  });

  it('keeps a Stop the trip returns to, so Return to start comes home', () => {
    expect(waypointSequence([leg([A, B, C]), leg([C, B, A])])).toEqual({
      waypoints: [C, A],
      cutOff: null,
    });
  });

  it('is empty with no legs', () => {
    expect(waypointSequence([])).toEqual({ waypoints: [], cutOff: null });
  });

  it('skips a zero-jump leg that would repeat the waypoint before it', () => {
    expect(waypointSequence([leg([A, B]), leg([B])])).toEqual({
      waypoints: [B],
      cutOff: null,
    });
  });

  it('stops at the entrance of the first hole jump, naming its exit', () => {
    expect(
      waypointSequence([leg([A, B]), leg([B, C, X, Y], [[C, X, 'hole']]), leg([Y, Z])])
    ).toEqual({
      waypoints: [B, C],
      cutOff: { entrance: C, exit: X, kind: 'hole' },
    });
  });

  it('does not repeat a Stop that is itself the entrance', () => {
    expect(waypointSequence([leg([A, B, C]), leg([C, X, Y], [[C, X, 'bridge']])])).toEqual({
      waypoints: [C],
      cutOff: { entrance: C, exit: X, kind: 'bridge' },
    });
  });

  it('sets nothing when the very first hop leaves by a hole', () => {
    expect(waypointSequence([leg([C, X, Y], [[C, X, 'hole']])])).toEqual({
      waypoints: [],
      cutOff: { entrance: C, exit: X, kind: 'hole' },
    });
  });

  it('ends at a leg with no route, setting the Stops before it', () => {
    const noRoute: WaypointLeg = { to: Z, rows: null };
    expect(waypointSequence([leg([A, B]), noRoute, leg([Z, Y])])).toEqual({
      waypoints: [B],
      cutOff: null,
    });
  });
});

describe('waypointParts', () => {
  it('is one part when no system repeats', () => {
    expect(waypointParts([A, B, C])).toEqual([[A, B, C]]);
  });

  it('is no parts with no waypoints', () => {
    expect(waypointParts([])).toEqual([]);
  });

  it('ends each part just before a system already in it', () => {
    expect(waypointParts([B, A, B, C, B])).toEqual([[B, A], [B, C], [B]]);
  });

  it('lets a later part repeat a system from an earlier part', () => {
    expect(waypointParts([A, B, C, A, B])).toEqual([
      [A, B, C],
      [A, B],
    ]);
  });
});
