import { describe, expect, it } from 'vitest';
import { MAX_BONES, MAX_SPINS } from './pose';
import { unpackSpins } from './spins';

const rotor = [1, 2, 3, 0, 0, 1, 0.5];
const fan = [4, 5, 6, 0, 1, 0, -2];
const turnOf = (turns: Float32Array, bone: number) => [...turns.slice(bone * 4, bone * 4 + 4)];
const shiftOf = (shifts: Float32Array, bone: number) => [...shifts.slice(bone * 3, bone * 3 + 3)];
const close = (actual: number[], expected: number[], digits = 5) =>
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, digits));

describe('unpackSpins', () => {
  it('gives every vertex its bone, and holds every bone still until it is posed', () => {
    const spins = unpackSpins({ bones: [rotor, fan], vertices: [0, 2, 2, 1, 1, 2] }, 5, 0)!;
    expect([...spins.bones]).toEqual([0, 0, 2, 1, 1]);
    for (const bone of [0, 1, 2]) {
      expect(turnOf(spins.turns, bone)).toEqual([0, 0, 0, 1]);
      expect(shiftOf(spins.shifts, bone)).toEqual([0, 0, 0]);
    }
    expect(spins.turns).toHaveLength((MAX_BONES + 1) * 4);
    expect(spins.shifts).toHaveLength((MAX_BONES + 1) * 3);
    expect(spins.moving).toBe(true);
  });

  it('gives each light the bone it follows, and none where the entry lists none', () => {
    const entry = { bones: [rotor, fan], vertices: [0, 5] };
    expect([...unpackSpins({ ...entry, lights: [0, 2, 2, 1, 1, 1] }, 5, 4)!.lights]).toEqual([
      0, 0, 2, 1,
    ]);
    expect([...unpackSpins(entry, 5, 3)!.lights]).toEqual([0, 0, 0]);
  });

  it('is nothing when the light runs do not add up to the lights the skin has', () => {
    const entry = { bones: [rotor], vertices: [0, 5], lights: [0, 2, 1, 1] };
    expect(unpackSpins(entry, 5, 3)).not.toBeNull();
    expect(unpackSpins(entry, 5, 2)).toBeNull();
    expect(unpackSpins(entry, 5, 4)).toBeNull();
  });

  it('is nothing when a light names a bone the entry does not list', () => {
    expect(unpackSpins({ bones: [rotor], vertices: [0, 5], lights: [2, 1] }, 5, 1)).toBeNull();
    expect(unpackSpins({ bones: [rotor], vertices: [0, 5], lights: [1] }, 5, 1)).toBeNull();
  });

  it('is nothing without an entry', () => {
    expect(unpackSpins(null, 5, 0)).toBeNull();
    expect(unpackSpins(undefined, 5, 0)).toBeNull();
  });

  it('is nothing when the runs do not add up to the hull it has', () => {
    expect(unpackSpins({ bones: [rotor], vertices: [0, 2, 1, 2] }, 5, 0)).toBeNull();
    expect(unpackSpins({ bones: [rotor], vertices: [0, 2, 1, 4] }, 5, 0)).toBeNull();
  });

  it('is nothing when a vertex names a bone the entry does not list', () => {
    expect(unpackSpins({ bones: [rotor], vertices: [0, 3, 2, 2] }, 5, 0)).toBeNull();
  });

  it('is nothing with more bones than the shaders hold, with none, or with a malformed bone', () => {
    const many = Array.from({ length: MAX_SPINS + 1 }, () => rotor);
    expect(unpackSpins({ bones: many, vertices: [0, 5] }, 5, 0)).toBeNull();
    expect(unpackSpins({ bones: [], vertices: [0, 5] }, 5, 0)).toBeNull();
    expect(unpackSpins({ bones: [[1, 2, 3]], vertices: [0, 5] }, 5, 0)).toBeNull();
    expect(unpackSpins({ bones: [rotor], vertices: [0, 4, 1] }, 5, 0)).toBeNull();
  });
});

describe('a posed spin', () => {
  const placed = (
    spins: { turns: Float32Array; shifts: Float32Array },
    bone: number,
    p: number[]
  ) => {
    const [x, y, z, w] = turnOf(spins.turns, bone) as [number, number, number, number];
    const [px, py, pz] = p as [number, number, number];
    const cx = y * pz - z * py + w * px;
    const cy = z * px - x * pz + w * py;
    const cz = x * py - y * px + w * pz;
    const shift = shiftOf(spins.shifts, bone);
    return [
      px + 2 * (y * cz - z * cy) + shift[0]!,
      py + 2 * (z * cx - x * cz) + shift[1]!,
      pz + 2 * (x * cy - y * cx) + shift[2]!,
    ];
  };

  it('turns each bone about its pivot by its rate times the seconds, and leaves the still one', () => {
    const spins = unpackSpins({ bones: [rotor, fan], vertices: [0, 5] }, 5, 0)!;
    spins.pose(2);
    expect(turnOf(spins.turns, 0)).toEqual([0, 0, 0, 1]);
    close(turnOf(spins.turns, 1), [0, 0, Math.sin(0.5), Math.cos(0.5)]);
    close(placed(spins, 1, [1, 2, 3]), [1, 2, 3]);
    close(placed(spins, 1, [2, 2, 3]), [1 + Math.cos(1), 2 + Math.sin(1), 3]);
    close(placed(spins, 2, [4, 5, 7]), [4 + Math.sin(-4), 5, 6 + Math.cos(-4)]);
  });

  it('keeps the angle exact however long the page has been open', () => {
    const spins = unpackSpins({ bones: [rotor], vertices: [0, 5] }, 5, 0)!;
    spins.pose(1e7 + 1);
    const angle = (0.5 * (1e7 + 1)) % (2 * Math.PI);
    close(placed(spins, 1, [2, 2, 3]), [1 + Math.cos(angle), 2 + Math.sin(angle), 3], 4);
  });

  it('turns about an axis the entry did not write to unit length', () => {
    const spins = unpackSpins({ bones: [[0, 0, 0, 0, 0, 2, 1]], vertices: [0, 5] }, 5, 0)!;
    spins.pose(Math.PI / 2);
    close(placed(spins, 1, [1, 0, 0]), [0, 1, 0]);
  });

  it('holds the bind pose when asked to', () => {
    const spins = unpackSpins({ bones: [rotor], vertices: [0, 5] }, 5, 0)!;
    spins.pose(2);
    spins.pose(null);
    close(turnOf(spins.turns, 1), [0, 0, 0, 1]);
    close(shiftOf(spins.shifts, 1), [0, 0, 0]);
  });
});
