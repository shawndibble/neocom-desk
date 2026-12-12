import { describe, expect, it } from 'vitest';
import {
  copyBones,
  lightSlots,
  liveness,
  loopTimes,
  MAX_BONES,
  MAX_LIGHT_BONES,
  placeBone,
  placedVertices,
  posedReach,
  stillPose,
  unpackRuns,
  type Posed,
} from './pose';

const close = (actual: ArrayLike<number>, expected: number[], digits = 5) =>
  expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, digits));

const cross = (a: number[], b: number[]) => [
  a[1]! * b[2]! - a[2]! * b[1]!,
  a[2]! * b[0]! - a[0]! * b[2]!,
  a[0]! * b[1]! - a[1]! * b[0]!,
];

function shaderPlaced(pose: Pick<Posed, 'turns' | 'shifts'>, bone: number, p: number[]) {
  const q = [...pose.turns.subarray(bone * 4, bone * 4 + 4)];
  const u = q.slice(0, 3);
  const inner = cross(u, p).map((value, i) => value + q[3]! * p[i]!);
  const turned = cross(u, inner).map((value, i) => p[i]! + 2 * value);
  return turned.map((value, i) => value + pose.shifts[bone * 3 + i]!);
}

const quarter = [0, 0, Math.SQRT1_2, Math.SQRT1_2] as const;

describe('stillPose', () => {
  it('holds every bone, and the unposed bone 0, where it is', () => {
    const pose = stillPose();
    expect(pose.turns).toHaveLength((MAX_BONES + 1) * 4);
    close(shaderPlaced(pose, 0, [1, 2, 3]), [1, 2, 3]);
    close(shaderPlaced(pose, MAX_BONES, [1, 2, 3]), [1, 2, 3]);
  });
});

describe('placeBone', () => {
  it('turns a point about the pivot and carries the pivot to where it is sent', () => {
    const pose = stillPose();
    placeBone(pose, 2, ...quarter, 5, 0, 0, 5, 0, 7);
    close(shaderPlaced(pose, 2, [5, 0, 0]), [5, 0, 7]);
    close(shaderPlaced(pose, 2, [6, 0, 0]), [5, 1, 7]);
    close(shaderPlaced(pose, 1, [6, 0, 0]), [6, 0, 0]);
  });
});

describe('placedVertices', () => {
  it('places each vertex as the shader does, and leaves the rest of its row', () => {
    const pose = stillPose();
    placeBone(pose, 1, ...quarter, 5, 0, 0, 5, 0, 7);
    placeBone(pose, 2, 0, 0, 0, 1, 0, 0, 0, 1, 2, 3);
    const posed = { ...pose, bones: Uint8Array.of(0, 1, 2) } as Posed;
    const data = Float32Array.from([1, 2, 3, 9, 6, 0, 0, 8, 4, 4, 4, 7]);
    const placed = placedVertices(posed, data, 4);
    close(placed, [1, 2, 3, 9, ...shaderPlaced(pose, 1, [6, 0, 0]), 8]);
    close(placed.subarray(8), [...shaderPlaced(pose, 2, [4, 4, 4]), 7]);
    close(placed.subarray(8), [5, 6, 7, 7]);
    expect(data[4]).toBe(6);
  });
});

describe('liveness', () => {
  it('animates a live ring whatever the hull, and poses only what moves', () => {
    expect(liveness(true, null)).toEqual({ animating: true, posing: false });
    expect(liveness(true, { moving: false })).toEqual({ animating: true, posing: false });
    expect(liveness(true, { moving: true })).toEqual({ animating: true, posing: true });
    expect(liveness(false, { moving: true })).toEqual({ animating: false, posing: false });
  });
});

