import { describe, expect, it } from 'vitest';
import { MAX_SPINS, turnSpins, unpackSpins } from './spins';

const rotor = [1, 2, 3, 0, 0, 1, 0.5];
const fan = [4, 5, 6, 0, 1, 0, -2];

describe('unpackSpins', () => {
  it('gives every vertex its bone, and each bone its pivot and axis after the still one', () => {
    const spins = unpackSpins({ bones: [rotor, fan], vertices: [0, 2, 2, 1, 1, 2] }, 5, 0);
    expect([...spins!.bones]).toEqual([0, 0, 2, 1, 1]);
    expect([...spins!.pivots.slice(0, 9)]).toEqual([0, 0, 0, 1, 2, 3, 4, 5, 6]);
    expect([...spins!.turns.slice(0, 12)]).toEqual([0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0]);
    expect(spins!.pivots).toHaveLength((MAX_SPINS + 1) * 3);
    expect(spins!.turns).toHaveLength((MAX_SPINS + 1) * 4);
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

describe('turnSpins', () => {
  it('turns each bone by its rate times the seconds, and leaves the still one', () => {
    const spins = unpackSpins({ bones: [rotor, fan], vertices: [0, 5] }, 5, 0)!;
    turnSpins(spins, 2);
    expect(spins.turns[3]).toBe(0);
    expect(spins.turns[7]).toBeCloseTo(1, 6);
    expect(spins.turns[11]).toBeCloseTo(2 * Math.PI - 4, 5);
  });

  it('keeps the angle within one turn however long the page has been open', () => {
    const spins = unpackSpins({ bones: [rotor], vertices: [0, 5] }, 5, 0)!;
    turnSpins(spins, 1e7 + 1);
    expect(spins.turns[7]).toBeGreaterThanOrEqual(0);
    expect(spins.turns[7]).toBeLessThan(2 * Math.PI);
    expect(spins.turns[7]).toBeCloseTo((0.5 * (1e7 + 1)) % (2 * Math.PI), 4);
  });

  it('holds the bind pose when asked to', () => {
    const spins = unpackSpins({ bones: [rotor], vertices: [0, 5] }, 5, 0)!;
    turnSpins(spins, 2);
    turnSpins(spins, null);
    expect(spins.turns[7]).toBe(0);
  });
});
