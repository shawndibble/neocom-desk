import { describe, expect, it } from 'vitest';
import { shiftAt, turnAt, unpackMoves, type MoveEntry } from './moves';
import { loopTimes, MAX_BONES, placedVertices, posedReach, type Posed } from './pose';

const HALF = Math.SQRT1_2;
const held = [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 3, 0, 100, 0, 0];
const piston = [0, 5, 0, 4, 120, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 60, 0, 200, 0, 120, 0, 0, 0];
const flap = [5, 0, 0, 2, 60, 2, 0, 0, 0, 0, 1, 60, 0, 0, HALF, HALF, 0, 0, 0, 0];
const jump = [
  0, 0, 0, 1, 30, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 15, 0, 0, 0, 15, 300, 0, 0, 30, 300, 0, 0,
];
const entry = (bones: number[][], more: Partial<MoveEntry> = {}): MoveEntry => ({
  unit: 0.01,
  bones,
  vertices: [0, 1, 1, 4],
  ...more,
});
const close = (actual: ArrayLike<number>, expected: number[], digits = 5) =>
  expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, digits));

function placed(moves: Posed, bone: number, point: number[]): number[] {
  const single = { ...moves, bones: Uint8Array.of(bone) };
  return [...placedVertices(single, Float32Array.from(point), 3)];
}

describe('unpackMoves', () => {
  it('gives every vertex its bone and holds the first pose of each', () => {
    const moves = unpackMoves(entry([held, piston], { vertices: [0, 2, 2, 1, 1, 2] }), 5, 0)!;
    expect([...moves.bones]).toEqual([0, 0, 2, 1, 1]);
    expect(moves.turns).toHaveLength((MAX_BONES + 1) * 4);
    expect(moves.shifts).toHaveLength((MAX_BONES + 1) * 3);
    close(placed(moves, 1, [1, 2, 3]), [2, 2, 3]);
    close(placed(moves, 2, [1, 2, 3]), [1, 2, 3]);
    close(placed(moves, 0, [1, 2, 3]), [1, 2, 3]);
  });

  it('moves only when a bone has a loop', () => {
    expect(unpackMoves(entry([held]), 5, 0)!.moving).toBe(false);
    expect(unpackMoves(entry([held, piston]), 5, 0)!.moving).toBe(true);
  });

  it('gives each light the bone it follows', () => {
    const moves = unpackMoves(entry([held, piston], { lights: [0, 1, 2, 2] }), 5, 3)!;
    expect([...moves.lights]).toEqual([0, 2, 2]);
    expect(unpackMoves(entry([held], { lights: [0, 1] }), 5, 3)).toBeNull();
    expect(unpackMoves(entry([held], { lights: [2, 3] }), 5, 3)).toBeNull();
  });

  it('puts the cones and engines a stance part carries after the lights, each on its bone', () => {
    const riders = { cones: 1, engines: 2 };
    const moves = unpackMoves(
      entry([held, piston], { lights: [1, 1], cones: [2, 1], engines: [0, 1, 2, 1] }),
      5,
      1,
      riders
    )!;
    expect([...moves.lights]).toEqual([1, 2, 0, 2]);
    expect([...unpackMoves(entry([held, piston]), 5, 1, riders)!.lights]).toEqual([0, 0, 0, 0]);
    expect(unpackMoves(entry([held], { engines: [1, 1] }), 5, 1, riders)).toBeNull();
  });

  it('is nothing without an entry, with no bones, or with more than the shaders hold', () => {
    expect(unpackMoves(null, 5, 0)).toBeNull();
    expect(unpackMoves(undefined, 5, 0)).toBeNull();
    expect(unpackMoves(entry([]), 5, 0)).toBeNull();
    const many = Array.from({ length: MAX_BONES + 1 }, () => held);
    expect(unpackMoves(entry(many), 5, 0)).toBeNull();
    expect(unpackMoves(entry(many.slice(1)), 5, 0)).not.toBeNull();
  });

  it('is nothing when the runs do not fit the hull it has, or name a bone it does not list', () => {
    expect(unpackMoves(entry([held]), 6, 0)).toBeNull();
    expect(unpackMoves(entry([held], { vertices: [0, 1, 2, 4] }), 5, 0)).toBeNull();
  });

  it('is nothing with a unit that is not a length', () => {
    for (const unit of [0, -1, Number.NaN])
      expect(unpackMoves(entry([held], { unit }), 5, 0)).toBeNull();
  });

  it('is nothing with a malformed bone', () => {
    const broken = [
      held.slice(0, 14),
      [...held, 1],
      held.with(5, 0),
      held.with(10, 0),
      held.with(6, 1),
      held.with(3, 2),
      piston.with(3, 0),
      piston.with(15, 121),
      piston.with(19, 50),
      piston.with(4, 120.5),
      piston.with(12, Number.NaN),
    ];
    for (const row of broken) expect(unpackMoves(entry([row]), 5, 0)).toBeNull();
  });
});