describe('unpackRuns', () => {
  const isRow = (row: number[]) => Array.isArray(row) && row.length === 1;
  const entry = { bones: [[1], [2]], vertices: [0, 1, 2, 2], lights: [1, 1, 0, 1] };

  it('gives each vertex and light its bone', () => {
    const runs = unpackRuns(entry, 4, 3, 2, isRow)!;
    expect([...runs.bones]).toEqual([0, 2, 2]);
    expect([...runs.lights]).toEqual([1, 0]);
    expect([...unpackRuns({ ...entry, lights: undefined }, 4, 3, 2, isRow)!.lights]).toEqual([
      0, 0,
    ]);
  });

  it('is nothing for no entry, no bones, too many, a bad row or runs that do not fit', () => {
    expect(unpackRuns(null, 4, 3, 2, isRow)).toBeNull();
    expect(unpackRuns({ ...entry, bones: 'no' }, 4, 3, 2, isRow)).toBeNull();
    expect(unpackRuns({ ...entry, bones: [] }, 4, 3, 2, isRow)).toBeNull();
    expect(unpackRuns(entry, 1, 3, 2, isRow)).toBeNull();
    expect(unpackRuns({ ...entry, bones: [[1], 7] }, 4, 3, 2, isRow)).toBeNull();
    expect(unpackRuns(entry, 4, 4, 2, isRow)).toBeNull();
    expect(unpackRuns(entry, 4, 3, 3, isRow)).toBeNull();
    expect(unpackRuns({ ...entry, vertices: [3, 3] }, 4, 3, 2, isRow)).toBeNull();
  });
});

describe('lightSlots', () => {
  it('numbers the bones lights follow from 1, in the order met', () => {
    const { slots, bones } = lightSlots(Uint8Array.of(0, 9, 4, 9, 0));
    expect([...slots]).toEqual([0, 1, 2, 1, 0]);
    expect([...bones]).toEqual([9, 4]);
  });

  it('leaves a light still once the slots are used up', () => {
    const follows = Uint8Array.from({ length: MAX_LIGHT_BONES + 2 }, (_, i) => i + 1);
    const { slots, bones } = lightSlots(follows);
    expect(bones).toHaveLength(MAX_LIGHT_BONES);
    expect([...slots.subarray(MAX_LIGHT_BONES)]).toEqual([0, 0]);
  });
});

describe('copyBones', () => {
  it('copies the pose of each listed bone into its slot', () => {
    const from = stillPose();
    placeBone(from, 9, ...quarter, 5, 0, 0, 5, 0, 7);
    const into = stillPose(MAX_LIGHT_BONES);
    expect(into.turns).toHaveLength((MAX_LIGHT_BONES + 1) * 4);
    copyBones(from, Uint8Array.of(4, 9), into);
    close(shaderPlaced(into, 2, [6, 0, 0]), [5, 1, 7]);
    close(shaderPlaced(into, 1, [6, 0, 0]), [6, 0, 0]);
  });
});

describe('loopTimes', () => {
  it('is the still pose and two more thirds of the longest loop', () => {
    expect(loopTimes({ period: 6 })).toEqual([null, 2, 4]);
    expect(loopTimes({ period: 0 })).toEqual([null]);
    expect(loopTimes({ period: 6, carry: 0 })).toEqual([null, 2, 4]);
    expect(loopTimes({ period: 0, carry: 1 })).toEqual([null]);
  });

  const turnsAt = (carry: number) =>
    loopTimes({ period: 6, carry })
      .slice(3)
      .map((time) => (((Math.floor(time! / 6) * carry) % (2 * Math.PI)) * 180) / Math.PI);

  it('adds later loops an eighth of a turn apart for a part that carries its turn', () => {
    const eighths = [45, 90, 135, 180, 225, 270, 315];
    turnsAt(Math.PI / 180).forEach((turn, i) => expect(turn).toBeCloseTo(eighths[i]!, 6));
    turnsAt((22.5 * Math.PI) / 180).forEach((turn, i) => expect(turn).toBeCloseTo(eighths[i]!, 6));
    expect(loopTimes({ period: 6, carry: Math.PI / 4 }).slice(3)).toEqual([
      6, 12, 18, 24, 30, 36, 42,
    ]);
  });

  it('covers the turn of a part that carries a large part of a turn each loop', () => {
    const turns = turnsAt((160 * Math.PI) / 180).sort((a, b) => a - b);
    const gaps = [...turns, turns[0]! + 360].map((turn, i, all) => (i ? turn - all[i - 1]! : 0));
    expect(Math.max(...gaps)).toBeLessThanOrEqual(80.000001);
  });
});

describe('posedReach', () => {
  it('is the farthest any vertex gets from the centre in any placing', () => {
    const a = Float32Array.from([1, 0, 0, 9, 0, 3, 0, 9]);
    const b = Float32Array.from([1, 0, 0, 9, 0, 0, 6, 9]);
    expect(posedReach([a, b], 4, [1, 0, 0])).toBeCloseTo(Math.hypot(1, 6), 5);
  });
});
