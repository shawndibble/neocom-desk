import { describe, expect, it } from 'vitest';
import { labelAt, nearestSystem } from './hitTest';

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

describe('labelAt', () => {
  const boxes = [
    { id: 10, x: 50, y: 40, w: 80, h: 20 },
    { id: 11, x: 200, y: 40, w: 60, h: 20 },
  ];

  it('names the label whose box holds the point, edges included', () => {
    expect(labelAt(boxes, 60, 50)).toBe(10);
    expect(labelAt(boxes, 130, 60)).toBe(10);
    expect(labelAt(boxes, 230, 45)).toBe(11);
  });

  it('finds nothing between or outside the boxes', () => {
    expect(labelAt(boxes, 150, 50)).toBeNull();
    expect(labelAt(boxes, 60, 61)).toBeNull();
    expect(labelAt([], 60, 50)).toBeNull();
  });
});