describe('a posed move', () => {
  it('slides a bone between its keys by the time within its loop', () => {
    const moves = unpackMoves(entry([piston]), 5, 0)!;
    moves.pose(1);
    close(placed(moves, 1, [0, 5, 0]), [0, 6, 0]);
    moves.pose(2);
    close(placed(moves, 1, [0, 5, 0]), [0, 7, 0]);
    moves.pose(4 + 3.5);
    close(placed(moves, 1, [0, 5, 0]), [0, 5.5, 0]);
  });

  it('turns a bone about its pivot, evenly between its keys', () => {
    const moves = unpackMoves(entry([flap]), 5, 0)!;
    moves.pose(1);
    close(placed(moves, 1, [6, 0, 0]), [5 + Math.cos(Math.PI / 4), Math.sin(Math.PI / 4), 0]);
    close(placed(moves, 1, [5, 0, 0]), [5, 0, 0]);
  });

  it('jumps where two keys share a step', () => {
    const moves = unpackMoves(entry([jump]), 5, 0)!;
    moves.pose(0.49);
    close(placed(moves, 1, [0, 0, 0]), [0, 0, 0]);
    moves.pose(0.5);
    close(placed(moves, 1, [0, 0, 0]), [3, 0, 0]);
  });

  it('holds the first pose when asked to, and a bone with no loop always', () => {
    const moves = unpackMoves(entry([piston, held]), 5, 0)!;
    moves.pose(2);
    close(placed(moves, 2, [0, 0, 0]), [1, 0, 0]);
    moves.pose(null);
    close(placed(moves, 1, [0, 5, 0]), [0, 5, 0]);
  });

  it('stays in its loop however long the page has been open', () => {
    const moves = unpackMoves(entry([piston]), 5, 0)!;
    moves.pose(4e6 + 1);
    close(placed(moves, 1, [0, 5, 0]), [0, 6, 0], 3);
  });
});

describe('a carried turn', () => {
  const wheel = [5, 0, 0, 2, 60, 2, 0, 0, 0, 0, 1, 60, 0, 0, HALF, HALF, 0, 0, 0, 0];
  const raised = [5, 0, 0, 2, 60, 2, 0, 0, 0, 0, 1, 60, 0, 0, HALF, HALF, 0, 0, 0, 300];
  const spoke = (turn: number) => [5 + Math.cos(turn), Math.sin(turn), 0];
  const QUARTER = [0, 0, 1, Math.PI / 2];

  it('snaps back at the end of its loop when the entry does not carry it', () => {
    const moves = unpackMoves(entry([wheel]), 5, 0)!;
    moves.pose(3);
    close(placed(moves, 1, [6, 0, 0]), spoke(Math.PI / 4));
  });

  it('goes on from where its loop ended, loop after loop', () => {
    const moves = unpackMoves(entry([wheel], { carries: [1, ...QUARTER] }), 5, 0)!;
    moves.pose(1);
    close(placed(moves, 1, [6, 0, 0]), spoke(Math.PI / 4));
    moves.pose(1.999);
    const before = placed(moves, 1, [6, 0, 0]);
    moves.pose(2.001);
    const after = placed(moves, 1, [6, 0, 0]);
    expect(Math.hypot(after[0]! - before[0]!, after[1]! - before[1]!)).toBeLessThan(0.002);
    moves.pose(3);
    close(placed(moves, 1, [6, 0, 0]), spoke((3 * Math.PI) / 4));
    moves.pose(7);
    close(placed(moves, 1, [6, 0, 0]), spoke((7 * Math.PI) / 4));
    close(placed(moves, 1, [5, 0, 0]), [5, 0, 0]);
  });

  it('keeps where the idle pose puts the part, which the carried turn goes about', () => {
    const moves = unpackMoves(entry([raised], { carries: [1, ...QUARTER] }), 5, 0)!;
    moves.pose(5);
    close(placed(moves, 1, [5, 0, 0]), [5, 0, 3]);
    close(placed(moves, 1, [6, 0, 0]), [5 + Math.cos((5 * Math.PI) / 4), -HALF, 3]);
  });

  it('holds the first pose when asked to, and stays exact after a long time', () => {
    const moves = unpackMoves(entry([wheel], { carries: [1, ...QUARTER] }), 5, 0)!;
    moves.pose(null);
    close(placed(moves, 1, [6, 0, 0]), [6, 0, 0]);
    moves.pose(16e6 + 1);
    close(placed(moves, 1, [6, 0, 0]), spoke(Math.PI / 4), 3);
    expect(Math.hypot(...moves.turns.subarray(4, 8))).toBeCloseTo(1, 6);
  });

  it('turns by the angle the entry gives, not by what its rounded keys end on', () => {
    const exact = (Math.PI / 2) * 1.0001;
    const moves = unpackMoves(entry([wheel], { carries: [1, 0, 0, 2, exact] }), 5, 0)!;
    moves.pose(2 * 1000);
    close(placed(moves, 1, [6, 0, 0]), spoke(1000 * exact));
    expect(moves.carry).toBeCloseTo(exact, 9);
  });

  it('carries a turn that is nearly whole, or more than whole, or backwards', () => {
    const turned = (angle: number, loops: number) => {
      const moves = unpackMoves(entry([wheel], { carries: [1, 0, 0, 1, angle] }), 5, 0)!;
      moves.pose(2 * loops);
      return placed(moves, 1, [6, 0, 0]);
    };
    const nearly = (350 * Math.PI) / 180;
    close(turned(nearly, 1), spoke(nearly));
    close(turned(nearly, 3), spoke(3 * nearly));
    close(turned(nearly + 2 * Math.PI, 3), spoke(3 * nearly));
    close(turned(-Math.PI / 2, 1), spoke(-Math.PI / 2));
    const slow = unpackMoves(entry([wheel], { carries: [1, 0, 0, 1, nearly] }), 5, 0)!;
    expect(slow.carry).toBeCloseTo((10 * Math.PI) / 180, 9);
    expect(unpackMoves(entry([wheel]), 5, 0)!.carry).toBe(0);
    expect(unpackMoves(entry([wheel], { carries: [1, 0, 0, 1, 4 * Math.PI] }), 5, 0)!.carry).toBe(
      0
    );
  });

  it('wraps a time before the start into the loop and carries nothing back', () => {
    const moves = unpackMoves(entry([wheel], { carries: [1, ...QUARTER] }), 5, 0)!;
    moves.pose(-1);
    close(placed(moves, 1, [6, 0, 0]), spoke(Math.PI / 4));
    moves.pose(-5);
    close(placed(moves, 1, [6, 0, 0]), spoke(Math.PI / 4));
  });

  it('reaches as far as the carried turn takes the part in later loops', () => {
    const reachOf = (moves: Posed) =>
      posedReach(
        loopTimes(moves).map((seconds) => {
          moves.pose(seconds);
          return Float32Array.from(placed(moves, 1, [6, 0, 0]));
        }),
        3,
        [6, 0, 0]
      );
    expect(reachOf(unpackMoves(entry([wheel]), 5, 0)!)).toBeCloseTo(1, 5);
    for (const angle of [Math.PI / 2, (200 * Math.PI) / 180, Math.PI / 180])
      expect(
        reachOf(unpackMoves(entry([wheel], { carries: [1, 0, 0, 1, angle] }), 5, 0)!)
      ).toBeGreaterThan(1.96);
  });

  it('carries only the bones the entry names, and ignores a name it cannot follow', () => {
    const moves = unpackMoves(entry([wheel, wheel], { carries: [2, ...QUARTER] }), 5, 0)!;
    moves.pose(3);
    close(placed(moves, 1, [6, 0, 0]), spoke(Math.PI / 4));
    close(placed(moves, 2, [6, 0, 0]), spoke((3 * Math.PI) / 4));
    const unread = [
      [1],
      [0, ...QUARTER],
      [3, ...QUARTER],
      [1.5, ...QUARTER],
      [1, 0, 0, 0, 1],
      [1, 0, 0, 1, Number.NaN],
      [1, 0, 0, 1, null],
      'all',
    ] as unknown as number[][];
    for (const carries of unread) {
      const loose = unpackMoves(entry([wheel], { carries }), 5, 0)!;
      loose.pose(3);
      close(placed(loose, 1, [6, 0, 0]), spoke(Math.PI / 4));
    }
  });
});

