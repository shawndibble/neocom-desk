import { describe, expect, it } from 'vitest';
import { nearestSystem } from './hitTest';

const systems = [
  { id: 1, x: 0, y: 0 },
  { id: 2, x: 10, y: 0 },
];

describe('nearestSystem', () => {
  it('picks the closest system on screen within the radius', () => {
    const cam = { x: 100, y: 100, z: 2 };
    expect(nearestSystem(systems, cam, 108, 101)).toBe(1);
    expect(nearestSystem(systems, cam, 115, 100)).toBe(2);
  });

  it('finds nothing when the pointer is over empty space', () => {
    expect(nearestSystem(systems, { x: 0, y: 0, z: 1 }, 200, 200)).toBeNull();
    expect(nearestSystem(systems, { x: 0, y: 0, z: 1 }, 0, 20, 14)).toBeNull();
  });
});