describe('turnAt', () => {
  const keys = [0, 0, 0, 0, 1, 60, 0, 0, HALF, HALF, 60, 1, 0, 0, 0];
  const turn = (at: number) => {
    const out = new Float64Array(4);
    turnAt(keys, 0, 3, at, out);
    return out;
  };

  it('is the key at its step and the even turn between two keys', () => {
    close(turn(0), [0, 0, 0, 1]);
    close(turn(30), [0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)]);
  });

  it('takes the later of two keys on one step, and holds the last key', () => {
    close(turn(60), [1, 0, 0, 0]);
    close(turn(90), [1, 0, 0, 0]);
  });

  it('turns the short way to a key written with the other sign', () => {
    const out = new Float64Array(4);
    turnAt([0, 0, 0, 0, 1, 10, 0, 0, -HALF, -HALF], 0, 2, 5, out);
    close(out, [0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)]);
  });

  it('goes straight between two keys too near to turn between', () => {
    const out = new Float64Array(4);
    turnAt([0, 0, 0, 0, 1, 10, 0, 0, 0.0002, 1], 0, 2, 5, out);
    close(out, [0, 0, 0.0001, 1], 7);
    expect(Math.hypot(...out)).toBeCloseTo(1, 12);
  });
});

describe('shiftAt', () => {
  const keys = [9, 0, 1, 2, 3, 10, 3, 2, 1, 10, 7, 7, 7];
  const shift = (at: number) => {
    const out = new Float64Array(3);
    shiftAt(keys, 1, 3, at, out);
    return out;
  };

  it('is the key at its step and the straight line between two keys', () => {
    close(shift(0), [1, 2, 3]);
    close(shift(5), [2, 2, 2]);
  });

  it('takes the later of two keys on one step, and holds the last key', () => {
    close(shift(10), [7, 7, 7]);
    close(shift(99), [7, 7, 7]);
  });
});
